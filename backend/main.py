import os
from contextlib import asynccontextmanager
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from auth import authenticate_user, delete_session, get_user_by_token, init_auth_db, register_user
from rag.chunker import parse_and_chunk_pdf, parse_and_chunk_text
from rag.llm import generate_explanation, generate_qa_answer, get_llm_status
from rag.retriever import RetrievedChunk, VectorStore

load_dotenv()

vector_store: VectorStore | None = None


def get_store() -> VectorStore:
    global vector_store
    if vector_store is None:
        vector_store = VectorStore()
    return vector_store


def _seed_sample_document(store: VectorStore) -> None:
    sample_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "sample_study_notes.md")
    if not os.path.exists(sample_path):
        return
    if store.has_document("sample_study_notes.md"):
        return
    # Only seed when the knowledge base is empty so a user who explicitly deleted it isn't forced to keep it
    if store.collection.count() > 0:
        return
    with open(sample_path, "r", encoding="utf-8") as f:
        text = f.read()
    chunks, _ = parse_and_chunk_text(text, "sample_study_notes.md", file_type="md")
    store.upsert_document("sample_study_notes.md", chunks)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_auth_db()
    store = get_store()
    _seed_sample_document(store)
    yield


app = FastAPI(title="Personal Docs Q&A & Explainer Agent", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    question: str
    source_filter: str | None = None


class ExplainRequest(BaseModel):
    filename: str


class RegisterRequest(BaseModel):
    name: str
    email: str
    password: str


class LoginRequest(BaseModel):
    email: str
    password: str


def _extract_bearer_token(authorization: str | None) -> str:
    if not authorization:
        return ""
    parts = authorization.split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return ""


@app.post("/api/auth/register")
def auth_register(req: RegisterRequest) -> dict[str, Any]:
    try:
        token, user = register_user(req.name, req.email, req.password)
        return {"token": token, "user": user}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/auth/login")
def auth_login(req: LoginRequest) -> dict[str, Any]:
    try:
        token, user = authenticate_user(req.email, req.password)
        return {"token": token, "user": user}
    except ValueError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc


@app.get("/api/auth/me")
def auth_me(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    token = _extract_bearer_token(authorization)
    user = get_user_by_token(token)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid or expired session.")
    return {"user": user}


@app.post("/api/auth/logout")
def auth_logout(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    token = _extract_bearer_token(authorization)
    delete_session(token)
    return {"status": "logged_out"}


def _serialize_retrieved(chunk: RetrievedChunk) -> dict[str, Any]:
    meta = chunk.metadata
    source = str(meta.get("source", "unknown"))
    file_type = str(meta.get("file_type", "md"))
    page = meta.get("page", "N/A")
    section = str(meta.get("section", "Overview"))
    citation_label = f"[{source}, p. {page}]" if file_type == "pdf" else f"[{source}, Section: {section}]"
    return {
        "chunk_id": chunk.chunk_id,
        "citation_label": citation_label,
        "source": source,
        "page": page,
        "section": section,
        "file_type": file_type,
        "text": chunk.text,
        "similarity": round(chunk.similarity, 4),
        "distance": round(chunk.distance, 4),
        "char_count": int(meta.get("char_count", len(chunk.text))),
    }


@app.get("/api/health")
def health_check() -> dict[str, Any]:
    store = get_store()
    return {
        "status": "ok",
        "llm": get_llm_status(),
        "document_count": len(store.list_documents()),
        "chunk_count": store.collection.count(),
    }


@app.get("/api/documents")
def list_documents() -> dict[str, Any]:
    store = get_store()
    return {"documents": store.list_documents()}


@app.post("/api/documents/upload")
async def upload_document(file: UploadFile = File(...)) -> dict[str, Any]:
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename.")

    filename = os.path.basename(file.filename)
    ext = os.path.splitext(filename)[1].lower()
    if ext not in {".pdf", ".md", ".txt"}:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Please upload .pdf, .md, or .txt files.",
        )

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail=f"File '{filename}' is empty.")

    try:
        if ext == ".pdf":
            chunks, page_count = parse_and_chunk_pdf(raw_bytes, filename)
            file_type = "pdf"
        else:
            try:
                text = raw_bytes.decode("utf-8")
            except UnicodeDecodeError:
                text = raw_bytes.decode("latin-1")
            file_type = "md" if ext == ".md" else "txt"
            chunks, page_count = parse_and_chunk_text(text, filename, file_type=file_type)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    store = get_store()
    indexed_count = store.upsert_document(filename, chunks)

    return {
        "status": "ready",
        "document": {
            "filename": filename,
            "file_type": file_type,
            "chunk_count": indexed_count,
            "page_count": page_count,
            "total_chars": sum(len(c.text) for c in chunks),
        },
    }


@app.delete("/api/documents/{filename}")
def delete_document(filename: str) -> dict[str, Any]:
    store = get_store()
    if not store.has_document(filename):
        raise HTTPException(status_code=404, detail=f"Document '{filename}' not found.")
    store.delete_document(filename)
    return {"status": "deleted", "filename": filename}


@app.post("/api/explain")
def explain_document(req: ExplainRequest) -> dict[str, Any]:
    store = get_store()
    chunks = store.get_document_chunks(req.filename)
    if not chunks:
        raise HTTPException(status_code=404, detail=f"Document '{req.filename}' not found.")

    try:
        explanation, suggested_questions = generate_explanation(req.filename, chunks)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"LLM error while explaining file: {exc}") from exc

    citations = [
        _serialize_retrieved(
            RetrievedChunk(
                chunk_id=c.id,
                text=c.text,
                metadata=c.metadata,
                distance=0.0,
                similarity=1.0,
            )
        )
        for c in chunks[:10]
    ]

    return {
        "filename": req.filename,
        "explanation": explanation,
        "suggested_questions": suggested_questions,
        "citations": citations,
    }


@app.post("/api/chat")
def chat_qa(req: ChatRequest) -> dict[str, Any]:
    question = req.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    store = get_store()
    if store.collection.count() == 0:
        return {
            "answer": "I cannot find the answer to this in your uploaded documents.",
            "refused": True,
            "threshold_short_circuit": True,
            "best_distance": None,
            "citations": [],
            "followups": [],
        }

    top_k = int(os.getenv("TOP_K", "5"))
    threshold = float(os.getenv("COSINE_DISTANCE_THRESHOLD", "0.65"))

    retrieved, passed_threshold, best_distance = store.retrieve(
        query=question,
        top_k=top_k,
        distance_threshold=threshold,
        source_filter=req.source_filter,
    )

    serialized_citations = [_serialize_retrieved(c) for c in retrieved]

    if not passed_threshold:
        return {
            "answer": "I cannot find the answer to this in your uploaded documents.",
            "refused": True,
            "threshold_short_circuit": True,
            "best_distance": round(best_distance, 4) if best_distance is not None else None,
            "citations": serialized_citations,
            "followups": [],
        }

    try:
        answer, refused, followups = generate_qa_answer(question, retrieved)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"LLM error during Q&A: {exc}") from exc

    return {
        "answer": answer,
        "refused": refused,
        "threshold_short_circuit": False,
        "best_distance": round(best_distance, 4) if best_distance is not None else None,
        "citations": serialized_citations,
        "followups": followups,
    }


# Serve built frontend static files in production (e.g. Docker / Railway)
_STATIC_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")
if os.path.isdir(_STATIC_DIR):
    _ASSETS_DIR = os.path.join(_STATIC_DIR, "assets")
    if os.path.isdir(_ASSETS_DIR):
        app.mount("/assets", StaticFiles(directory=_ASSETS_DIR), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API route not found.")
        candidate = os.path.join(_STATIC_DIR, full_path)
        if full_path and os.path.isfile(candidate):
            return FileResponse(candidate)
        return FileResponse(os.path.join(_STATIC_DIR, "index.html"))


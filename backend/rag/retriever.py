import os
from dataclasses import dataclass
from typing import Any

import chromadb
from sentence_transformers import SentenceTransformer

from rag.chunker import DocumentChunk


@dataclass
class RetrievedChunk:
    chunk_id: str
    text: str
    metadata: dict[str, Any]
    distance: float
    similarity: float  # 0.0 to 1.0


class VectorStore:
    def __init__(
        self,
        persist_dir: str | None = None,
        embedding_model_name: str | None = None,
    ) -> None:
        base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        self.persist_dir = persist_dir or os.getenv("CHROMA_DB_DIR") or os.path.join(base_dir, "chroma_db")
        if not os.path.isabs(self.persist_dir):
            self.persist_dir = os.path.join(base_dir, self.persist_dir)

        self.embedding_model_name = embedding_model_name or os.getenv("EMBEDDING_MODEL", "all-MiniLM-L6-v2")
        self._embedder: SentenceTransformer | None = None
        self.client = chromadb.PersistentClient(path=self.persist_dir)
        self.collection = self.client.get_or_create_collection(
            name="personal_docs",
            metadata={"hnsw:space": "cosine"},
        )

    @property
    def embedder(self) -> SentenceTransformer:
        if self._embedder is None:
            self._embedder = SentenceTransformer(self.embedding_model_name)
        return self._embedder

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        vectors = self.embedder.encode(texts, normalize_embeddings=True, show_progress_bar=False)
        return vectors.tolist()

    def upsert_document(self, filename: str, chunks: list[DocumentChunk]) -> int:
        """Replace any existing chunks for `filename` and index the new chunks."""
        self.delete_document(filename)
        if not chunks:
            return 0

        ids = [c.id for c in chunks]
        documents = [c.text for c in chunks]
        metadatas = [c.metadata for c in chunks]
        embeddings = self.embed_texts(documents)

        self.collection.upsert(
            ids=ids,
            documents=documents,
            metadatas=metadatas,
            embeddings=embeddings,
        )
        return len(chunks)

    def retrieve(
        self,
        query: str,
        top_k: int = 5,
        distance_threshold: float = 0.65,
        source_filter: str | None = None,
    ) -> tuple[list[RetrievedChunk], bool, float | None]:
        """Retrieve top_k chunks for query.
        Returns (chunks, passed_threshold, best_distance)."""
        total_count = self.collection.count()
        if total_count == 0:
            return [], False, None

        query_embedding = self.embed_texts([query])[0]
        where_clause = {"source": source_filter} if source_filter else None

        n_results = min(top_k, total_count)
        results = self.collection.query(
            query_embeddings=[query_embedding],
            n_results=n_results,
            where=where_clause,
            include=["documents", "metadatas", "distances"],
        )

        ids_list = results.get("ids", [[]])[0]
        docs_list = results.get("documents", [[]])[0]
        metas_list = results.get("metadatas", [[]])[0]
        dists_list = results.get("distances", [[]])[0]

        if not ids_list:
            return [], False, None

        retrieved: list[RetrievedChunk] = []
        for cid, doc, meta, dist in zip(ids_list, docs_list, metas_list, dists_list):
            sim = max(0.0, min(1.0, 1.0 - float(dist)))
            retrieved.append(
                RetrievedChunk(
                    chunk_id=cid,
                    text=doc,
                    metadata=meta or {},
                    distance=float(dist),
                    similarity=sim,
                )
            )

        best_distance = retrieved[0].distance
        passed = best_distance <= distance_threshold
        return retrieved, passed, best_distance

    def get_document_chunks(self, filename: str) -> list[DocumentChunk]:
        results = self.collection.get(
            where={"source": filename},
            include=["documents", "metadatas"],
        )
        ids_list = results.get("ids", [])
        docs_list = results.get("documents", [])
        metas_list = results.get("metadatas", [])

        chunks = [
            DocumentChunk(id=cid, text=doc, metadata=meta or {})
            for cid, doc, meta in zip(ids_list, docs_list, metas_list)
        ]

        def sort_key(c: DocumentChunk) -> tuple[int, int]:
            page = c.metadata.get("page", 0)
            page_num = page if isinstance(page, int) else 0
            idx = c.metadata.get("chunk_index", 0)
            return (page_num, int(idx))

        chunks.sort(key=sort_key)
        return chunks

    def list_documents(self) -> list[dict[str, Any]]:
        results = self.collection.get(include=["metadatas"])
        metas = results.get("metadatas", []) or []

        docs_map: dict[str, dict[str, Any]] = {}
        for meta in metas:
            if not meta:
                continue
            source = str(meta.get("source", "unknown"))
            file_type = str(meta.get("file_type", "txt"))
            page = meta.get("page", "N/A")
            char_count = int(meta.get("char_count", 0))

            if source not in docs_map:
                docs_map[source] = {
                    "filename": source,
                    "file_type": file_type,
                    "chunk_count": 0,
                    "pages": set(),
                    "sections": set(),
                    "total_chars": 0,
                }

            entry = docs_map[source]
            entry["chunk_count"] += 1
            entry["total_chars"] += char_count
            if isinstance(page, int):
                entry["pages"].add(page)
            section = meta.get("section")
            if section:
                entry["sections"].add(str(section))

        output: list[dict[str, Any]] = []
        for entry in docs_map.values():
            page_count = len(entry["pages"]) if entry["file_type"] == "pdf" else len(entry["sections"])
            output.append(
                {
                    "filename": entry["filename"],
                    "file_type": entry["file_type"],
                    "chunk_count": entry["chunk_count"],
                    "page_count": page_count,
                    "total_chars": entry["total_chars"],
                }
            )

        output.sort(key=lambda d: d["filename"].lower())
        return output

    def delete_document(self, filename: str) -> None:
        existing = self.collection.get(where={"source": filename}, include=[])
        if existing and existing.get("ids"):
            self.collection.delete(where={"source": filename})

    def has_document(self, filename: str) -> bool:
        existing = self.collection.get(where={"source": filename}, limit=1, include=[])
        return bool(existing and existing.get("ids"))

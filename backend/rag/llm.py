import json
import os
import re
from typing import Any

from rag.chunker import DocumentChunk
from rag.prompts import EXPLAIN_SYSTEM_PROMPT, FOLLOWUP_SYSTEM_PROMPT, QA_SYSTEM_PROMPT
from rag.retriever import RetrievedChunk


def get_llm_status() -> dict[str, Any]:
    provider = os.getenv("LLM_PROVIDER", "gemini").strip().lower()
    gemini_key = bool(os.getenv("GEMINI_API_KEY", "").strip())
    openai_key = bool(os.getenv("OPENAI_API_KEY", "").strip())
    groq_key = bool(os.getenv("GROQ_API_KEY", "").strip())
    if provider == "groq":
        configured = groq_key or openai_key
        model = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b")
    elif provider == "openai":
        configured = openai_key
        model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
    else:
        configured = gemini_key
        model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    return {
        "provider": provider,
        "model": model,
        "configured": configured,
    }


def _call_llm(system_prompt: str, user_prompt: str, temperature: float = 0.1) -> str:
    provider = os.getenv("LLM_PROVIDER", "gemini").strip().lower()

    if provider in {"openai", "groq"}:
        from openai import OpenAI

        if provider == "groq":
            api_key = (os.getenv("GROQ_API_KEY") or os.getenv("OPENAI_API_KEY") or "").strip()
            if not api_key:
                raise RuntimeError("GROQ_API_KEY is not set in backend/.env.")
            base_url = os.getenv("GROQ_BASE_URL", "https://api.groq.com/openai/v1").strip()
            model = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b")
        else:
            api_key = os.getenv("OPENAI_API_KEY", "").strip()
            if not api_key:
                raise RuntimeError(
                    "OPENAI_API_KEY is not set. Add it to backend/.env or switch LLM_PROVIDER=gemini."
                )
            base_url = os.getenv("OPENAI_BASE_URL", "").strip() or None
            model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")

        client = OpenAI(api_key=api_key, base_url=base_url)
        resp = client.chat.completions.create(
            model=model,
            temperature=temperature,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        )
        return (resp.choices[0].message.content or "").strip()

    # Default: Gemini via google-genai
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY is not set. Add your Gemini API key to backend/.env (or set LLM_PROVIDER=openai with OPENAI_API_KEY)."
        )
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=api_key)
    model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    resp = client.models.generate_content(
        model=model,
        contents=user_prompt,
        config=types.GenerateContentConfig(
            system_instruction=system_prompt,
            temperature=temperature,
        ),
    )
    return (resp.text or "").strip()


def _format_citation_label(meta: dict[str, Any]) -> str:
    source = meta.get("source", "unknown")
    file_type = meta.get("file_type", "md")
    if file_type == "pdf":
        page = meta.get("page", "?")
        return f"[{source}, p. {page}]"
    section = meta.get("section", "Overview")
    return f"[{source}, Section: {section}]"


def generate_qa_answer(question: str, chunks: list[RetrievedChunk]) -> tuple[str, bool, list[str]]:
    """Generate a strictly grounded answer from retrieved chunks.
    Returns (answer, refused, followup_questions)."""
    context_blocks: list[str] = []
    for idx, chunk in enumerate(chunks, start=1):
        cite = _format_citation_label(chunk.metadata)
        context_blocks.append(f"--- Context Snippet {idx} {cite} ---\n{chunk.text}")

    user_prompt = (
        "Context Snippets:\n"
        + "\n\n".join(context_blocks)
        + f"\n\nUser Question: {question}\n\nAnswer strictly from the context snippets above with exact inline citations:"
    )

    answer = _call_llm(QA_SYSTEM_PROMPT, user_prompt, temperature=0.1)

    normalized = answer.lower().strip()
    refused = (
        "cannot answer this based on your uploaded documents" in normalized
        or "cannot find the answer to this in your uploaded documents" in normalized
    )

    followups: list[str] = []
    if not refused:
        followups = generate_followups(question, answer)

    return answer, refused, followups


def generate_followups(question: str, answer: str) -> list[str]:
    try:
        raw = _call_llm(
            FOLLOWUP_SYSTEM_PROMPT,
            f"Question: {question}\n\nAnswer: {answer}",
            temperature=0.3,
        )
        # Strip possible markdown code fences
        cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw.strip(), flags=re.IGNORECASE)
        parsed = json.loads(cleaned)
        if isinstance(parsed, list):
            return [str(q).strip() for q in parsed[:3] if str(q).strip()]
    except Exception:
        pass
    return []


def generate_explanation(filename: str, chunks: list[DocumentChunk]) -> tuple[str, list[str]]:
    """Generate a structured explanation of a specific document and extract its 3 suggested study questions."""
    # Cap total context characters to stay fast and within limits while covering the document
    max_chars = 28000
    selected_blocks: list[str] = []
    running_chars = 0

    for chunk in chunks:
        cite = _format_citation_label(chunk.metadata)
        block = f"{cite}\n{chunk.text}"
        if running_chars + len(block) > max_chars:
            break
        selected_blocks.append(block)
        running_chars += len(block)

    user_prompt = (
        f"Document: {filename}\n\n"
        + "\n\n".join(selected_blocks)
        + "\n\nProvide the structured explanation now."
    )

    explanation = _call_llm(EXPLAIN_SYSTEM_PROMPT, user_prompt, temperature=0.2)

    # Parse the 3 suggested study questions from the response
    suggested_questions: list[str] = []
    match = re.search(r"###\s*3\s*Suggested\s*Study\s*Questions\s*\n(.*)", explanation, re.IGNORECASE | re.DOTALL)
    if match:
        q_block = match.group(1)
        for line in q_block.splitlines():
            q_match = re.match(r"^\s*(?:\d+[\.\)]|[-*])\s*(.+)$", line.strip())
            if q_match:
                q_text = q_match.group(1).strip().strip('"').strip("'")
                if q_text:
                    suggested_questions.append(q_text)
    return explanation, suggested_questions[:3]

import hashlib
import io
import re
from dataclasses import dataclass
from typing import Any

from pypdf import PdfReader


@dataclass
class DocumentChunk:
    id: str
    text: str
    metadata: dict[str, Any]


def _make_chunk_id(filename: str, page: int | str, chunk_index: int) -> str:
    raw = f"{filename}::{page}::{chunk_index}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]


def recursive_split(
    text: str,
    chunk_size: int = 800,
    chunk_overlap: int = 150,
) -> list[str]:
    """Split text into chunks of up to `chunk_size` chars with `chunk_overlap` overlap,
    preferring paragraph, newline, sentence, and word boundaries."""
    cleaned = text.strip()
    if not cleaned:
        return []
    if len(cleaned) <= chunk_size:
        return [cleaned]

    separators = ["\n\n", "\n", ". ", "? ", "! ", " ", ""]
    chunks: list[str] = []
    start = 0
    text_len = len(cleaned)

    while start < text_len:
        end = min(start + chunk_size, text_len)
        if end < text_len:
            best_split = -1
            # Search backwards from `end` within the second half of the window
            min_split = start + max(chunk_size // 3, 1)
            for sep in separators:
                if sep == "":
                    best_split = end
                    break
                pos = cleaned.rfind(sep, min_split, end)
                if pos != -1:
                    best_split = pos + len(sep)
                    break
            if best_split <= start:
                best_split = end
        else:
            best_split = text_len

        piece = cleaned[start:best_split].strip()
        if piece:
            chunks.append(piece)

        if best_split >= text_len:
            break

        next_start = max(best_split - chunk_overlap, start + 1)
        # Snap next_start forward to a word boundary if not at start
        if next_start < text_len and next_start > 0 and not cleaned[next_start - 1].isspace():
            space_pos = cleaned.find(" ", next_start, best_split)
            if space_pos != -1:
                next_start = space_pos + 1
        start = next_start

    return chunks


def parse_and_chunk_pdf(file_bytes: bytes, filename: str) -> tuple[list[DocumentChunk], int]:
    """Extract text page by page from PDF bytes and split into chunks.
    Returns (chunks, page_count)."""
    try:
        reader = PdfReader(io.BytesIO(file_bytes))
    except Exception as exc:
        raise ValueError(f"Could not read PDF '{filename}': {exc}") from exc

    if reader.is_encrypted:
        try:
            reader.decrypt("")
        except Exception as exc:
            raise ValueError(f"PDF '{filename}' is password-protected and cannot be read.") from exc

    page_count = len(reader.pages)
    if page_count == 0:
        raise ValueError(f"PDF '{filename}' has 0 pages.")

    chunks: list[DocumentChunk] = []
    total_extracted_chars = 0

    for page_idx, page in enumerate(reader.pages, start=1):
        try:
            page_text = page.extract_text() or ""
        except Exception:
            page_text = ""

        page_text = re.sub(r"\n{3,}", "\n\n", page_text).strip()
        if not page_text:
            continue

        total_extracted_chars += len(page_text)
        page_chunks = recursive_split(page_text, chunk_size=800, chunk_overlap=150)
        for local_idx, chunk_text in enumerate(page_chunks):
            chunk_id = _make_chunk_id(filename, page_idx, local_idx)
            chunks.append(
                DocumentChunk(
                    id=chunk_id,
                    text=chunk_text,
                    metadata={
                        "source": filename,
                        "page": page_idx,
                        "section": f"Page {page_idx}",
                        "file_type": "pdf",
                        "char_count": len(chunk_text),
                        "chunk_index": local_idx,
                    },
                )
            )

    if total_extracted_chars == 0 or not chunks:
        raise ValueError(
            f"PDF '{filename}' appears to be empty or scanned (image-only) and contains no extractable text."
        )

    return chunks, page_count


def parse_and_chunk_text(
    text: str,
    filename: str,
    file_type: str = "md",
) -> tuple[list[DocumentChunk], int]:
    """Parse Markdown or plain text, tracking #, ##, ### headings, and split into chunks.
    Returns (chunks, section_count)."""
    cleaned = text.strip()
    if not cleaned:
        raise ValueError(f"File '{filename}' is empty and contains no text.")

    heading_pattern = re.compile(r"^(#{1,3})\s+(.+?)\s*$")
    sections: list[tuple[str, str]] = []
    current_heading = "Overview"
    buffer: list[str] = []

    for line in cleaned.splitlines():
        match = heading_pattern.match(line)
        if match:
            if buffer:
                section_body = "\n".join(buffer).strip()
                if section_body:
                    sections.append((current_heading, section_body))
                buffer = []
            current_heading = match.group(2).strip()
        else:
            buffer.append(line)

    if buffer:
        section_body = "\n".join(buffer).strip()
        if section_body:
            sections.append((current_heading, section_body))

    if not sections:
        sections = [(current_heading, cleaned)]

    chunks: list[DocumentChunk] = []
    global_idx = 0

    for section_title, section_body in sections:
        split_pieces = recursive_split(section_body, chunk_size=800, chunk_overlap=150)
        for piece in split_pieces:
            chunk_id = _make_chunk_id(filename, "N/A", global_idx)
            chunks.append(
                DocumentChunk(
                    id=chunk_id,
                    text=piece,
                    metadata={
                        "source": filename,
                        "page": "N/A",
                        "section": section_title,
                        "file_type": file_type,
                        "char_count": len(piece),
                        "chunk_index": global_idx,
                    },
                )
            )
            global_idx += 1

    return chunks, len(sections)

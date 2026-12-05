import hashlib
from dataclasses import dataclass


@dataclass(frozen=True)
class TextChunk:
    """Single overlapping text chunk with deterministic content hash."""

    chunk_index: int
    content: str
    content_hash: str


def compute_content_hash(text: str) -> str:
    """Return SHA-256 hex digest for deduplicating unchanged chunks."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def chunk_text_with_overlap(
    text: str,
    chunk_size: int = 600,
    chunk_overlap: int = 120,
) -> list[TextChunk]:
    """Split text into overlapping chunks, snapping end boundaries to whitespace."""
    if chunk_size <= 0:
        raise ValueError("chunk_size must be positive")
    if chunk_overlap < 0 or chunk_overlap >= chunk_size:
        raise ValueError("chunk_overlap must be >= 0 and < chunk_size")

    normalized = " ".join(text.split())
    if not normalized:
        return []

    if len(normalized) <= chunk_size:
        return [
            TextChunk(
                chunk_index=0,
                content=normalized,
                content_hash=compute_content_hash(normalized),
            )
        ]

    chunks: list[TextChunk] = []
    start = 0
    chunk_index = 0
    text_len = len(normalized)

    while start < text_len:
        raw_end = min(start + chunk_size, text_len)
        end = raw_end

        # Prefer snapping to the last whitespace inside the upper half of the window
        if raw_end < text_len:
            split_pos = normalized.rfind(" ", start + chunk_size // 2, raw_end)
            if split_pos > start:
                end = split_pos

        segment = normalized[start:end].strip()
        if segment:
            chunks.append(
                TextChunk(
                    chunk_index=chunk_index,
                    content=segment,
                    content_hash=compute_content_hash(segment),
                )
            )
            chunk_index += 1

        if end >= text_len:
            break

        next_start = max(end - chunk_overlap, start + 1)
        # Advance to the next word boundary if we landed mid-word
        if next_start < text_len and normalized[next_start - 1] != " ":
            space_pos = normalized.find(" ", next_start, end)
            if space_pos != -1:
                next_start = space_pos + 1
        start = next_start

    return chunks

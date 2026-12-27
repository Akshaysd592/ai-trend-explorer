from datetime import datetime
import logging
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.models import AiDocumentChunk, TrendReadModel
from app.services.chunking import chunk_text_with_overlap
from app.services.embedding_factory import EmbeddingProvider, build_embedding_provider
from app.services.readme_fetcher import fetch_readme_text

logger = logging.getLogger(__name__)

DEFAULT_SOURCE_TYPE = "trend_profile"
README_SOURCE_TYPE = "readme"


def build_trend_document(trend: TrendReadModel) -> str:
    """Assemble a canonical searchable text document from a trend record."""
    parts = [f"Project: {trend.title}", f"Source: {trend.source}"]
    if trend.ai_category:
        parts.append(f"Category: {trend.ai_category}")
    if trend.language:
        parts.append(f"Language: {trend.language}")
    if trend.topics_csv:
        parts.append(f"Topics: {trend.topics_csv}")
    if trend.description:
        parts.append(f"Description: {trend.description}")
    if trend.ai_summary:
        parts.append(f"AI Summary: {trend.ai_summary}")
    return "\n".join(parts)


async def _upsert_source_chunks(
    db: Session,
    trend_id: int,
    source_type: str,
    text: str,
    settings: Settings,
    provider: EmbeddingProvider,
) -> tuple[int, int, int]:
    """Chunk, embed, and atomically upsert chunks for one (trend_id, source_type)."""
    chunks = chunk_text_with_overlap(
        text,
        chunk_size=settings.chunk_size,
        chunk_overlap=settings.chunk_overlap,
    )

    existing_rows = {
        row.chunk_index: row
        for row in db.scalars(
            select(AiDocumentChunk).where(
                AiDocumentChunk.trend_id == trend_id,
                AiDocumentChunk.source_type == source_type,
            )
        ).all()
    }

    created = updated = skipped = 0
    for chunk in chunks:
        existing = existing_rows.get(chunk.chunk_index)
        if existing and existing.content_hash == chunk.content_hash:
            skipped += 1
            continue

        vector = await provider.embed(chunk.content)
        if len(vector) != settings.embedding_dimension:
            raise ValueError(
                f"Embedding dimension mismatch: expected {settings.embedding_dimension}, got {len(vector)}"
            )

        if existing:
            existing.content = chunk.content
            existing.content_hash = chunk.content_hash
            existing.embedding = vector
            updated += 1
        else:
            stmt = (
                pg_insert(AiDocumentChunk)
                .values(
                    trend_id=trend_id,
                    source_type=source_type,
                    chunk_index=chunk.chunk_index,
                    content=chunk.content,
                    content_hash=chunk.content_hash,
                    embedding=vector,
                    created_at=datetime.utcnow(),
                )
                .on_conflict_do_update(
                    index_elements=["trend_id", "source_type", "chunk_index"],
                    set_={
                        "content": chunk.content,
                        "content_hash": chunk.content_hash,
                        "embedding": vector,
                    },
                )
            )
            db.execute(stmt)
            created += 1

    # Remove stale chunks if the document shrank
    db.execute(
        delete(AiDocumentChunk).where(
            AiDocumentChunk.trend_id == trend_id,
            AiDocumentChunk.source_type == source_type,
            AiDocumentChunk.chunk_index >= len(chunks),
        )
    )
    return created, updated, skipped


async def index_trend_chunks(
    db: Session,
    settings: Settings,
    trend_id: int | None = None,
    limit: int = 200,
    embedder: EmbeddingProvider | None = None,
) -> dict[str, int]:
    """Chunk and embed trends (plus READMEs/model cards) with content-hash deduplication."""
    provider = embedder or build_embedding_provider(settings)

    stmt = select(TrendReadModel).order_by(TrendReadModel.trend_score.desc())
    if trend_id is not None:
        stmt = stmt.where(TrendReadModel.id == trend_id)
    else:
        stmt = stmt.limit(limit)

    trends = list(db.scalars(stmt).all())

    trends_processed = 0
    chunks_created = 0
    chunks_updated = 0
    chunks_skipped = 0

    for trend in trends:
        c, u, s = await _upsert_source_chunks(
            db, trend.id, DEFAULT_SOURCE_TYPE, build_trend_document(trend), settings, provider
        )
        chunks_created += c
        chunks_updated += u
        chunks_skipped += s

        if settings.index_readme_enabled:
            readme_text = await fetch_readme_text(
                trend.source,
                trend.repository_url,
                max_chars=settings.readme_max_chars,
                timeout=settings.readme_fetch_timeout_seconds,
            )
            if readme_text:
                rc, ru, rs = await _upsert_source_chunks(
                    db,
                    trend.id,
                    README_SOURCE_TYPE,
                    f"Project: {trend.title}\n{readme_text}",
                    settings,
                    provider,
                )
                chunks_created += rc
                chunks_updated += ru
                chunks_skipped += rs

        trends_processed += 1

    db.commit()
    return {
        "trends_processed": trends_processed,
        "chunks_created": chunks_created,
        "chunks_updated": chunks_updated,
        "chunks_skipped": chunks_skipped,
    }


def search_similar_chunks(
    db: Session,
    query_embedding: list[float],
    limit: int = 6,
    include_archived: bool = False,
    language: str | None = None,
    source: str | None = None,
) -> list[dict[str, Any]]:
    """Run pgvector cosine similarity search with optional SQL metadata pre-filters."""
    distance_expr = AiDocumentChunk.embedding.cosine_distance(query_embedding).label("distance")
    stmt = (
        select(AiDocumentChunk, TrendReadModel, distance_expr)
        .join(TrendReadModel, AiDocumentChunk.trend_id == TrendReadModel.id)
        .order_by(distance_expr.asc())
        .limit(limit)
    )
    if not include_archived:
        stmt = stmt.where(TrendReadModel.trend_status == "CURRENT")
    if language:
        stmt = stmt.where(TrendReadModel.language.ilike(language))
    if source:
        stmt = stmt.where(TrendReadModel.source == source.upper())
    rows = db.execute(stmt).all()
    return [
        {
            "id": trend.id,
            "title": trend.title,
            "source": trend.source,
            "repository_url": trend.repository_url,
            "stars": trend.stars,
            "forks": trend.forks,
            "language": trend.language,
            "trend_score": trend.trend_score,
            "trend_status": trend.trend_status,
            "last_seen_at": trend.last_seen_at,
            "archived_at": trend.archived_at,
            "ai_category": trend.ai_category,
            "ai_summary": trend.ai_summary,
            "chunk_index": chunk.chunk_index,
            "chunk_content": chunk.content,
            "similarity": round(max(0.0, 1.0 - float(distance)), 4),
        }
        for chunk, trend, distance in rows
    ]

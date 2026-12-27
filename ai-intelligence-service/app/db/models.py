from datetime import datetime
from pgvector.sqlalchemy import Vector
from sqlalchemy import BigInteger, DateTime, Float, Integer, String, Text, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from app.core.config import get_settings


class Base(DeclarativeBase):
    pass


class TrendReadModel(Base):
    """Read-only ORM mapping to the existing `trends` table owned by trend-service."""

    __tablename__ = "trends"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    repository_url: Mapped[str | None] = mapped_column(String(512))
    source: Mapped[str] = mapped_column(String(50), nullable=False)
    stars: Mapped[int] = mapped_column(Integer, default=0)
    forks: Mapped[int] = mapped_column(Integer, default=0)
    language: Mapped[str | None] = mapped_column(String(100))
    topics_csv: Mapped[str | None] = mapped_column(Text)
    trend_score: Mapped[float] = mapped_column(Float, default=0.0)
    ai_category: Mapped[str | None] = mapped_column(String(100))
    ai_summary: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime)
    updated_at: Mapped[datetime] = mapped_column(DateTime)
    ai_analyzed_at: Mapped[datetime | None] = mapped_column(DateTime)
    trend_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="CURRENT", server_default="CURRENT"
    )
    last_seen_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.current_timestamp())
    archived_at: Mapped[datetime | None] = mapped_column(DateTime)


class AiDocumentChunk(Base):
    """Stores chunked knowledge content (READMEs, model cards, descriptions) + pgvector embeddings."""

    __tablename__ = "ai_document_chunks"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    trend_id: Mapped[int] = mapped_column(BigInteger, index=True, nullable=False)
    source_type: Mapped[str] = mapped_column(String(50), nullable=False)
    chunk_index: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    embedding: Mapped[list[float]] = mapped_column(Vector(get_settings().embedding_dimension))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class AiChatMessage(Base):
    """Stores multi-turn chat history keyed by session_id."""

    __tablename__ = "ai_chat_messages"

    id: Mapped[int] = mapped_column(
        BigInteger().with_variant(Integer, "sqlite"), primary_key=True, autoincrement=True
    )
    session_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    intent: Mapped[str | None] = mapped_column(String(32))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

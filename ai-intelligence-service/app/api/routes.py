from datetime import datetime

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import verify_internal_service_token
from app.db.session import get_db
from app.services import indexing_service, query_router, sql_analytics
from app.services.cache import analytics_cache, chat_cache, make_cache_key

router = APIRouter()


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=1000)
    include_archived: bool = False
    session_id: str | None = Field(default=None, max_length=64)


class SourceReference(BaseModel):
    id: int
    title: str
    source: str
    repository_url: str | None = None
    stars: int = 0
    trend_score: float = 0.0
    trend_status: str = "CURRENT"
    last_seen_at: datetime | None = None
    archived_at: datetime | None = None


class ChatResponse(BaseModel):
    session_id: str
    answer: str
    intent: str
    sources: list[SourceReference]
    data: list[dict]


@router.get("/health", tags=["Health"])
def health_check(db: Session = Depends(get_db), settings: Settings = Depends(get_settings)):
    db_status = "UP"
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_status = "DOWN"
    return {
        "status": "UP" if db_status == "UP" else "DEGRADED",
        "service": settings.app_name,
        "version": settings.app_version,
        "llm_provider": settings.llm_provider,
        "llm_model": settings.ollama_model if settings.llm_provider == "ollama" else settings.gemini_model,
        "database": db_status,
    }


@router.post(
    "/api/v1/intelligence/chat",
    response_model=ChatResponse,
    dependencies=[Depends(verify_internal_service_token)],
    tags=["Intelligence"],
)
async def chat_with_trends(
    payload: ChatRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    return await query_router.answer_question(
        db=db,
        question=payload.question,
        settings=settings,
        include_archived=payload.include_archived,
        session_id=payload.session_id,
    )


@router.post(
    "/api/v1/intelligence/chat/stream",
    dependencies=[Depends(verify_internal_service_token)],
    tags=["Intelligence"],
)
async def stream_chat_with_trends(
    payload: ChatRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    return StreamingResponse(
        query_router.stream_question(
            db=db,
            question=payload.question,
            settings=settings,
            include_archived=payload.include_archived,
            session_id=payload.session_id,
        ),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get(
    "/api/v1/intelligence/chat/{session_id}/history",
    dependencies=[Depends(verify_internal_service_token)],
    tags=["Intelligence"],
)
def get_chat_history(
    session_id: str,
    limit: int = Query(default=20, ge=1, le=50),
    db: Session = Depends(get_db),
):
    return {
        "session_id": session_id,
        "messages": query_router.get_session_history(db=db, session_id=session_id, limit=limit),
    }


@router.post(
    "/api/v1/intelligence/index",
    dependencies=[Depends(verify_internal_service_token)],
    tags=["Indexing"],
)
async def index_trends(
    trend_id: int | None = Query(default=None, ge=1),
    limit: int = Query(default=200, ge=1, le=1000),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    result = await indexing_service.index_trend_chunks(
        db=db,
        settings=settings,
        trend_id=trend_id,
        limit=limit,
    )
    analytics_cache.clear()
    chat_cache.clear()
    return result


@router.get(
    "/api/v1/intelligence/analytics/top-repos",
    dependencies=[Depends(verify_internal_service_token)],
    tags=["Analytics"],
)
def top_github_repositories(
    limit: int = Query(default=10, ge=1, le=50),
    language: str | None = Query(default=None),
    include_archived: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    key = make_cache_key("top-repos", limit, language or "", include_archived)
    cached = analytics_cache.get(key)
    if cached is not None:
        return cached
    payload = {
        "items": sql_analytics.get_top_github_repositories(
            db=db, limit=limit, language=language, include_archived=include_archived
        )
    }
    analytics_cache.set(key, payload)
    return payload


@router.get(
    "/api/v1/intelligence/analytics/trending-models",
    dependencies=[Depends(verify_internal_service_token)],
    tags=["Analytics"],
)
def trending_huggingface_models(
    limit: int = Query(default=10, ge=1, le=50),
    include_archived: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    key = make_cache_key("trending-models", limit, include_archived)
    cached = analytics_cache.get(key)
    if cached is not None:
        return cached
    payload = {
        "items": sql_analytics.get_trending_huggingface_models(
            db=db, limit=limit, include_archived=include_archived
        )
    }
    analytics_cache.set(key, payload)
    return payload

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import verify_internal_service_token
from app.db.session import get_db
from app.services import indexing_service, query_router, sql_analytics

router = APIRouter()


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=1000)


class SourceReference(BaseModel):
    id: int
    title: str
    source: str
    repository_url: str | None = None
    stars: int = 0
    trend_score: float = 0.0


class ChatResponse(BaseModel):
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
    return await query_router.answer_question(db=db, question=payload.question, settings=settings)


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
    return await indexing_service.index_trend_chunks(
        db=db,
        settings=settings,
        trend_id=trend_id,
        limit=limit,
    )


@router.get(
    "/api/v1/intelligence/analytics/top-repos",
    dependencies=[Depends(verify_internal_service_token)],
    tags=["Analytics"],
)
def top_github_repositories(
    limit: int = Query(default=10, ge=1, le=50),
    language: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    return {
        "items": sql_analytics.get_top_github_repositories(db=db, limit=limit, language=language)
    }


@router.get(
    "/api/v1/intelligence/analytics/trending-models",
    dependencies=[Depends(verify_internal_service_token)],
    tags=["Analytics"],
)
def trending_huggingface_models(
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
):
    return {"items": sql_analytics.get_trending_huggingface_models(db=db, limit=limit)}

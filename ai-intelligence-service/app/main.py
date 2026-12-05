from fastapi import FastAPI

from app.api.routes import router
from app.core.config import get_settings

settings = get_settings()

app = FastAPI(
    title="AI Trend Explorer — Intelligence Service",
    description="Conversational AI, controlled SQL analytics, and pgvector RAG service",
    version=settings.app_version,
)

app.include_router(router)

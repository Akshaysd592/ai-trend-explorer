import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI

from app.api.routes import router
from app.core.config import get_settings
from app.services.scheduler import daily_index_loop

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    task: asyncio.Task | None = None
    if settings.auto_index_enabled:
        task = asyncio.create_task(daily_index_loop(settings))
    try:
        yield
    finally:
        if task is not None:
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass


app = FastAPI(
    title="AI Trend Explorer — Intelligence Service",
    description="Conversational AI, controlled SQL analytics, and pgvector RAG service",
    version=settings.app_version,
    lifespan=lifespan,
)

app.include_router(router)

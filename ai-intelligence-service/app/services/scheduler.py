import asyncio
import logging

from sqlalchemy import text

from app.core.config import Settings
from app.db.session import get_session_factory
from app.services.indexing_service import index_trend_chunks

logger = logging.getLogger(__name__)

# Unique PostgreSQL advisory lock key so only one replica runs daily indexing
_INDEX_ADVISORY_LOCK_ID = 84001


async def run_scheduled_index_once(settings: Settings) -> dict[str, int] | None:
    """Execute one indexing pass, guarded by a Postgres advisory lock when available."""
    session_factory = get_session_factory()
    db = session_factory()
    acquired_lock = False
    try:
        dialect = db.bind.dialect.name if db.bind is not None else ""
        if dialect == "postgresql":
            acquired_lock = bool(
                db.execute(text("SELECT pg_try_advisory_lock(:id)"), {"id": _INDEX_ADVISORY_LOCK_ID}).scalar()
            )
            if not acquired_lock:
                logger.info("Skipping scheduled indexing: another instance holds the advisory lock.")
                return None

        result = await index_trend_chunks(
            db=db,
            settings=settings,
            limit=settings.index_batch_limit,
        )
        logger.info("Scheduled daily indexing completed: %s", result)
        return result
    except Exception as exc:
        logger.warning("Scheduled daily indexing failed (%s: %s)", type(exc).__name__, exc)
        return None
    finally:
        if acquired_lock:
            try:
                db.execute(text("SELECT pg_advisory_unlock(:id)"), {"id": _INDEX_ADVISORY_LOCK_ID})
                db.commit()
            except Exception:
                pass
        db.close()


async def daily_index_loop(settings: Settings) -> None:
    """Background loop that runs trend chunk indexing once every `index_interval_hours`."""
    interval_seconds = max(60.0, settings.index_interval_hours * 3600.0)
    await asyncio.sleep(max(0.0, settings.index_initial_delay_seconds))
    while True:
        await run_scheduled_index_once(settings)
        await asyncio.sleep(interval_seconds)

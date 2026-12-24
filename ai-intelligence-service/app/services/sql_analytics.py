from typing import Any
from sqlalchemy import desc, or_, select
from sqlalchemy.orm import Session

from app.db.models import TrendReadModel


def _include_archived(stmt, include_archived: bool):
    if not include_archived:
        return stmt.where(TrendReadModel.trend_status == "CURRENT")
    return stmt


def _serialize_trend(row: TrendReadModel) -> dict[str, Any]:
    topics = [t.strip() for t in (row.topics_csv or "").split(",") if t.strip()]
    return {
        "id": row.id,
        "title": row.title,
        "description": row.description,
        "repository_url": row.repository_url,
        "source": row.source,
        "stars": row.stars or 0,
        "forks": row.forks or 0,
        "language": row.language,
        "topics": topics,
        "trend_score": row.trend_score or 0.0,
        "trend_status": row.trend_status,
        "last_seen_at": row.last_seen_at,
        "archived_at": row.archived_at,
        "ai_category": row.ai_category,
        "ai_summary": row.ai_summary,
    }


def get_top_github_repositories(
    db: Session,
    limit: int = 10,
    language: str | None = None,
    include_archived: bool = False,
) -> list[dict[str, Any]]:
    """Controlled SQL analytics: top GitHub repositories ordered by stars."""
    safe_limit = max(1, min(limit, 50))
    stmt = select(TrendReadModel).where(TrendReadModel.source == "GITHUB")
    stmt = _include_archived(stmt, include_archived)
    if language:
        stmt = stmt.where(TrendReadModel.language.ilike(language.strip()))
    stmt = stmt.order_by(desc(TrendReadModel.stars)).limit(safe_limit)
    return [_serialize_trend(row) for row in db.scalars(stmt).all()]


def get_trending_huggingface_models(
    db: Session,
    limit: int = 10,
    include_archived: bool = False,
) -> list[dict[str, Any]]:
    """Controlled SQL analytics: top Hugging Face models ordered by trend score and likes/stars."""
    safe_limit = max(1, min(limit, 50))
    stmt = (
        select(TrendReadModel)
        .where(TrendReadModel.source == "HUGGING_FACE")
    )
    stmt = _include_archived(stmt, include_archived)
    stmt = stmt.order_by(desc(TrendReadModel.trend_score), desc(TrendReadModel.stars)).limit(safe_limit)
    return [_serialize_trend(row) for row in db.scalars(stmt).all()]


def get_recently_added_tools(
    db: Session,
    limit: int = 10,
    source: str | None = None,
    include_archived: bool = False,
) -> list[dict[str, Any]]:
    """Controlled SQL analytics: most recently ingested AI tools."""
    safe_limit = max(1, min(limit, 50))
    stmt = select(TrendReadModel)
    if source in {"GITHUB", "HUGGING_FACE"}:
        stmt = stmt.where(TrendReadModel.source == source)
    stmt = _include_archived(stmt, include_archived)
    stmt = stmt.order_by(desc(TrendReadModel.created_at)).limit(safe_limit)
    return [_serialize_trend(row) for row in db.scalars(stmt).all()]


def search_projects_by_category(
    db: Session,
    keyword: str,
    limit: int = 10,
    include_archived: bool = False,
) -> list[dict[str, Any]]:
    """Controlled SQL analytics: parameterized keyword/category search."""
    safe_limit = max(1, min(limit, 50))
    pattern = f"%{keyword.strip()}%"
    stmt = (
        select(TrendReadModel)
        .where(
            or_(
                TrendReadModel.ai_category.ilike(pattern),
                TrendReadModel.title.ilike(pattern),
                TrendReadModel.description.ilike(pattern),
                TrendReadModel.topics_csv.ilike(pattern),
            )
        )
    )
    stmt = _include_archived(stmt, include_archived)
    stmt = stmt.order_by(desc(TrendReadModel.trend_score), desc(TrendReadModel.stars)).limit(safe_limit)
    return [_serialize_trend(row) for row in db.scalars(stmt).all()]


def compare_ai_frameworks(
    db: Session,
    names: list[str],
    include_archived: bool = False,
) -> list[dict[str, Any]]:
    """Controlled SQL analytics: fetch structured metrics for up to 5 named frameworks."""
    cleaned = [n.strip() for n in names if n and n.strip()][:5]
    if not cleaned:
        return []
    filters = [TrendReadModel.title.ilike(f"%{name}%") for name in cleaned]
    stmt = (
        select(TrendReadModel)
        .where(or_(*filters))
    )
    stmt = _include_archived(stmt, include_archived)
    stmt = stmt.order_by(desc(TrendReadModel.stars)).limit(10)
    return [_serialize_trend(row) for row in db.scalars(stmt).all()]

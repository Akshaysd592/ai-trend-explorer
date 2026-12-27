import json
import logging
import re
import uuid
from collections.abc import AsyncIterator
from enum import Enum
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.models import AiChatMessage
from app.services import indexing_service, sql_analytics
from app.services.cache import chat_cache, make_cache_key
from app.services.embedding_factory import EmbeddingProvider, build_embedding_provider
from app.services.llm_factory import LLMProvider, build_llm_provider

logger = logging.getLogger(__name__)


class QueryIntent(str, Enum):
    CONVERSATIONAL = "CONVERSATIONAL"
    SQL_ANALYTICS = "SQL_ANALYTICS"
    RAG_KNOWLEDGE = "RAG_KNOWLEDGE"
    HYBRID = "HYBRID"


MIN_VECTOR_SIMILARITY = 0.48


SYSTEM_PROMPT = (
    "You are the AI Trend Explorer Intelligence Assistant. "
    "Answer strictly using the provided structured trend records. "
    "Never invent star counts, download numbers, or repository URLs. "
    "Cite exact project titles and URLs from the context. "
    "If a record is archived, describe it as a past trend rather than a current trend."
)


def classify_intent(question: str) -> QueryIntent:
    """Deterministic fast intent router before invoking LLM orchestration."""
    q = question.strip().lower()
    if any(
        phrase in q
        for phrase in (
            "who are you",
            "what are you",
            "what can you do",
            "how can you help",
        )
    ) or q in {"hi", "hello", "hey", "help"}:
        return QueryIntent.CONVERSATIONAL

    has_metric_signal = any(
        kw in q
        for kw in (
            "top ",
            "most stars",
            "highest",
            "trending",
            "recent",
            "latest",
            "count",
            "how many",
            "compare",
            "vs ",
        )
    )
    has_knowledge_signal = any(
        kw in q
        for kw in (
            "explain",
            "capabilities",
            "how does",
            "similar to",
            "recommend",
            "suitable for",
            "why",
            "architecture",
            "differ",
        )
    )
    if has_metric_signal and has_knowledge_signal:
        return QueryIntent.HYBRID
    if has_metric_signal:
        return QueryIntent.SQL_ANALYTICS
    return QueryIntent.RAG_KNOWLEDGE


def _extract_language(question: str) -> str | None:
    for lang in ("python", "java", "go", "typescript", "javascript", "rust", "c++"):
        if re.search(rf"\b{re.escape(lang)}\b", question.lower()):
            return lang.capitalize() if lang != "c++" else "C++"
    return None


def _extract_source(question: str) -> str | None:
    q = question.lower()
    if "github" in q:
        return "GITHUB"
    if "hugging face" in q or "huggingface" in q:
        return "HUGGING_FACE"
    return None


def _retrieve_structured_evidence(
    db: Session,
    question: str,
    include_archived: bool = False,
) -> list[dict[str, Any]]:
    q = question.lower()
    language = _extract_language(question)

    if "hugging face" in q or "huggingface" in q or "model" in q:
        return sql_analytics.get_trending_huggingface_models(
            db, limit=10, include_archived=include_archived
        )
    if "recent" in q or "latest" in q or "newly added" in q:
        return sql_analytics.get_recently_added_tools(db, limit=10, include_archived=include_archived)
    if "compare" in q or " vs " in q:
        tokens = [t.strip("?,.") for t in question.split() if len(t) > 2]
        candidates = [
            t for t in tokens
            if t.lower() not in {"compare", "and", "the", "with", "based", "their", "for"}
        ]
        results = sql_analytics.compare_ai_frameworks(
            db, candidates[:4], include_archived=include_archived
        )
        if results:
            return results
    if "github" in q or "stars" in q or "top " in q:
        return sql_analytics.get_top_github_repositories(
            db, limit=10, language=language, include_archived=include_archived
        )

    # Keyword search fallback across titles, descriptions, topics, and AI categories
    keywords = [w.strip("?,.") for w in q.split() if len(w) > 3]
    for kw in keywords[:3]:
        rows = sql_analytics.search_projects_by_category(
            db, kw, limit=8, include_archived=include_archived
        )
        if rows:
            return rows
    return sql_analytics.get_top_github_repositories(
        db, limit=5, language=language, include_archived=include_archived
    )


async def _retrieve_vector_evidence(
    db: Session,
    question: str,
    settings: Settings,
    embedder: EmbeddingProvider | None = None,
    include_archived: bool = False,
) -> list[dict[str, Any]]:
    try:
        provider = embedder or build_embedding_provider(settings)
        query_embedding = await provider.embed(question)
        matches = indexing_service.search_similar_chunks(
            db,
            query_embedding,
            limit=6,
            include_archived=include_archived,
            language=_extract_language(question),
            source=_extract_source(question),
        )
        return [m for m in matches if m["similarity"] >= MIN_VECTOR_SIMILARITY]
    except Exception as exc:
        logger.debug("Vector retrieval unavailable (%s: %s); falling back to SQL evidence.", type(exc).__name__, exc)
        return []


def get_session_history(
    db: Session,
    session_id: str,
    limit: int = 6,
) -> list[dict[str, str]]:
    """Load the most recent conversation turns in chronological order."""
    try:
        rows = list(
            db.scalars(
                select(AiChatMessage)
                .where(AiChatMessage.session_id == session_id)
                .order_by(AiChatMessage.id.desc())
                .limit(limit)
            ).all()
        )
        return [
            {"role": row.role, "content": row.content}
            for row in reversed(rows)
        ]
    except Exception as exc:
        logger.debug("Chat history load skipped (%s: %s)", type(exc).__name__, exc)
        return []


def _save_chat_turn(
    db: Session,
    session_id: str,
    question: str,
    answer: str,
    intent: str,
) -> None:
    """Persist user question and assistant response for multi-turn memory."""
    try:
        db.add_all(
            [
                AiChatMessage(session_id=session_id, role="user", content=question, intent=intent),
                AiChatMessage(session_id=session_id, role="assistant", content=answer, intent=intent),
            ]
        )
        db.commit()
    except Exception as exc:
        db.rollback()
        logger.debug("Chat history save skipped (%s: %s)", type(exc).__name__, exc)


def _format_sse(event: str, payload: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(payload, default=str)}\n\n"


async def _prepare_chat_context(
    db: Session,
    question: str,
    settings: Settings,
    embedder: EmbeddingProvider | None = None,
    include_archived: bool = False,
    session_id: str | None = None,
) -> dict[str, Any]:
    """Resolve intent, retrieve grounded evidence, and build the LLM prompt."""
    active_session_id = (session_id or "").strip() or str(uuid.uuid4())
    history = get_session_history(db, active_session_id, limit=6) if session_id else []
    intent = classify_intent(question)

    if intent == QueryIntent.CONVERSATIONAL:
        return {
            "session_id": active_session_id,
            "intent": intent.value,
            "direct_answer": (
                "I am the AI Trend Explorer Intelligence Assistant. "
                "Ask me about trending GitHub AI repositories, Hugging Face models, "
                "star/momentum comparisons, or semantic search across indexed AI projects."
            ),
            "sources": [],
            "rows": [],
            "user_prompt": None,
        }

    vector_rows: list[dict[str, Any]] = []
    if intent in (QueryIntent.RAG_KNOWLEDGE, QueryIntent.HYBRID):
        vector_rows = await _retrieve_vector_evidence(
            db,
            question,
            settings,
            embedder=embedder,
            include_archived=include_archived,
        )

    structured_rows = (
        _retrieve_structured_evidence(db, question, include_archived=include_archived)
        if intent in (QueryIntent.SQL_ANALYTICS, QueryIntent.HYBRID) or not vector_rows
        else []
    )
    rows = vector_rows if vector_rows and intent == QueryIntent.RAG_KNOWLEDGE else (structured_rows or vector_rows)

    seen_ids: set[int] = set()
    sources = []
    for row in [*vector_rows, *structured_rows]:
        if row["id"] in seen_ids:
            continue
        seen_ids.add(row["id"])
        sources.append(
            {
                "id": row["id"],
                "title": row["title"],
                "source": row["source"],
                "repository_url": row["repository_url"],
                "stars": row["stars"],
                "trend_score": row["trend_score"],
                "trend_status": row.get("trend_status", "CURRENT"),
                "last_seen_at": row.get("last_seen_at"),
                "archived_at": row.get("archived_at"),
            }
        )

    if not rows:
        return {
            "session_id": active_session_id,
            "intent": intent.value,
            "direct_answer": "No matching trend records were found in the database for your question.",
            "sources": [],
            "rows": [],
            "user_prompt": None,
        }

    compact_rows = [
        {
            "title": row["title"],
            "source": row["source"],
            "stars": row["stars"],
            "trend_score": round(float(row["trend_score"]), 2),
            "trend_status": row.get("trend_status", "CURRENT"),
            "last_seen_at": str(row.get("last_seen_at") or ""),
            "category": row.get("ai_category"),
            "url": row.get("repository_url"),
            "summary": (row.get("ai_summary") or row.get("description") or row.get("chunk_content") or "")[:240],
        }
        for row in rows[:5]
    ]
    history_block = ""
    if history:
        formatted_turns = "\n".join(f"{t['role'].upper()}: {t['content'][:300]}" for t in history)
        history_block = f"Recent conversation history:\n{formatted_turns}\n\n"

    user_prompt = (
        f"{history_block}"
        f"User question: {question}\n\n"
        f"Intent: {intent.value}\n\n"
        f"Grounded database records (JSON):\n{json.dumps(compact_rows)}"
    )
    return {
        "session_id": active_session_id,
        "intent": intent.value,
        "direct_answer": None,
        "sources": sources,
        "rows": rows,
        "user_prompt": user_prompt,
    }


async def answer_question(
    db: Session,
    question: str,
    settings: Settings,
    llm: LLMProvider | None = None,
    embedder: EmbeddingProvider | None = None,
    include_archived: bool = False,
    session_id: str | None = None,
) -> dict[str, Any]:
    cache_key = None
    if not session_id and llm is None and embedder is None:
        cache_key = make_cache_key("chat", question, include_archived)
        cached = chat_cache.get(cache_key)
        if cached is not None:
            return {**cached, "session_id": str(uuid.uuid4())}

    ctx = await _prepare_chat_context(
        db=db,
        question=question,
        settings=settings,
        embedder=embedder,
        include_archived=include_archived,
        session_id=session_id,
    )
    if ctx["direct_answer"] is not None:
        _save_chat_turn(db, ctx["session_id"], question, ctx["direct_answer"], ctx["intent"])
        return {
            "session_id": ctx["session_id"],
            "answer": ctx["direct_answer"],
            "intent": ctx["intent"],
            "sources": ctx["sources"],
            "data": ctx["rows"],
        }

    provider = llm or build_llm_provider(settings)
    try:
        answer = await provider.generate(SYSTEM_PROMPT, ctx["user_prompt"])
        if not answer:
            answer = _format_fallback_answer(ctx["rows"])
    except Exception as exc:
        logger.warning("LLM generation failed (%s: %s); returning deterministic summary.", type(exc).__name__, exc)
        answer = _format_fallback_answer(ctx["rows"])

    _save_chat_turn(db, ctx["session_id"], question, answer, ctx["intent"])
    result = {
        "session_id": ctx["session_id"],
        "answer": answer,
        "intent": ctx["intent"],
        "sources": ctx["sources"],
        "data": ctx["rows"],
    }
    if cache_key is not None:
        chat_cache.set(cache_key, result)
    return result


async def stream_question(
    db: Session,
    question: str,
    settings: Settings,
    llm: LLMProvider | None = None,
    embedder: EmbeddingProvider | None = None,
    include_archived: bool = False,
    session_id: str | None = None,
) -> AsyncIterator[str]:
    """Stream SSE events (metadata -> token* -> done) and persist chat history."""
    ctx = await _prepare_chat_context(
        db=db,
        question=question,
        settings=settings,
        embedder=embedder,
        include_archived=include_archived,
        session_id=session_id,
    )
    yield _format_sse(
        "metadata",
        {"session_id": ctx["session_id"], "intent": ctx["intent"], "sources": ctx["sources"]},
    )

    if ctx["direct_answer"] is not None:
        answer = ctx["direct_answer"]
        yield _format_sse("token", {"token": answer})
        _save_chat_turn(db, ctx["session_id"], question, answer, ctx["intent"])
        yield _format_sse("done", {"session_id": ctx["session_id"], "intent": ctx["intent"], "answer": answer})
        return

    provider = llm or build_llm_provider(settings)
    chunks: list[str] = []
    try:
        async for token in provider.generate_stream(SYSTEM_PROMPT, ctx["user_prompt"]):
            chunks.append(token)
            yield _format_sse("token", {"token": token})
        answer = "".join(chunks).strip()
        if not answer:
            answer = _format_fallback_answer(ctx["rows"])
            yield _format_sse("token", {"token": answer})
    except Exception as exc:
        logger.warning("LLM streaming failed (%s: %s); returning deterministic summary.", type(exc).__name__, exc)
        answer = _format_fallback_answer(ctx["rows"])
        yield _format_sse("token", {"token": answer})

    _save_chat_turn(db, ctx["session_id"], question, answer, ctx["intent"])
    yield _format_sse("done", {"session_id": ctx["session_id"], "intent": ctx["intent"], "answer": answer})


def _compact_num(val: float | int) -> str:
    num = float(val or 0)
    if num >= 1_000_000:
        return f"{num / 1_000_000:.1f}M"
    if num >= 1_000:
        return f"{num / 1_000:.1f}k"
    return str(int(num))


def _format_fallback_answer(rows: list[dict[str, Any]]) -> str:
    lines = ["**Top matching AI trends:**", ""]
    for idx, row in enumerate(rows[:5], start=1):
        metric_label = "likes" if row.get("source") == "HUGGING_FACE" else "stars"
        summary = (row.get("ai_summary") or row.get("description") or "").strip()
        if len(summary) > 140:
            summary = summary[:137].rsplit(" ", 1)[0] + "..."
        lines.append(
            f"{idx}. **{row['title']}** · {_compact_num(row.get('stars', 0))} {metric_label} · Score {_compact_num(row.get('trend_score', 0))}"
        )
        if summary:
            lines.append(f"   {summary}")
    return "\n".join(lines)

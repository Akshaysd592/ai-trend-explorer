from datetime import datetime
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import Settings
from app.db.models import AiChatMessage, TrendReadModel
from app.db.session import get_db
from app.indexer_worker import _index_event
from app.main import app
from app.services import query_router, sql_analytics
from app.services.cache import TTLCache
from app.services.chunking import chunk_text_with_overlap
from app.services.readme_fetcher import build_raw_readme_url, clean_markdown_text


def _create_test_session():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    # Create tables without pgvector's VECTOR type (SQLite does not support VECTOR)
    TrendReadModel.__table__.create(bind=engine)
    AiChatMessage.__table__.create(bind=engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionLocal()
    now = datetime.utcnow()
    db.add_all([
        TrendReadModel(
            id=1,
            title="ollama/ollama",
            description="Run Llama 3.1, Mistral, Gemma 2 locally.",
            repository_url="https://github.com/ollama/ollama",
            source="GITHUB",
            stars=92450,
            forks=7820,
            language="Go",
            topics_csv="llm,local-ai",
            trend_score=99.5,
            ai_category="Local LLM Execution",
            ai_summary="Local LLM runtime.",
            created_at=now,
            updated_at=now,
        ),
        TrendReadModel(
            id=2,
            title="BAAI/bge-m3",
            description="Multilingual embedding model",
            repository_url="https://huggingface.co/BAAI/bge-m3",
            source="HUGGING_FACE",
            stars=3568,
            forks=0,
            language="Python",
            topics_csv="embeddings,rag",
            trend_score=95.0,
            ai_category="RAG & Vector Search Systems",
            ai_summary="Strong multilingual embedding model.",
            created_at=now,
            updated_at=now,
        ),
        TrendReadModel(
            id=3,
            title="old-ai/repo",
            description="Archived AI repository",
            repository_url="https://github.com/old-ai/repo",
            source="GITHUB",
            stars=5000,
            forks=200,
            language="Python",
            topics_csv="archive,ai",
            trend_score=40.0,
            ai_category="Archived",
            ai_summary="Previously trending repository.",
            trend_status="ARCHIVED",
            created_at=now,
            updated_at=now,
            archived_at=now,
        ),
    ])
    db.commit()
    return db


def test_classify_intent():
    assert query_router.classify_intent("Show top 10 GitHub repositories by stars") == query_router.QueryIntent.SQL_ANALYTICS
    assert query_router.classify_intent("Explain the architecture of Ollama") == query_router.QueryIntent.RAG_KNOWLEDGE
    assert query_router.classify_intent("Compare top AI frameworks and explain why they differ") == query_router.QueryIntent.HYBRID


def test_sql_analytics_queries():
    db = _create_test_session()
    repos = sql_analytics.get_top_github_repositories(db, limit=5)
    assert len(repos) == 1
    assert repos[0]["title"] == "ollama/ollama"

    current_repos = sql_analytics.get_top_github_repositories(db, limit=5, include_archived=True)
    assert len(current_repos) == 2
    assert {row["trend_status"] for row in current_repos} == {"CURRENT", "ARCHIVED"}

    models = sql_analytics.get_trending_huggingface_models(db, limit=5)
    assert len(models) == 1
    assert models[0]["title"] == "BAAI/bge-m3"
    db.close()


def test_health_and_chat_endpoints():
    db = _create_test_session()

    def override_get_db():
        try:
            yield db
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    try:
        client = TestClient(app)

        health_res = client.get("/health")
        assert health_res.status_code == 200
        assert health_res.json()["status"] == "UP"
        assert health_res.json()["llm_model"] == "qwen3:4b"

        top_res = client.get("/api/v1/intelligence/analytics/top-repos?limit=5")
        assert top_res.status_code == 200
        assert top_res.json()["items"][0]["title"] == "ollama/ollama"

        historical_res = client.get(
            "/api/v1/intelligence/analytics/top-repos?limit=5&include_archived=true"
        )
        assert historical_res.status_code == 200
        assert len(historical_res.json()["items"]) == 2
        assert {item["trend_status"] for item in historical_res.json()["items"]} == {
            "CURRENT",
            "ARCHIVED",
        }

        # Chat falls back deterministically when Ollama is not running in unit test
        chat_res = client.post(
            "/api/v1/intelligence/chat",
            json={"question": "Show the top GitHub repositories by stars"},
        )
        assert chat_res.status_code == 200
        body = chat_res.json()
        assert body["intent"] == "SQL_ANALYTICS"
        assert body["sources"][0]["title"] == "ollama/ollama"
    finally:
        app.dependency_overrides.clear()
        db.close()


def test_chunk_text_with_overlap():
    text = " ".join(f"word{i}" for i in range(60))
    chunks = chunk_text_with_overlap(text, chunk_size=100, chunk_overlap=25)
    assert len(chunks) > 2
    assert [c.chunk_index for c in chunks] == list(range(len(chunks)))
    # Verify adjacent chunks share overlapping words
    for prev, curr in zip(chunks, chunks[1:]):
        prev_words = set(prev.content.split())
        curr_words = set(curr.content.split())
        assert prev_words & curr_words
    # Verify deterministic hashing
    chunks_again = chunk_text_with_overlap(text, chunk_size=100, chunk_overlap=25)
    assert [c.content_hash for c in chunks] == [c.content_hash for c in chunks_again]


def test_scheduler_defaults_and_lifespan():
    settings = Settings()
    assert settings.auto_index_enabled is True
    assert settings.index_interval_hours == 24.0
    assert settings.index_batch_limit == 500
    with TestClient(app) as client:
        res = client.get("/health")
        assert res.status_code in (200, 503) or "status" in res.json()


def test_readme_url_resolution_and_cleaning():
    assert (
        build_raw_readme_url("GITHUB", "https://github.com/ollama/ollama")
        == "https://raw.githubusercontent.com/ollama/ollama/HEAD/README.md"
    )
    assert (
        build_raw_readme_url("HUGGING_FACE", "https://huggingface.co/BAAI/bge-m3")
        == "https://huggingface.co/BAAI/bge-m3/raw/main/README.md"
    )
    assert build_raw_readme_url("GITHUB", None) is None

    raw = "# Title\n![badge](https://img.shields.io/badge.svg)\n<p>Run <b>local</b> [LLMs](https://ollama.com).</p>"
    cleaned = clean_markdown_text(raw)
    assert "badge.svg" not in cleaned
    assert "<p>" not in cleaned
    assert "Run local LLMs." in cleaned


@pytest.mark.asyncio
@pytest.mark.parametrize("trend_id", [None, 0, -1, True, "1"])
async def test_index_event_rejects_invalid_trend_id(trend_id):
    with pytest.raises(ValueError, match="positive integer trendId"):
        await _index_event({"trendId": trend_id})


def test_multi_turn_session_history():
    db = _create_test_session()

    def override_get_db():
        try:
            yield db
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    try:
        client = TestClient(app)
        res1 = client.post("/api/v1/intelligence/chat", json={"question": "who are you"})
        assert res1.status_code == 200
        session_id = res1.json()["session_id"]
        assert session_id

        res2 = client.post(
            "/api/v1/intelligence/chat",
            json={"question": "Show the top GitHub repositories by stars", "session_id": session_id},
        )
        assert res2.status_code == 200
        assert res2.json()["session_id"] == session_id

        hist = client.get(f"/api/v1/intelligence/chat/{session_id}/history")
        assert hist.status_code == 200
        messages = hist.json()["messages"]
        assert len(messages) == 4
        assert messages[0]["role"] == "user"
        assert messages[1]["role"] == "assistant"
        assert messages[2]["content"] == "Show the top GitHub repositories by stars"
    finally:
        app.dependency_overrides.clear()
        db.close()


def test_chat_stream_endpoint():
    db = _create_test_session()

    def override_get_db():
        try:
            yield db
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    try:
        client = TestClient(app)
        with client.stream("POST", "/api/v1/intelligence/chat/stream", json={"question": "who are you"}) as res:
            assert res.status_code == 200
            assert "text/event-stream" in res.headers["content-type"]
            body = "".join(res.iter_text())
            assert "event: metadata" in body
            assert "event: token" in body
            assert "event: done" in body
    finally:
        app.dependency_overrides.clear()
        db.close()


def test_ttl_cache_and_source_extraction():
    cache = TTLCache(max_entries=2, default_ttl_seconds=60.0)
    cache.set("k1", "v1")
    cache.set("k2", "v2")
    assert cache.get("k1") == "v1"
    cache.set("k3", "v3")
    assert cache.get("k2") is None  # LRU evicted
    assert cache.get("k3") == "v3"

    assert query_router._extract_source("Top GitHub repos") == "GITHUB"
    assert query_router._extract_source("Trending Hugging Face models") == "HUGGING_FACE"
    assert query_router._extract_source("Explain RAG") is None

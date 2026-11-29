from datetime import datetime
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import Settings
from app.db.models import TrendReadModel
from app.db.session import get_db
from app.main import app
from app.services import query_router, sql_analytics
from app.services.chunking import chunk_text_with_overlap


def _create_test_session():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    # Create only the trends read table (SQLite does not support pgvector's VECTOR type)
    TrendReadModel.__table__.create(bind=engine)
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

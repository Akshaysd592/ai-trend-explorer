from functools import lru_cache
from typing import Literal
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""

    app_name: str = "ai-intelligence-service"
    app_version: str = "1.0.0"
    server_port: int = 8084
    log_level: str = "INFO"

    # Database (read-only trend analytics + pgvector embeddings + chat history)
    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5433/trend_db"
    db_pool_size: int = 10
    db_max_overflow: int = 10

    # Downstream Spring Boot service
    trend_service_url: str = "http://localhost:8081"
    internal_service_token: str = "dev-internal-service-token-change-in-prod"
    require_internal_auth: bool = False

    # Configurable LLM provider (ollama for local dev, gemini/openai for prod)
    llm_provider: Literal["ollama", "gemini", "openai"] = "ollama"
    ollama_base_url: str = "http://host.docker.internal:11434"
    ollama_model: str = "qwen3:4b"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"

    # Configurable embedding provider & dimension
    embedding_provider: Literal["ollama", "gemini", "sentence_transformers"] = "ollama"
    embedding_model: str = "nomic-embed-text"
    embedding_dimension: int = 768
    embedding_timeout_seconds: float = 30.0

    # Overlapping text chunking settings (characters)
    chunk_size: int = 600
    chunk_overlap: int = 120
    index_readme_enabled: bool = True
    readme_max_chars: int = 4000
    readme_fetch_timeout_seconds: float = 8.0

    # Daily background indexing scheduler
    auto_index_enabled: bool = True
    index_interval_hours: float = 24.0
    index_initial_delay_seconds: float = 60.0
    index_batch_limit: int = 500

    llm_timeout_seconds: float = 90.0

    kafka_bootstrap_servers: str = "localhost:9092"
    kafka_group_id: str = "ai-intelligence-indexer-group"
    kafka_topics: str = "ai.trends.ingested,ai.trends.indexing.requested"
    kafka_max_retries: int = Field(default=5, ge=1)

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()

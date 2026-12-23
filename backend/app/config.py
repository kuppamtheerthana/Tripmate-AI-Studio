from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed environment configuration for the TripMate AI FastAPI backend."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Server & CORS
    fastapi_port: int = 8000
    frontend_origin: str = "http://localhost:3000"

    # LLM providers
    groq_api_key: str = ""
    groq_model: str = ""
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    # Internal service-to-service auth token shared only with Express proxy
    internal_service_token: str = ""

    # External travel APIs
    tavily_api_key: str = ""
    aviationstack_api_key: str = ""
    external_api_timeout_seconds: float = 7.0

    # PostgreSQL checkpointing (LangGraph AsyncPostgresSaver)
    database_url: str = ""
    sql_host: str = ""
    sql_port: int = 5432
    sql_user: str = ""
    sql_password: str = ""
    sql_db_name: str = ""

    # Security hardening for LangGraph checkpoint deserialization
    langgraph_strict_msgpack: bool = True

    @property
    def postgres_uri(self) -> str:
        """Build a PostgreSQL connection URI from DATABASE_URL or SQL_* vars."""
        if self.database_url.strip():
            return self.database_url.strip()
        if all([self.sql_host.strip(), self.sql_user.strip(), self.sql_password, self.sql_db_name.strip()]):
            from urllib.parse import quote_plus

            user = quote_plus(self.sql_user.strip())
            password = quote_plus(self.sql_password)
            host = self.sql_host.strip()
            db = self.sql_db_name.strip()
            if host.startswith("/"):
                return f"postgresql://{user}:{password}@/{db}?host={quote_plus(host)}"
            return f"postgresql://{user}:{password}@{host}:{self.sql_port}/{db}"
        return ""

    @property
    def cors_origins(self) -> list[str]:
        origins = [o.strip() for o in self.frontend_origin.split(",") if o.strip()]
        return origins or ["http://localhost:3000"]

    @property
    def groq_candidate_models(self) -> list[str]:
        if self.groq_model.strip():
            return [self.groq_model.strip()]
        return ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()

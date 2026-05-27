from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# Repo root = .../<repo>/  (backend/app/config.py -> parents[2])
REPO_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Cấu hình ứng dụng, đọc từ file `.env` ở thư mục gốc repo."""

    model_config = SettingsConfigDict(
        env_file=REPO_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Jira
    jira_base_url: str = "https://jira.example.com"
    jira_pat: str = ""
    jira_story_points_field: str = ""
    jira_verify_ssl: bool = True

    # Database
    database_url: str = (
        "postgresql+psycopg://scrummaster:scrummaster@localhost:5432/scrummaster"
    )

    # CORS
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def jira_configured(self) -> bool:
        return bool(self.jira_pat) and "example.com" not in self.jira_base_url


settings = Settings()

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = "sqlite:///./canapply.db"
    admin_token: str = "dev-admin-token"
    cron_token: str = "dev-cron-token"
    # Read-only login for demos: can open every page, cannot send, approve or change anything. Empty = off.
    viewer_token: str = ""
    frontend_origin: str = "http://localhost:3000"

    # AI (any OpenAI-compatible API; default is Google Gemini's free tier)
    ai_api_key: str = ""
    ai_base_url: str = "https://generativelanguage.googleapis.com/v1beta/openai"
    ai_model: str = "gemini-flash-lite-latest"

    # Email (Gmail: smtp.gmail.com + an App Password)
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    from_name: str = ""
    send_daily_limit: int = 15
    # The API checks for approved emails that are due every N minutes by itself (0 turns this off).
    # GitHub Actions also calls /api/tasks/send, which wakes a sleeping free Render instance.
    auto_send_minutes: int = 5
    # Collect new jobs by itself once a day, at this hour Pakistan time (-1 turns it off). If the API was off
    # at that hour, it collects as soon as it starts. GitHub Actions does the same for a sleeping free server.
    auto_collect_hour: int = 8
    # Key for encrypting the email password saved from the dashboard. Defaults to one derived from ADMIN_TOKEN,
    # so changing ADMIN_TOKEN means typing the email password again.
    secret_key: str = ""

    # Optional extra job sources that need a free key
    jooble_api_key: str = ""   # Gulf, Pakistan, UK, US and 60+ countries
    adzuna_app_id: str = ""    # UK, US, Europe, India, Australia...
    adzuna_app_key: str = ""
    # freehire.me (LinkedIn, Bayt, NaukriGulf and more). Free for personal, non-commercial use only: turn it on for your
    # own dashboard, not when other people use this app, unless you have their API plan.
    freehire: bool = False
    # JobSpy (python-jobspy): searches LinkedIn, Indeed, Glassdoor and Bayt. It reads the boards' own search pages,
    # not an official API, and their terms do not allow republishing: personal use only, /api/feed never shares them.
    # Boards to search, comma separated (indeed, linkedin, bayt, glassdoor); empty turns JobSpy off.
    jobspy_sites: str = "indeed,linkedin,bayt"
    # Search terms; every term is searched in Lahore, Karachi, Islamabad, the Gulf and remote (LinkedIn and Bayt use the first two).
    jobspy_terms: str = "software engineer,full stack developer,react developer,frontend developer"
    # LinkedIn blocks one IP after roughly 100 requests, and each job with its description is one request.
    jobspy_linkedin_results: int = 25
    # Optional proxies for JobSpy, comma separated ("user:pass@host:port"); they help most with LinkedIn.
    jobspy_proxies: str = ""
    # Extra company career boards to watch, comma separated, e.g. "greenhouse:vercel,ashby:linear,lever:toptal,
    # smartrecruiters:DeliveryHero" (SmartRecruiters ids are case sensitive)
    extra_boards: str = ""

    max_job_age_days: int = 21

    # Public job feed (/api/feed): which sources it may share. Company career boards are public postings;
    # job boards have their own terms, so add them only after checking (e.g. "greenhouse,lever,ashby,remotive").
    feed_sources: str = "greenhouse,lever,ashby"
    feed_limit: int = 300

    @property
    def sqlalchemy_url(self) -> str:
        url = self.database_url
        if url.startswith("postgres://"):
            url = "postgresql://" + url[len("postgres://"):]
        if url.startswith("postgresql://"):
            url = "postgresql+psycopg://" + url[len("postgresql://"):]
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()

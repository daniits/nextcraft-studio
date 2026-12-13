from collections.abc import Iterator
from datetime import datetime, timezone

from sqlalchemy import (Boolean, DateTime, ForeignKey, Integer, LargeBinary, String, Text, UniqueConstraint,
                        create_engine, inspect, text)
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker

from .config import get_settings


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class Job(Base):
    __tablename__ = "jobs"
    __table_args__ = (UniqueConstraint("source", "source_id", name="uq_job_source"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    source: Mapped[str] = mapped_column(String(32))
    source_id: Mapped[str] = mapped_column(String(128))
    url: Mapped[str] = mapped_column(String(1000), default="")
    apply_url: Mapped[str] = mapped_column(String(1000), default="")
    title: Mapped[str] = mapped_column(String(300), default="")
    company: Mapped[str] = mapped_column(String(200), default="")
    location_text: Mapped[str] = mapped_column(String(500), default="")
    remote: Mapped[bool] = mapped_column(Boolean, default=False)
    markets: Mapped[str] = mapped_column(String(100), default="")  # e.g. "REMOTE,AE"
    description: Mapped[str] = mapped_column(Text, default="")
    contact_email: Mapped[str] = mapped_column(String(200), default="")
    salary: Mapped[str] = mapped_column(String(200), default="")
    posted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    collected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    eligibility: Mapped[str] = mapped_column(String(16), default="unclear")  # open | visa | unclear | restricted
    eligibility_reason: Mapped[str] = mapped_column(String(500), default="")
    fit_score: Mapped[int] = mapped_column(Integer, default=0)
    matched_skills: Mapped[str] = mapped_column(String(300), default="")
    status: Mapped[str] = mapped_column(String(16), default="new")  # new | saved | skipped | drafted | applied
    applied_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    outcome: Mapped[str] = mapped_column(String(16), default="")  # "" | replied | interview | offer | rejected


class Draft(Base):
    __tablename__ = "drafts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    job_id: Mapped[int | None] = mapped_column(ForeignKey("jobs.id", ondelete="SET NULL"), nullable=True)
    follow_up_of: Mapped[int | None] = mapped_column(ForeignKey("drafts.id", ondelete="SET NULL"), nullable=True)
    to_email: Mapped[str] = mapped_column(String(200), default="")
    subject: Mapped[str] = mapped_column(String(300), default="")
    body: Mapped[str] = mapped_column(Text, default="")
    attach_cv: Mapped[bool] = mapped_column(Boolean, default=True)
    status: Mapped[str] = mapped_column(String(16), default="draft")  # draft | approved | sent | failed | cancelled
    scheduled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    replied: Mapped[bool] = mapped_column(Boolean, default=False)
    error: Mapped[str] = mapped_column(String(500), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Profile(Base):
    __tablename__ = "profile"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    name: Mapped[str] = mapped_column(String(120), default="")
    email: Mapped[str] = mapped_column(String(200), default="")
    headline: Mapped[str] = mapped_column(String(300), default="")
    portfolio_url: Mapped[str] = mapped_column(String(300), default="")
    skills: Mapped[str] = mapped_column(Text, default="")          # comma separated
    exclude_skills: Mapped[str] = mapped_column(Text, default="")  # comma separated
    facts: Mapped[str] = mapped_column(Text, default="")           # true things the AI may say, one per line
    learning: Mapped[str] = mapped_column(Text, default="")        # things the AI must NOT claim
    cv_filename: Mapped[str] = mapped_column(String(200), default="")
    cv_bytes: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    cv_text: Mapped[str] = mapped_column(Text, default="")         # plain text pulled from the CV PDF
    strong_skills: Mapped[str] = mapped_column(Text, default="")   # comma separated, up to 4, weigh more in the fit score
    target_roles: Mapped[str] = mapped_column(Text, default="")    # comma separated, e.g. "Frontend Developer, AI Engineer"
    # Email sending set from the dashboard (overrides SMTP_* env vars). The password is stored encrypted.
    smtp_user: Mapped[str] = mapped_column(String(200), default="")
    smtp_password_enc: Mapped[str] = mapped_column(Text, default="")
    from_name: Mapped[str] = mapped_column(String(120), default="")


class RunLog(Base):
    __tablename__ = "runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    kind: Mapped[str] = mapped_column(String(32))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    summary: Mapped[str] = mapped_column(Text, default="")


_settings = get_settings()
engine = create_engine(
    _settings.sqlalchemy_url,
    pool_pre_ping=True,
    connect_args={"check_same_thread": False} if _settings.sqlalchemy_url.startswith("sqlite") else {},
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def init_db() -> None:
    Base.metadata.create_all(engine)
    _add_missing_columns()


def _add_missing_columns() -> None:
    """create_all() never changes existing tables, so add columns that newer versions of the models introduced.
    Only additive: nothing is renamed or dropped."""
    insp = inspect(engine)
    with engine.begin() as conn:
        for table in Base.metadata.sorted_tables:
            if not insp.has_table(table.name):
                continue
            have = {c["name"] for c in insp.get_columns(table.name)}
            for col in table.columns:
                if col.name in have:
                    continue
                ddl = col.type.compile(dialect=engine.dialect)
                default = col.default.arg if col.default is not None and not callable(col.default.arg) else None
                if isinstance(default, str):
                    ddl += " DEFAULT '" + default.replace("'", "''") + "'"
                elif isinstance(default, bool):
                    ddl += " DEFAULT " + ("TRUE" if default else "FALSE")
                elif isinstance(default, int):
                    ddl += f" DEFAULT {default}"
                conn.execute(text(f'ALTER TABLE "{table.name}" ADD COLUMN "{col.name}" {ddl}'))


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

import asyncio
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import Depends, FastAPI, File, Header, HTTPException, Query, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from . import ai, crypto, mailer, skills, tasks
from .collectors import JOBSPY_SOURCES
from .config import get_settings
from .db import Draft, Job, RunLog, SessionLocal, get_db, init_db, utcnow

settings = get_settings()
log = logging.getLogger("canapply")


def _send_due_once() -> None:
    db = SessionLocal()
    try:
        if mailer.is_configured(tasks.get_profile(db)):
            tasks.send_due(db)
    finally:
        db.close()


async def _auto_send_loop(minutes: int) -> None:
    """Sends approved emails when their time comes, without waiting for the GitHub Actions cron."""
    while True:
        await asyncio.sleep(minutes * 60)
        try:
            await run_in_threadpool(_send_due_once)
        except Exception:  # noqa: BLE001 - keep the loop alive
            log.exception("auto-send failed")


PK_TIME = timezone(timedelta(hours=5))


def _collect_if_due(hour: int) -> bool:
    """Collect once a day after `hour` (Pakistan time), unless a collect already ran since then."""
    now = datetime.now(PK_TIME)
    if now.hour < hour:
        return False
    slot = now.replace(hour=hour, minute=0, second=0, microsecond=0)
    db = SessionLocal()
    try:
        last = db.scalar(select(func.max(RunLog.started_at)).where(RunLog.kind == "collect"))
        if last is not None and (last if last.tzinfo else last.replace(tzinfo=timezone.utc)) >= slot:
            return False
        tasks.collect_all(db)
        return True
    finally:
        db.close()


async def _auto_collect_loop(hour: int) -> None:
    """Fresh jobs every morning without pressing "Collect new jobs"."""
    while True:
        try:
            await run_in_threadpool(_collect_if_due, hour)
        except Exception:  # noqa: BLE001 - keep the loop alive
            log.exception("auto-collect failed")
        await asyncio.sleep(600)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    loops = []
    if settings.auto_send_minutes > 0:
        loops.append(asyncio.create_task(_auto_send_loop(settings.auto_send_minutes)))
    if settings.auto_collect_hour >= 0:
        loops.append(asyncio.create_task(_auto_collect_loop(settings.auto_collect_hour)))
    yield
    for loop in loops:
        loop.cancel()


app = FastAPI(title="CanApply API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.frontend_origin.split(",") if o.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _token(authorization: str | None) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Missing token")
    return authorization.split(" ", 1)[1].strip()


def _is_viewer(token: str) -> bool:
    # The admin token always wins, even if VIEWER_TOKEN was set to the same value by mistake.
    return bool(settings.viewer_token) and token == settings.viewer_token and token != settings.admin_token


def require_admin(authorization: str | None = Header(default=None)) -> None:
    token = _token(authorization)
    if _is_viewer(token):
        raise HTTPException(403, "This is a read-only login, so nothing can be sent or changed.")
    if token != settings.admin_token:
        raise HTTPException(401, "Wrong token")


def require_viewer(authorization: str | None = Header(default=None)) -> str:
    """Admin or the read-only viewer token. Returns the role."""
    token = _token(authorization)
    if token == settings.admin_token:
        return "admin"
    if _is_viewer(token):
        return "viewer"
    raise HTTPException(401, "Wrong token")


def require_cron(authorization: str | None = Header(default=None)) -> None:
    token = _token(authorization)
    if _is_viewer(token):
        raise HTTPException(403, "This is a read-only login, so nothing can be sent or changed.")
    if token not in {settings.cron_token, settings.admin_token}:
        raise HTTPException(401, "Wrong token")


# ---------- schemas ----------

class JobOut(BaseModel):
    model_config = {"from_attributes": True}
    id: int
    source: str
    url: str
    apply_url: str
    title: str
    company: str
    location_text: str
    remote: bool
    markets: str
    contact_email: str
    salary: str
    posted_at: datetime | None
    eligibility: str
    eligibility_reason: str
    fit_score: int
    matched_skills: str
    status: str
    applied_at: datetime | None = None
    outcome: str = ""


class JobDetail(JobOut):
    description: str


Outcome = Literal["", "replied", "interview", "offer", "rejected"]


class JobPatch(BaseModel):
    status: Literal["new", "saved", "skipped", "drafted", "applied"] | None = None
    outcome: Outcome | None = None


class ManualApplication(BaseModel):
    title: str
    company: str
    url: str = ""
    applied: bool = True  # False = "to apply" (saved)


class DraftOut(BaseModel):
    model_config = {"from_attributes": True}
    id: int
    job_id: int | None
    follow_up_of: int | None
    to_email: str
    subject: str
    body: str
    attach_cv: bool
    status: str
    scheduled_at: datetime | None
    sent_at: datetime | None
    replied: bool
    error: str
    created_at: datetime
    job_title: str = ""
    job_company: str = ""


class DraftPatch(BaseModel):
    to_email: str | None = None
    subject: str | None = None
    body: str | None = None
    attach_cv: bool | None = None
    scheduled_at: datetime | None = None
    status: Literal["draft", "approved", "cancelled"] | None = None
    replied: bool | None = None


class ProfileIO(BaseModel):
    model_config = {"from_attributes": True}
    name: str = ""
    email: str = ""
    headline: str = ""
    portfolio_url: str = ""
    skills: str = ""
    exclude_skills: str = ""
    facts: str = ""
    learning: str = ""
    strong_skills: str = ""
    target_roles: str = ""
    cv_filename: str = ""


class EmailSettingsIn(BaseModel):
    smtp_user: str
    smtp_password: str = ""  # blank keeps the saved one
    from_name: str = ""


# ---------- routes ----------

@app.get("/health")
def health() -> dict:
    return {"ok": True}


def _feed_rows(db: Session, limit: int) -> list[Job]:
    sources = [x.strip() for x in settings.feed_sources.split(",") if x.strip()]
    since = utcnow() - timedelta(days=settings.max_job_age_days)
    stmt = (select(Job)
            .where(Job.eligibility.in_(["open", "visa"]))
            # personal use only, even when FEED_SOURCES is "all": freehire and the boards JobSpy reads (LinkedIn, Indeed...)
            .where(Job.source.not_in(["freehire", *sorted(JOBSPY_SOURCES)]))
            .where(or_(Job.posted_at >= since, (Job.posted_at.is_(None)) & (Job.collected_at >= since))))
    if "all" not in sources:
        stmt = stmt.where(Job.source.in_(sources))
    return db.scalars(stmt.order_by(Job.posted_at.desc().nulls_last()).limit(limit)).all()


def _feed_item(j: Job) -> dict:
    return {
        "id": j.id,
        "title": j.title,
        "company": j.company,
        "location": j.location_text,
        "remote": j.remote,
        "verdict": "open_to_pakistan" if j.eligibility == "open" else "visa_sponsorship",
        "reason": j.eligibility_reason,
        "apply_url": j.apply_url or j.url,
        "posted_at": j.posted_at.isoformat() if j.posted_at else None,
        "source": j.source,
    }


@app.get("/api/feed")
def job_feed(db: Session = Depends(get_db), format: Literal["json", "rss"] = "json",
             limit: int = Query(200, ge=1, le=1000), pretty: bool = False) -> Response:
    """Public feed of recent jobs that a candidate in Pakistan can apply to (or that sponsor a visa)."""
    from xml.sax.saxutils import escape

    rows = _feed_rows(db, min(limit, settings.feed_limit))
    headers = {"Cache-Control": "public, max-age=3600", "Access-Control-Allow-Origin": "*"}
    if format == "rss":
        items = "".join(
            f"<item><title>{escape(f'{j.title} at {j.company}')}</title><link>{escape(j.apply_url or j.url)}</link>"
            f"<guid isPermaLink=\"false\">canapply-{j.id}</guid>"
            f"<description>{escape(f'{j.location_text} | ' + ('Open to Pakistan' if j.eligibility == 'open' else 'Visa sponsorship') + f' | {j.eligibility_reason}')}</description>"
            + (f"<pubDate>{j.posted_at.strftime('%a, %d %b %Y %H:%M:%S +0000')}</pubDate>" if j.posted_at else "")
            + "</item>"
            for j in rows)
        xml = ('<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>CanApply: jobs open to Pakistan</title>'
               f"<link>{escape(settings.frontend_origin.split(',')[0].strip())}</link><description>Jobs a candidate in Pakistan can actually apply to, checked daily.</description>"
               f"{items}</channel></rss>")
        return Response(xml, media_type="application/rss+xml", headers=headers)
    import json
    body = {"generated_at": utcnow().isoformat(), "count": len(rows), "jobs": [_feed_item(j) for j in rows]}
    return Response(json.dumps(body, ensure_ascii=False, indent=2 if pretty else None),
                    media_type="application/json", headers=headers)


MARKETS = ["REMOTE", "PK", "AE", "SA", "QA", "KW", "UK", "US"]


class JobFilters(BaseModel):
    market: str | None = None
    eligibility: str | None = None
    status: str | None = "new"
    min_score: int = 0
    q: str | None = None
    days: int = 0            # only jobs posted in the last N days (0 = any)
    has_email: bool = False  # only posts that give a contact email


POSTED_DAYS = (1, 3, 5, 14)  # the "Posted" choices on the Jobs page


def _filtered(f: JobFilters, skip: str = ""):
    """SELECT of jobs matching the filters; `skip` leaves one filter out (used for the counts next to its options)."""
    stmt = select(Job).where(Job.fit_score >= f.min_score)
    if skip != "status" and f.status and f.status != "all":
        stmt = stmt.where(Job.status.in_(f.status.split(",")))
    if skip != "eligibility" and f.eligibility and f.eligibility != "all":
        stmt = stmt.where(Job.eligibility.in_(f.eligibility.split(",")))
    if skip != "market" and f.market and f.market != "all":
        stmt = stmt.where(or_(*[Job.markets.like(f"%{m}%") for m in f.market.split(",")]))
    if f.q:
        like = f"%{f.q}%"
        stmt = stmt.where(or_(Job.title.ilike(like), Job.company.ilike(like), Job.description.ilike(like)))
    if skip != "days" and f.days > 0:
        since = utcnow() - timedelta(days=f.days)
        stmt = stmt.where(or_(Job.posted_at >= since, (Job.posted_at.is_(None)) & (Job.collected_at >= since)))
    if f.has_email:
        stmt = stmt.where(Job.contact_email != "")
    return stmt


def _count(db: Session, stmt) -> int:
    return db.scalar(select(func.count()).select_from(stmt.subquery())) or 0


@app.get("/api/jobs", dependencies=[Depends(require_viewer)])
def list_jobs(
    f: JobFilters = Depends(),
    db: Session = Depends(get_db),
    sort: Literal["fit", "newest"] = "fit",
    limit: int = Query(50, le=200),
    offset: int = 0,
) -> dict:
    stmt = _filtered(f)
    order = ((Job.posted_at.desc().nulls_last(), Job.fit_score.desc()) if sort == "newest"
             else (Job.fit_score.desc(), Job.posted_at.desc().nulls_last()))
    rows = db.scalars(stmt.order_by(*order).limit(limit).offset(offset)).all()
    return {"total": _count(db, stmt), "items": [JobOut.model_validate(r) for r in rows]}


@app.get("/api/jobs/facets", dependencies=[Depends(require_viewer)])
def job_facets(f: JobFilters = Depends(), db: Session = Depends(get_db)) -> dict:
    """How many jobs each filter option would show, given the other filters."""
    def grouped(col, skip: str) -> dict:
        sub = _filtered(f, skip).subquery()
        return {k: n for k, n in db.execute(select(sub.c[col], func.count()).group_by(sub.c[col])).all()}

    base = _filtered(f, "market")
    market = {"all": _count(db, base)}
    for m in MARKETS:
        market[m] = _count(db, base.where(Job.markets.like(f"%{m}%")))
    base = _filtered(f, "days")
    days = {"0": _count(db, base)}
    for d in POSTED_DAYS:
        since = utcnow() - timedelta(days=d)
        days[str(d)] = _count(db, base.where(or_(Job.posted_at >= since, (Job.posted_at.is_(None)) & (Job.collected_at >= since))))
    return {"eligibility": grouped("eligibility", "eligibility"), "status": grouped("status", "status"), "market": market,
            "days": days}


@app.get("/api/jobs/{job_id}", response_model=JobDetail, dependencies=[Depends(require_viewer)])
def get_job(job_id: int, db: Session = Depends(get_db)):
    job = db.get(Job, job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    return job


@app.patch("/api/jobs/{job_id}", response_model=JobOut, dependencies=[Depends(require_admin)])
def patch_job(job_id: int, body: JobPatch, db: Session = Depends(get_db)):
    job = db.get(Job, job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    if body.status:
        if body.status == "applied":
            job.applied_at = job.applied_at or utcnow()
        else:
            job.applied_at = None
        job.status = body.status
    if body.outcome is not None:
        job.outcome = body.outcome
        if body.outcome in ("replied", "interview", "offer"):
            # a reply also counts on the emails (reply rate, and no follow-up gets drafted)
            for d in db.scalars(select(Draft).where(Draft.job_id == job.id, Draft.status == "sent")).all():
                d.replied = True
        if body.outcome and job.status != "applied":
            job.status, job.applied_at = "applied", job.applied_at or utcnow()
    db.commit()
    return job


# ---------- application tracker ----------

def _application(job: Job, drafts: list[Draft]) -> dict:
    """Where an application stands: pending (not applied yet), applied (waiting) or a response."""
    sent = [d for d in drafts if d.status == "sent"]
    if job.outcome:
        stage, step = "response", job.outcome
    elif job.status == "applied" or sent:
        stage, step = "applied", "email_sent" if sent else "applied"
    else:
        stage = "pending"
        statuses = {d.status for d in drafts}
        step = ("sending" if "sending" in statuses else "scheduled" if "approved" in statuses
                else "failed" if "failed" in statuses else "draft" if "draft" in statuses else "saved")
    main = sorted([d for d in drafts if not d.follow_up_of], key=lambda d: d.created_at)
    last = main[-1] if main else None
    applied_at = job.applied_at or (min(d.sent_at for d in sent if d.sent_at) if any(d.sent_at for d in sent) else None)
    return {
        "job": JobOut.model_validate(job).model_dump(), "stage": stage, "step": step, "applied_at": applied_at,
        "email": None if not last else {"id": last.id, "status": last.status, "to_email": last.to_email,
                                        "scheduled_at": last.scheduled_at, "sent_at": last.sent_at, "replied": last.replied},
        "follow_ups": sum(1 for d in drafts if d.follow_up_of),
    }


@app.get("/api/applications", dependencies=[Depends(require_viewer)])
def list_applications(db: Session = Depends(get_db)) -> dict:
    with_drafts = select(Draft.job_id).where(Draft.job_id.is_not(None), Draft.status != "cancelled")
    jobs = db.scalars(select(Job).where(or_(Job.status.in_(["saved", "drafted", "applied"]), Job.outcome != "",
                                            Job.id.in_(with_drafts)))).all()
    drafts: dict[int, list[Draft]] = {}
    if jobs:
        for d in db.scalars(select(Draft).where(Draft.job_id.in_([j.id for j in jobs]), Draft.status != "cancelled")).all():
            drafts.setdefault(d.job_id, []).append(d)
    items = [_application(j, drafts.get(j.id, [])) for j in jobs]
    # skipped jobs only stay if an email actually went out
    items = [a for a in items if a["job"]["status"] != "skipped" or a["stage"] != "pending"]
    far = datetime(1970, 1, 1, tzinfo=timezone.utc)

    def when(a: dict) -> datetime:
        t = a["applied_at"] or a["job"]["posted_at"] or far
        return t if t.tzinfo else t.replace(tzinfo=timezone.utc)

    items.sort(key=when, reverse=True)
    counts = {k: sum(1 for a in items if a["stage"] == k) for k in ("pending", "applied", "response")}
    return {"items": items, "counts": counts}


@app.post("/api/applications", dependencies=[Depends(require_admin)])
def add_application(body: ManualApplication, db: Session = Depends(get_db)) -> dict:
    """Track a job you found somewhere else (LinkedIn, a company site…)."""
    if not body.title.strip() or not body.company.strip():
        raise HTTPException(400, "Add the job title and the company")
    import uuid

    job = Job(source="manual", source_id=uuid.uuid4().hex, url=body.url.strip()[:1000], apply_url=body.url.strip()[:1000],
              title=body.title.strip()[:300], company=body.company.strip()[:200], eligibility="open",
              eligibility_reason="Added by you", status="applied" if body.applied else "saved",
              applied_at=utcnow() if body.applied else None, posted_at=utcnow())
    db.add(job)
    db.commit()
    return _application(job, [])


@app.post("/api/jobs/{job_id}/ai-check", response_model=JobOut, dependencies=[Depends(require_admin)])
def ai_check(job_id: int, db: Session = Depends(get_db)):
    job = db.get(Job, job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    try:
        job.eligibility, job.eligibility_reason = ai.recheck_eligibility(job)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"AI check failed: {e}") from e
    db.commit()
    return job


@app.post("/api/jobs/{job_id}/draft", dependencies=[Depends(require_admin)])
def draft_for_job(job_id: int, db: Session = Depends(get_db)):
    job = db.get(Job, job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    d = tasks.create_draft(db, job)
    return _draft_out(db, d)


def _draft_out(db: Session, d: Draft) -> DraftOut:
    out = DraftOut.model_validate(d)
    if d.job_id:
        job = db.get(Job, d.job_id)
        if job:
            out.job_title, out.job_company = job.title, job.company
    return out


@app.get("/api/drafts", dependencies=[Depends(require_viewer)])
def list_drafts(status: str | None = None, db: Session = Depends(get_db)) -> list[DraftOut]:
    stmt = select(Draft)
    if status and status != "all":
        stmt = stmt.where(Draft.status.in_(status.split(",")))
    return [_draft_out(db, d) for d in db.scalars(stmt.order_by(Draft.created_at.desc())).all()]


@app.patch("/api/drafts/{draft_id}", dependencies=[Depends(require_admin)])
def patch_draft(draft_id: int, body: DraftPatch, db: Session = Depends(get_db)) -> DraftOut:
    d = db.get(Draft, draft_id)
    if not d:
        raise HTTPException(404, "Draft not found")
    if d.status == "sent" and (body.subject or body.body or body.to_email):
        raise HTTPException(400, "Already sent")
    for field in ("to_email", "subject", "body", "attach_cv", "replied"):
        val = getattr(body, field)
        if val is not None:
            setattr(d, field, val)
    if body.replied is not None and d.job_id:
        job = db.get(Job, d.job_id)
        if job and body.replied and not job.outcome:
            job.outcome = "replied"
        elif job and not body.replied and job.outcome == "replied":
            job.outcome = ""
    if body.scheduled_at is not None:
        d.scheduled_at = body.scheduled_at if body.scheduled_at.tzinfo else body.scheduled_at.replace(tzinfo=timezone.utc)
    if body.status:
        if body.status == "approved":
            if "@" not in (d.to_email or ""):
                raise HTTPException(400, "Add the recipient's email before approving")
            if not d.scheduled_at:
                d.scheduled_at = datetime.now(timezone.utc)
        d.status = body.status
        d.error = ""
    db.commit()
    return _draft_out(db, d)


@app.post("/api/drafts/{draft_id}/send-now", dependencies=[Depends(require_admin)])
def send_now(draft_id: int, db: Session = Depends(get_db)) -> dict:
    d = db.get(Draft, draft_id)
    if not d:
        raise HTTPException(404, "Draft not found")
    if d.status != "approved":
        raise HTTPException(400, "Approve the email first")
    result = tasks.send_due(db, only_id=d.id)
    db.refresh(d)
    return {"result": result, "draft": _draft_out(db, d)}


@app.get("/api/whoami")
def whoami(role: str = Depends(require_viewer)) -> dict:
    return {"role": role}


@app.get("/api/profile", response_model=ProfileIO)
def get_profile(db: Session = Depends(get_db), role: str = Depends(require_viewer)):
    p = ProfileIO.model_validate(tasks.get_profile(db))
    if role == "viewer":
        p.email = ""  # the viewer sees skills and facts, not the owner's address
    return p


@app.put("/api/profile", response_model=ProfileIO, dependencies=[Depends(require_admin)])
def put_profile(body: ProfileIO, db: Session = Depends(get_db)):
    p = tasks.get_profile(db)
    for field in ("name", "email", "headline", "portfolio_url", "skills", "exclude_skills", "facts", "learning",
                  "strong_skills", "target_roles"):
        setattr(p, field, getattr(body, field))
    p.strong_skills = ", ".join([x.strip() for x in p.strong_skills.split(",") if x.strip()][:4])
    db.commit()
    tasks.rescore_all(db)
    return p


@app.post("/api/profile/cv", response_model=ProfileIO, dependencies=[Depends(require_admin)])
async def upload_cv(file: UploadFile = File(...), db: Session = Depends(get_db)):
    data = await file.read()
    if len(data) > 5 * 1024 * 1024:
        raise HTTPException(400, "CV must be under 5 MB")
    if not data.startswith(b"%PDF"):
        raise HTTPException(400, "Please upload a PDF")
    p = tasks.get_profile(db)
    p.cv_bytes, p.cv_filename = data, (file.filename or "CV.pdf")[:200]
    p.cv_text = skills.pdf_text(data)
    db.commit()
    return p


@app.post("/api/profile/cv/analyze", dependencies=[Depends(require_admin)])
def analyze_cv(db: Session = Depends(get_db)) -> dict:
    """Skills found in the uploaded CV and job roles they fit, for the 'pick your strongest' step."""
    p = tasks.get_profile(db)
    if not p.cv_bytes:
        raise HTTPException(400, "Upload your CV first")
    if not p.cv_text:
        p.cv_text = skills.pdf_text(p.cv_bytes)
        db.commit()
    if not p.cv_text:
        raise HTTPException(400, "Could not read text from this PDF (is it a scanned image?). Add skills by hand below.")
    found, roles, source = skills.find_skills(p.cv_text), [], "keywords"
    if settings.ai_api_key:
        try:
            got = ai.read_cv(p.cv_text)
            found, roles, source = list(dict.fromkeys([*got["skills"], *found])), got["roles"], "ai"
        except Exception:  # noqa: BLE001 - keyword results are still useful
            pass
    roles = list(dict.fromkeys([*roles, *skills.suggest_roles(found, p.cv_text)]))[:5]
    return {"skills": found[:40], "roles": roles, "all_roles": skills.all_roles(), "source": source}


# ---------- email sending set up from the dashboard ----------

def _email_status(db: Session) -> dict:
    p = tasks.get_profile(db)
    c = mailer.creds(p)
    return {
        "configured": c.source != "none", "source": c.source,
        "smtp_user": p.smtp_user or (c.user if c.source == "env" else ""),
        "from_name": p.from_name, "has_password": bool(p.smtp_password_enc),
        # saved, but it can't be decrypted any more (ADMIN_TOKEN or SECRET_KEY changed)
        "needs_password": bool(p.smtp_user and p.smtp_password_enc and not crypto.decrypt(p.smtp_password_enc)),
        "daily_limit": settings.send_daily_limit, "auto_send_minutes": settings.auto_send_minutes,
    }


@app.get("/api/settings/email", dependencies=[Depends(require_admin)])
def get_email_settings(db: Session = Depends(get_db)) -> dict:
    return _email_status(db)


@app.put("/api/settings/email", dependencies=[Depends(require_admin)])
def put_email_settings(body: EmailSettingsIn, db: Session = Depends(get_db)) -> dict:
    user = body.smtp_user.strip()
    if "@" not in user or " " in user:
        raise HTTPException(400, "Enter the full Gmail address, e.g. you@gmail.com")
    p = tasks.get_profile(db)
    pw = "".join(body.smtp_password.split())  # Google shows App Passwords as 4 groups with spaces
    if not pw and not (p.smtp_password_enc and p.smtp_user == user):
        raise HTTPException(400, "Paste the 16-letter App Password")
    p.smtp_user, p.from_name = user, body.from_name.strip()[:120]
    if pw:
        p.smtp_password_enc = crypto.encrypt(pw)
    db.commit()
    return _email_status(db)


@app.delete("/api/settings/email", dependencies=[Depends(require_admin)])
def delete_email_settings(db: Session = Depends(get_db)) -> dict:
    p = tasks.get_profile(db)
    p.smtp_user, p.smtp_password_enc, p.from_name = "", "", ""
    db.commit()
    return _email_status(db)


@app.post("/api/settings/email/test", dependencies=[Depends(require_admin)])
def test_email_settings(db: Session = Depends(get_db)) -> dict:
    try:
        to = mailer.send_test(tasks.get_profile(db))
    except Exception as e:  # noqa: BLE001
        raise HTTPException(400, str(e)) from e
    return {"ok": True, "sent_to": to}


@app.get("/api/stats", dependencies=[Depends(require_viewer)])
def stats(db: Session = Depends(get_db)) -> dict:
    jobs = dict(db.execute(select(Job.status, func.count()).group_by(Job.status)).all())
    elig = dict(db.execute(select(Job.eligibility, func.count()).group_by(Job.eligibility)).all())
    drafts = dict(db.execute(select(Draft.status, func.count()).group_by(Draft.status)).all())
    replied = db.scalar(select(func.count()).select_from(Draft).where(Draft.replied.is_(True))) or 0
    runs = db.scalars(select(RunLog).order_by(RunLog.started_at.desc()).limit(8)).all()
    return {
        "jobs": jobs, "eligibility": elig, "drafts": drafts, "replied": replied,
        "runs": [{"kind": r.kind, "started_at": r.started_at, "finished_at": r.finished_at, "summary": r.summary} for r in runs],
        "config": {"ai": bool(settings.ai_api_key), "smtp": mailer.is_configured(tasks.get_profile(db)), "jooble": bool(settings.jooble_api_key),
                   "daily_limit": settings.send_daily_limit},
    }


# ---------- scheduled tasks (called by GitHub Actions cron, or the dashboard) ----------

@app.post("/api/tasks/collect", dependencies=[Depends(require_cron)])
def task_collect(db: Session = Depends(get_db), only: str | None = None) -> dict:
    return tasks.collect_all(db, only.split(",") if only else None)


@app.post("/api/tasks/send", dependencies=[Depends(require_cron)])
def task_send(db: Session = Depends(get_db)) -> dict:
    return tasks.send_due(db)


@app.post("/api/tasks/followups", dependencies=[Depends(require_cron)])
def task_followups(db: Session = Depends(get_db)) -> dict:
    return {"created": tasks.make_followups(db)}

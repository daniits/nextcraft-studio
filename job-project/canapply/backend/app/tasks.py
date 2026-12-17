import hashlib
import json
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from . import ai, eligibility, mailer, scoring
from .collectors import COLLECTORS, RawJob, http_client
from .config import get_settings
from .db import Draft, Job, Profile, RunLog, utcnow

DEFAULT_PROFILE = dict(
    name="Daniyal Khan",
    email="",
    headline="a full-stack engineer in Lahore with 5+ years in React, Next.js, TypeScript and Node.js",
    portfolio_url="https://daniyal-portfolio-wheat.vercel.app",
    skills="react, next.js, typescript, javascript, node.js, .net, postgresql, prisma, tailwind, docker, ai, llm, agents, mcp, full-stack, frontend, rest",
    exclude_skills="php, laravel, java, spring, rust, flutter, ruby, golang",
    facts="\n".join([
        "- Built the chat screens and .NET (C#) APIs for an AI analytics assistant on an enterprise SaaS: streamed answers, answer ratings, chat history kept separate for each client",
        "- Built NK Studio & Films (nkstudiorjp.com), a live wedding-studio platform in Next.js, TypeScript and PostgreSQL with live QR photo galleries and an AI WhatsApp booking assistant used every day (English, Urdu, Roman Urdu; hands over to a person when unsure)",
        "- Built a Design QA Agent in Node.js/TypeScript that logs into a web app, clicks through every screen, compares it with the Figma design and writes a PDF report",
        "- Built a shared React component library documented in Storybook, used across a company's apps",
        "- Built Basit Oil Store, an offline desktop POS (Electron, SQLite) that replaced a shop's paper registers",
        "- Built AxiisEngine, a Flask server that runs Llama 3.2 1B fully offline",
        "- Works daily with Claude Code, GitHub Copilot and MCP, and reviews every AI-written change",
        "- At Wayout Lab, built a component library that made the team about 35% faster on new screens; promoted to Senior Frontend Developer",
    ]),
    learning="RAG, vector databases, evals, MLOps, NestJS, AWS, Linux server admin, PHP",
)


def get_profile(db: Session) -> Profile:
    p = db.get(Profile, 1)
    if not p:
        p = Profile(id=1, **DEFAULT_PROFILE)
        db.add(p)
        db.commit()
    return p


def _split(s: str) -> list[str]:
    return [x.strip() for x in (s or "").split(",") if x.strip()]


def score_job(job: Job, p: Profile) -> None:
    s, matched = scoring.score(job.title, job.description, _split(p.skills), _split(p.exclude_skills),
                               _split(p.strong_skills), _split(p.target_roles))
    job.fit_score, job.matched_skills = s, ", ".join(matched)[:300]


def _apply_analysis(job: Job, raw: RawJob | None, p: Profile) -> None:
    status, reason = eligibility.check(job.title, job.location_text, job.description,
                                       raw.location_list if raw else None)
    job.eligibility, job.eligibility_reason = status, reason[:500]
    job.markets = eligibility.markets(job.location_text, job.title, job.remote)
    score_job(job, p)


def collect_all(db: Session, only: list[str] | None = None) -> dict:
    p = get_profile(db)
    cutoff = utcnow() - timedelta(days=get_settings().max_job_age_days)
    run = RunLog(kind="collect")
    db.add(run)
    db.commit()
    stats: dict[str, dict] = {}
    with http_client() as client:
        for name, fn in COLLECTORS.items():
            if only and name not in only:
                continue
            st = {"fetched": 0, "new": 0, "old": 0, "error": ""}
            try:
                raws = fn(client)
                for raw in raws:  # long URL-based ids would not fit the column (Postgres enforces the length)
                    if len(raw.source_id) > 128:
                        raw.source_id = "h:" + hashlib.sha1(raw.source_id.encode()).hexdigest()
                st["fetched"] = len(raws)
                # One collector can return several sources (the company-boards collector returns greenhouse, lever and ashby).
                sources = {r.source for r in raws} or {name}
                existing = {(s, sid) for s, sid in db.execute(
                    select(Job.source, Job.source_id).where(Job.source.in_(sources))).all()}
                for raw in raws:
                    if not raw.source_id or (raw.source, raw.source_id) in existing:
                        continue
                    if raw.posted_at and raw.posted_at < cutoff:
                        st["old"] += 1
                        continue
                    job = Job(source=raw.source, source_id=raw.source_id, url=raw.url, apply_url=raw.apply_url,
                              title=raw.title[:300], company=raw.company[:200], location_text=raw.location[:500],
                              remote=raw.remote, description=raw.description, contact_email=raw.contact_email,
                              salary=raw.salary[:200], posted_at=raw.posted_at)
                    _apply_analysis(job, raw, p)
                    db.add(job)
                    existing.add((raw.source, raw.source_id))
                    st["new"] += 1
                db.commit()
            except Exception as e:  # noqa: BLE001 - one broken source must not stop the others
                db.rollback()
                st["error"] = f"{type(e).__name__}: {e}"[:300]
            stats[name] = st
    prune_old(db)
    # Re-check every job, not only the new ones, so improved rules and profile changes reach old jobs too.
    rescore_all(db)
    run.finished_at = utcnow()
    run.summary = json.dumps(stats)
    db.commit()
    return stats


def prune_old(db: Session) -> int:
    """Forget jobs you never touched once their post is older than MAX_JOB_AGE_DAYS (they are not collected
    again, because collection skips posts that old). Saved, drafted and applied jobs are always kept."""
    cutoff = utcnow() - timedelta(days=get_settings().max_job_age_days)
    with_draft = select(Draft.job_id).where(Draft.job_id.is_not(None))
    ids = db.scalars(select(Job.id).where(Job.status.in_(["new", "skipped"]), Job.posted_at.is_not(None),
                                          Job.posted_at < cutoff, Job.id.not_in(with_draft))).all()
    for i in range(0, len(ids), 500):
        db.execute(delete(Job).where(Job.id.in_(ids[i:i + 500])))
    db.commit()
    return len(ids)


def rescore_all(db: Session) -> int:
    p = get_profile(db)
    jobs = db.scalars(select(Job)).all()
    for j in jobs:
        # Himalayas eligibility came from its structured location list, so keep it; rescore the rest fully.
        if j.source != "himalayas":
            _apply_analysis(j, None, p)
        else:
            score_job(j, p)
    db.commit()
    return len(jobs)


def create_draft(db: Session, job: Job) -> Draft:
    p = get_profile(db)
    attach = bool(p.cv_bytes)
    subject, body = ai.draft_email(job, p, attach)
    d = Draft(job_id=job.id, to_email=job.contact_email, subject=subject, body=body, attach_cv=attach)
    db.add(d)
    job.status = "drafted"
    db.commit()
    return d


def _sent_today(db: Session) -> int:
    start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    return db.scalar(select(func.count()).select_from(Draft).where(Draft.status == "sent", Draft.sent_at >= start)) or 0


def send_due(db: Session, only_id: int | None = None) -> dict:
    """Sends approved drafts whose time has come. Nothing is ever sent without status 'approved'."""
    p = get_profile(db)
    limit = get_settings().send_daily_limit
    now = utcnow()
    q = select(Draft).where(Draft.status == "approved")
    if only_id:
        q = q.where(Draft.id == only_id)
    else:
        q = q.where(Draft.scheduled_at <= now)
    due = db.scalars(q.order_by(Draft.scheduled_at)).all()
    sent = failed = skipped = 0
    for d in due:
        if _sent_today(db) >= limit:
            skipped += 1
            continue
        if not d.to_email or "@" not in d.to_email:
            d.status, d.error = "failed", "No recipient email"
            failed += 1
            db.commit()
            continue
        # Claim the draft first, so the built-in sender and the cron can never both send it.
        claimed = db.execute(update(Draft).where(Draft.id == d.id, Draft.status == "approved")
                             .values(status="sending")).rowcount
        db.commit()
        if not claimed:
            continue
        db.refresh(d)
        try:
            mailer.send(d, p)
            d.status, d.sent_at, d.error = "sent", utcnow(), ""
            if d.job_id:
                job = db.get(Job, d.job_id)
                if job:
                    job.status = "applied"
                    job.applied_at = job.applied_at or utcnow()
            sent += 1
        except Exception as e:  # noqa: BLE001
            d.status, d.error = "failed", f"{type(e).__name__}: {e}"[:500]
            failed += 1
        db.commit()
    if due:  # the auto-sender checks every few minutes; only log runs that had something to do
        db.add(RunLog(kind="send", finished_at=utcnow(),
                      summary=json.dumps({"sent": sent, "failed": failed, "over_limit": skipped})))
        db.commit()
    return {"sent": sent, "failed": failed, "over_limit": skipped}


def make_followups(db: Session, after_days: int = 5) -> int:
    """Creates follow-up drafts (status 'draft', so you still approve them) for sent emails with no reply."""
    p = get_profile(db)
    cutoff = utcnow() - timedelta(days=after_days)
    sent = db.scalars(select(Draft).where(Draft.status == "sent", Draft.replied.is_(False),
                                          Draft.follow_up_of.is_(None), Draft.sent_at <= cutoff)).all()
    made = 0
    for d in sent:
        exists = db.scalar(select(func.count()).select_from(Draft).where(Draft.follow_up_of == d.id))
        if exists:
            continue
        subject, body = ai.follow_up_body(d.subject, p)
        db.add(Draft(job_id=d.job_id, follow_up_of=d.id, to_email=d.to_email, subject=subject,
                     body=body, attach_cv=False))
        made += 1
    db.commit()
    return made

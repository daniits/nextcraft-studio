"""Job sources. Each collector returns a list of RawJob. Public APIs and feeds, plus JobSpy (LinkedIn, Indeed, Bayt),
which reads the boards' search pages and is for personal use only (see collect_jobspy).

RemoteOK asks every app that uses its API to link back to the original post and name Remote OK as
the source; the dashboard shows the source and links to the original post for every job.
"""
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone

import httpx

from .config import get_settings
from .textutil import find_email, strip_html

UA = {"User-Agent": "CanApply/0.1 (personal job search tool)"}
TIMEOUT = httpx.Timeout(30.0)


@dataclass
class RawJob:
    source: str
    source_id: str
    title: str
    company: str
    url: str
    location: str = ""
    description: str = ""
    apply_url: str = ""
    remote: bool = False
    salary: str = ""
    contact_email: str = ""
    posted_at: datetime | None = None
    location_list: list[str] | None = field(default=None)  # structured list (Himalayas); None = unknown


def _dt(value) -> datetime | None:
    if value is None or value == "":
        return None
    try:
        if isinstance(value, (int, float)):
            return datetime.fromtimestamp(float(value), tz=timezone.utc)
        s = str(value).replace("Z", "+00:00")
        d = datetime.fromisoformat(s)
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except (ValueError, OSError):
        return None


# ---------- Hacker News "Ask HN: Who is hiring?" (newest thread) ----------

def parse_hn_comment(c: dict, thread_id: str) -> RawJob | None:
    text = strip_html(c.get("text") or "")
    if not text or c.get("parent_id") != int(thread_id) and str(c.get("parent_id")) != str(thread_id):
        return None
    first = text.split("\n", 1)[0]
    parts = [p.strip() for p in first.split("|") if p.strip()]
    if len(parts) < 2:
        return None
    company = parts[0][:200]
    role_rx = r"engineer|developer|founding|cto|programmer|lead|architect|designer|scientist|manager|roles?\b|positions?"
    not_role_rx = r"\b(remote|onsite|on-site|hybrid|full[- ]?time|part[- ]?time|contract|visa|\$|€|£|usd|https?://)"
    title = next((p for p in parts[1:] if re.search(role_rx, p, re.I)), None)
    if not title:
        title = next((p for p in parts[1:] if not re.search(not_role_rx, p, re.I)), "Multiple roles")
    location = " | ".join(p for p in parts[1:] if p != title)[:500]
    return RawJob(
        source="hn",
        source_id=str(c["id"]),
        title=title[:300],
        company=company,
        url=f"https://news.ycombinator.com/item?id={c['id']}",
        location=location,
        description=text[:8000],
        remote=bool(re.search(r"\bremote\b", first, re.I)),
        contact_email=find_email(text),
        posted_at=_dt(c.get("created_at")),
    )


def collect_hn(client: httpx.Client) -> list[RawJob]:
    r = client.get("https://hn.algolia.com/api/v1/search_by_date",
                   params={"tags": "story,author_whoishiring", "hitsPerPage": 10})
    r.raise_for_status()
    thread = next((h for h in r.json()["hits"] if h["title"].startswith("Ask HN: Who is hiring?")), None)
    if not thread:
        return []
    item = client.get(f"https://hn.algolia.com/api/v1/items/{thread['objectID']}").json()
    jobs = [parse_hn_comment(c, thread["objectID"]) for c in item.get("children", [])]
    return [j for j in jobs if j]


# ---------- Remotive ----------

def collect_remotive(client: httpx.Client) -> list[RawJob]:
    r = client.get("https://remotive.com/api/remote-jobs", params={"category": "software-dev", "limit": 150})
    r.raise_for_status()
    out = []
    for j in r.json().get("jobs", []):
        out.append(RawJob(
            source="remotive", source_id=str(j["id"]), title=j.get("title", ""), company=j.get("company_name", ""),
            url=j.get("url", ""), location=j.get("candidate_required_location", "") or "Remote",
            description=strip_html(j.get("description"))[:8000], remote=True, salary=j.get("salary") or "",
            posted_at=_dt(j.get("publication_date")),
        ))
    return out


# ---------- Remote OK (link back + credit required by their terms) ----------

DEV_TAGS = {"dev", "engineer", "javascript", "react", "typescript", "node", "fullstack", "full stack", "frontend",
            "backend", "ai", "python", "golang", "software"}


def collect_remoteok(client: httpx.Client) -> list[RawJob]:
    r = client.get("https://remoteok.com/api", headers={"User-Agent": "Mozilla/5.0 " + UA["User-Agent"]})
    r.raise_for_status()
    out = []
    for j in r.json()[1:]:
        tags = {t.lower() for t in j.get("tags", [])}
        if not tags & DEV_TAGS:
            continue
        sal = ""
        if j.get("salary_min"):
            sal = f"${j['salary_min']:,}–${j.get('salary_max') or j['salary_min']:,}"
        out.append(RawJob(
            source="remoteok", source_id=str(j["id"]), title=j.get("position", ""), company=j.get("company", ""),
            url=j.get("url", ""), apply_url=j.get("apply_url", ""), location=j.get("location", "") or "Remote",
            description=strip_html(j.get("description"))[:8000], remote=True, salary=sal,
            posted_at=_dt(j.get("date")),
        ))
    return out


# ---------- Himalayas (cursor pagination) ----------

HIMALAYAS_SEARCHES = ["full stack", "react", "next.js", "ai engineer", "node.js"]


def _himalayas_pages(client: httpx.Client, pages: int):
    """The newest jobs, then searches limited to jobs open to Pakistan (the newest list is mostly other countries)."""
    cursor = None
    for _ in range(pages):
        r = client.get("https://himalayas.app/jobs/api", params={"limit": 20, **({"cursor": cursor} if cursor else {})})
        r.raise_for_status()
        data = r.json()
        yield data
        cursor = data.get("nextCursor")
        if not cursor:
            break
    for q in HIMALAYAS_SEARCHES:
        r = client.get("https://himalayas.app/jobs/api/search", params={"q": q, "country": "PK", "sort": "recent"})
        if r.status_code == 200:
            yield r.json()


def collect_himalayas(client: httpx.Client, pages: int = 3) -> list[RawJob]:
    out = []
    for data in _himalayas_pages(client, pages):
        for j in data.get("jobs", []):
            cats = " ".join((j.get("categories") or []) + (j.get("parentCategories") or [])).lower()
            if not re.search(r"engineer|develop|software|program|data|ai|machine", cats + " " + j.get("title", "").lower()):
                continue
            locs = j.get("locationRestrictions") or []
            sal = ""
            if j.get("minSalary"):
                sal = f"{j.get('currency') or ''} {j['minSalary']:,}–{j.get('maxSalary') or j['minSalary']:,}".strip()
            out.append(RawJob(
                source="himalayas", source_id=str(j.get("guid") or j.get("applicationLink")), title=j.get("title", ""),
                company=j.get("companyName", ""), url=j.get("applicationLink", ""),
                location=", ".join(locs) if locs else "Remote (worldwide)",
                description=strip_html(j.get("description") or j.get("excerpt"))[:8000], remote=True, salary=sal,
                posted_at=_dt(j.get("pubDate")), location_list=list(locs),
            ))
    return out


# ---------- Jooble (optional, needs a free API key; covers Gulf, Pakistan, UK, US) ----------

JOOBLE_SEARCHES = [
    ("React developer", "Dubai"), ("Full stack developer", "Dubai"), ("Full stack developer", "Abu Dhabi"),
    ("React developer", "Riyadh"), ("Full stack developer", "Doha"), ("Full stack developer", "Kuwait"),
    ("React developer", "Lahore"), ("Next.js developer", "Pakistan"), ("AI engineer", "Dubai"),
    ("React developer", "London"), ("Full stack developer", "United States"),
]


def collect_jooble(client: httpx.Client) -> list[RawJob]:
    key = get_settings().jooble_api_key
    if not key:
        return []
    out = []
    for keywords, location in JOOBLE_SEARCHES:
        r = client.post(f"https://jooble.org/api/{key}", json={"keywords": keywords, "location": location})
        if r.status_code != 200:
            continue
        for j in r.json().get("jobs", []):
            out.append(RawJob(
                source="jooble", source_id=str(j.get("id") or j.get("link")), title=j.get("title", ""),
                company=j.get("company", ""), url=j.get("link", ""), location=j.get("location", "") or location,
                description=strip_html(j.get("snippet"))[:4000], salary=j.get("salary", ""),
                remote=bool(re.search(r"remote", f"{j.get('title','')} {j.get('type','')}", re.I)),
                posted_at=_dt(j.get("updated")),
            ))
    return out


ENG_TITLE = re.compile(
    r"engineer|developer|programmer|full[- ]?stack|front[- ]?end|back[- ]?end|software|\bai\b|\bml\b|\bllm\b|architect|\bsre\b|devops",
    re.I)


def _is_eng(title: str) -> bool:
    return bool(ENG_TITLE.search(title or ""))


# ---------- Jobicy (remote, worldwide) ----------

def collect_jobicy(client: httpx.Client) -> list[RawJob]:
    r = client.get("https://jobicy.com/api/v2/remote-jobs", params={"count": 100})
    r.raise_for_status()
    out = []
    for j in r.json().get("jobs", []):
        if not _is_eng(j.get("jobTitle", "")):
            continue
        sal = ""
        if j.get("annualSalaryMin"):
            sal = f"{j.get('salaryCurrency') or ''} {j['annualSalaryMin']:,}–{j.get('annualSalaryMax') or j['annualSalaryMin']:,}".strip()
        out.append(RawJob(
            source="jobicy", source_id=str(j["id"]), title=j.get("jobTitle", ""), company=j.get("companyName", ""),
            url=j.get("url", ""), location=j.get("jobGeo", "") or "Remote", remote=True, salary=sal,
            description=strip_html(j.get("jobDescription") or j.get("jobExcerpt"))[:8000], posted_at=_dt(j.get("pubDate")),
        ))
    return out


# ---------- Arbeitnow (Europe, many remote) ----------

def collect_arbeitnow(client: httpx.Client) -> list[RawJob]:
    r = client.get("https://www.arbeitnow.com/api/job-board-api")
    r.raise_for_status()
    out = []
    for j in r.json().get("data", []):
        if not _is_eng(j.get("title", "")):
            continue
        remote = bool(j.get("remote"))
        loc = j.get("location", "") or ""
        out.append(RawJob(
            source="arbeitnow", source_id=str(j.get("slug")), title=j.get("title", ""), company=j.get("company_name", ""),
            url=j.get("url", ""), location=(f"Remote ({loc})" if remote and loc else loc or "Remote"), remote=remote,
            description=strip_html(j.get("description"))[:8000], posted_at=_dt(j.get("created_at")),
        ))
    return out


# ---------- We Work Remotely (public RSS feeds) ----------

WWR_FEEDS = [
    "https://weworkremotely.com/categories/remote-full-stack-programming-jobs.rss",
    "https://weworkremotely.com/categories/remote-front-end-programming-jobs.rss",
    "https://weworkremotely.com/categories/remote-back-end-programming-jobs.rss",
]


def _tag(xml: str, name: str) -> str:
    m = re.search(rf"<{name}>(.*?)</{name}>", xml, flags=re.S)
    if not m:
        return ""
    v = m.group(1).strip()
    return v[9:-3] if v.startswith("<![CDATA[") else v


def parse_wwr_item(item: str) -> RawJob | None:
    title = strip_html(_tag(item, "title"))
    company, _, role = title.partition(":")
    link = _tag(item, "guid") or _tag(item, "link")
    if not link or not role:
        return None
    desc = strip_html(_tag(item, "description"))
    region = strip_html(_tag(item, "region"))  # the <country> tag is the company's home, not where you may live
    # WWR's "region" is often "Anywhere in the World" even for US-only roles; the post's own
    # "Headquarters:" line carries the real location (e.g. "Remote - US", "Remote Canada").
    hq = re.search(r"Headquarters:\s*([^\n]{2,120})", desc)
    location = hq.group(1).strip() if hq and hq.group(1).strip().lower() not in {"remote", "anywhere"} else region
    pub = _tag(item, "pubDate")
    try:
        from email.utils import parsedate_to_datetime
        posted = parsedate_to_datetime(pub) if pub else None
    except (TypeError, ValueError):
        posted = None
    return RawJob(source="wwr", source_id=link.split("?")[0], title=role.strip(), company=company.strip(), url=link,
                  location=location or "Remote", remote=True, description=desc[:8000],
                  posted_at=posted)


def collect_wwr(client: httpx.Client) -> list[RawJob]:
    out, seen = [], set()
    for feed in WWR_FEEDS:
        r = client.get(feed)
        if r.status_code != 200:
            continue
        for item in r.text.split("<item>")[1:]:
            job = parse_wwr_item(item.split("</item>")[0])
            if job and job.source_id not in seen:
                seen.add(job.source_id)
                out.append(job)
    return out


# ---------- Working Nomads ----------

def collect_workingnomads(client: httpx.Client) -> list[RawJob]:
    r = client.get("https://www.workingnomads.com/api/exposed_jobs/")
    r.raise_for_status()
    out = []
    for j in r.json():
        if "develop" not in (j.get("category_name") or "").lower() and not _is_eng(j.get("title", "")):
            continue
        out.append(RawJob(
            source="workingnomads", source_id=j.get("url", ""), title=j.get("title", ""), company=j.get("company_name", ""),
            url=j.get("url", ""), location=j.get("location", "") or "Remote", remote=True,
            description=strip_html(j.get("description"))[:8000], posted_at=_dt(j.get("pub_date")),
        ))
    return out


# ---------- Company career boards (Greenhouse, Lever, Ashby public APIs) ----------

# Gulf companies, companies with Pakistan teams, and remote-first product companies. Add more with EXTRA_BOARDS.
COMPANY_BOARDS = [
    # Gulf
    ("greenhouse", "careem", "Careem"), ("greenhouse", "tamara", "Tamara"), ("ashby", "ziina", "Ziina"),
    ("ashby", "leantech", "Lean Technologies"), ("ashby", "rain", "Rain"), ("ashby", "qlub", "Qlub"),
    # Pakistan teams / remote talent networks
    ("greenhouse", "gomotive", "Motive"), ("greenhouse", "turing", "Turing"), ("lever", "toptal", "Toptal"),
    ("ashby", "g2i", "G2i"),
    # Remote-first product companies
    ("greenhouse", "gitlab", "GitLab"), ("greenhouse", "vercel", "Vercel"), ("ashby", "supabase", "Supabase"),
    ("ashby", "posthog", "PostHog"), ("ashby", "zapier", "Zapier"), ("ashby", "n8n", "n8n"), ("ashby", "replit", "Replit"),
    ("ashby", "linear", "Linear"), ("ashby", "clerk", "Clerk"), ("lever", "neon", "Neon"), ("ashby", "render", "Render"),
    ("ashby", "railway", "Railway"), ("ashby", "airbyte", "Airbyte"), ("greenhouse", "grafanalabs", "Grafana Labs"),
    ("greenhouse", "canonical", "Canonical"), ("ashby", "wrapbook", "Wrapbook"), ("ashby", "miro", "Miro"),
    ("greenhouse", "vonage", "Vonage"),
    # Large AI and infrastructure companies (mostly country-restricted, the eligibility check sorts them out)
    ("greenhouse", "anthropic", "Anthropic"), ("ashby", "openai", "OpenAI"), ("greenhouse", "cloudflare", "Cloudflare"),
    ("greenhouse", "datadog", "Datadog"), ("greenhouse", "mongodb", "MongoDB"), ("greenhouse", "elastic", "Elastic"),
    ("greenhouse", "stripe", "Stripe"), ("ashby", "plaid", "Plaid"),
    ("lever", "airalo", "Airalo"), ("ashby", "oyster", "Oyster"),
    # SmartRecruiters: only Pakistan, Gulf and remote roles are kept (Delivery Hero owns foodpanda and talabat)
    ("smartrecruiters", "DeliveryHero", "Delivery Hero"),
]
BOARD_KINDS = {"greenhouse", "lever", "ashby", "smartrecruiters"}


def _boards() -> list[tuple[str, str, str]]:
    extra = []
    for part in (get_settings().extra_boards or "").split(","):
        kind, _, slug = part.strip().partition(":")
        if kind in BOARD_KINDS and slug:
            extra.append((kind, slug, slug))
    return COMPANY_BOARDS + extra


def parse_greenhouse(j: dict, slug: str, company: str) -> RawJob:
    loc = (j.get("location") or {}).get("name", "")
    offices = ", ".join(o.get("name", "") for o in j.get("offices") or [] if o.get("name"))
    location = loc if not offices or offices in loc else f"{loc} · {offices}"
    return RawJob(source="greenhouse", source_id=f"{slug}:{j['id']}", title=j.get("title", ""), company=company,
                  url=j.get("absolute_url", ""), location=location[:500], remote=bool(re.search(r"remote", location, re.I)),
                  description=strip_html(html_unescape(j.get("content") or ""))[:8000], posted_at=_dt(j.get("updated_at")))


def parse_lever(j: dict, slug: str, company: str) -> RawJob:
    cats = j.get("categories") or {}
    locs = cats.get("allLocations") or ([cats["location"]] if cats.get("location") else [])
    wp = (j.get("workplaceType") or "").lower()
    location = ", ".join(locs) + (f" ({wp})" if wp and wp != "unspecified" else "")
    desc = j.get("descriptionPlain") or ""
    for lst in j.get("lists") or []:
        desc += f"\n{lst.get('text', '')}\n{strip_html(lst.get('content', ''))}"
    return RawJob(source="lever", source_id=f"{slug}:{j['id']}", title=j.get("text", ""), company=company,
                  url=j.get("hostedUrl", ""), apply_url=j.get("applyUrl", ""), location=location.strip()[:500],
                  remote=wp == "remote" or bool(re.search(r"remote", location, re.I)),
                  description=desc[:8000], posted_at=_dt((j.get("createdAt") or 0) / 1000 or None))


def parse_ashby(j: dict, slug: str, company: str) -> RawJob:
    locs = [j.get("location") or ""] + [x.get("location", "") for x in j.get("secondaryLocations") or []]
    locs = [x for x in locs if x]
    wp = (j.get("workplaceType") or "").lower()
    location = ", ".join(locs) + (f" ({wp})" if wp else "")
    return RawJob(source="ashby", source_id=f"{slug}:{j['id']}", title=j.get("title", ""), company=company,
                  url=j.get("jobUrl", ""), apply_url=j.get("applyUrl", ""), location=location[:500],
                  remote=bool(j.get("isRemote")) or wp == "remote",
                  description=(j.get("descriptionPlain") or strip_html(j.get("descriptionHtml")))[:8000],
                  posted_at=_dt(j.get("publishedAt")))


def parse_smartrecruiters(j: dict, slug: str, company: str) -> RawJob:
    loc = j.get("location") or {}
    where = loc.get("fullLocation") or ", ".join(x for x in (loc.get("city"), loc.get("country", "").upper()) if x)
    where = re.sub(r"(,\s*)+", ", ", where).strip(", ")
    mode = "remote" if loc.get("remote") else "hybrid" if loc.get("hybrid") else ""
    sections = ((j.get("jobAd") or {}).get("sections") or {})
    desc = "\n".join(strip_html((sections.get(k) or {}).get("text")) for k in ("jobDescription", "qualifications",
                                                                               "additionalInformation"))
    return RawJob(source="smartrecruiters", source_id=f"{slug}:{j['id']}", title=(j.get("name") or "").strip(),
                  company=company, url=j.get("postingUrl") or f"https://jobs.smartrecruiters.com/{slug}/{j['id']}",
                  apply_url=j.get("applyUrl") or "", location=(where + (f" ({mode})" if mode else ""))[:500],
                  remote=mode == "remote", description=desc.strip()[:8000], posted_at=_dt(j.get("releasedDate")))


# Countries kept from big SmartRecruiters boards: Pakistan and the Gulf (remote roles are kept wherever they are)
SR_COUNTRIES = {"pk", "ae", "sa", "qa", "kw", "bh", "om"}


def collect_smartrecruiters(client: httpx.Client, slug: str, company: str) -> list[RawJob]:
    out, offset = [], 0
    while offset < 2000:
        r = client.get(f"https://api.smartrecruiters.com/v1/companies/{slug}/postings",
                       params={"limit": 100, "offset": offset})
        if r.status_code != 200:
            break
        data = r.json()
        page = data.get("content") or []
        for j in page:
            loc = j.get("location") or {}
            if not _is_eng(j.get("name", "")) or ((loc.get("country") or "").lower() not in SR_COUNTRIES
                                                    and not loc.get("remote")):
                continue
            detail = client.get(j["ref"]) if j.get("ref") else None  # the list has no description
            out.append(parse_smartrecruiters(detail.json() if detail is not None and detail.status_code == 200 else j,
                                             slug, company))
        offset += len(page)
        if not page or offset >= (data.get("totalFound") or 0):
            break
    return out


def html_unescape(s: str) -> str:
    import html as _html
    return _html.unescape(s)


def collect_boards(client: httpx.Client) -> list[RawJob]:
    out: list[RawJob] = []
    for kind, slug, company in _boards():
        try:
            if kind == "greenhouse":
                r = client.get(f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs", params={"content": "true"})
                jobs = r.json().get("jobs", []) if r.status_code == 200 else []
                parsed = [parse_greenhouse(j, slug, company) for j in jobs if _is_eng(j.get("title", ""))]
            elif kind == "lever":
                r = client.get(f"https://api.lever.co/v0/postings/{slug}", params={"mode": "json"})
                jobs = r.json() if r.status_code == 200 else []
                parsed = [parse_lever(j, slug, company) for j in jobs if _is_eng(j.get("text", ""))]
            elif kind == "smartrecruiters":
                parsed = collect_smartrecruiters(client, slug, company)
            else:
                r = client.get(f"https://api.ashbyhq.com/posting-api/job-board/{slug}")
                jobs = r.json().get("jobs", []) if r.status_code == 200 else []
                parsed = [parse_ashby(j, slug, company) for j in jobs if _is_eng(j.get("title", "")) and j.get("isListed", True)]
            out.extend(parsed)
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            continue  # one company's board failing must not stop the rest
    return out


# ---------- Adzuna (optional, free key; UK, US and more) ----------

ADZUNA_SEARCHES = [("gb", "react developer"), ("gb", "full stack developer"), ("us", "react developer remote"),
                   ("us", "full stack developer remote"), ("in", "react developer remote")]


def collect_adzuna(client: httpx.Client) -> list[RawJob]:
    s = get_settings()
    if not (s.adzuna_app_id and s.adzuna_app_key):
        return []
    out = []
    for country, what in ADZUNA_SEARCHES:
        r = client.get(f"https://api.adzuna.com/v1/api/jobs/{country}/search/1",
                       params={"app_id": s.adzuna_app_id, "app_key": s.adzuna_app_key, "what": what,
                               "results_per_page": 50, "max_days_old": 14, "content-type": "application/json"})
        if r.status_code != 200:
            continue
        for j in r.json().get("results", []):
            sal = ""
            if j.get("salary_min"):
                sal = f"{int(j['salary_min']):,}–{int(j.get('salary_max') or j['salary_min']):,}"
            out.append(RawJob(
                source="adzuna", source_id=str(j.get("id")), title=strip_html(j.get("title", "")),
                company=(j.get("company") or {}).get("display_name", ""), url=j.get("redirect_url", ""),
                location=(j.get("location") or {}).get("display_name", ""), salary=sal,
                remote=bool(re.search(r"remote", j.get("title", "") + " " + j.get("description", ""), re.I)),
                description=strip_html(j.get("description"))[:4000], posted_at=_dt(j.get("created")),
            ))
    return out


# ---------- Workable (public job search; many Pakistan and Gulf companies hire through it) ----------

WORKABLE_SEARCHES = [(q, place) for place in ("Pakistan", "United Arab Emirates", "Saudi Arabia", "Qatar")
                     for q in ("full stack", "react", "software engineer", "ai engineer")]


def parse_workable(j: dict) -> RawJob:
    loc = j.get("location") or {}
    place = ", ".join(x for x in (loc.get("city"), loc.get("countryName")) if x)
    wp = (j.get("workplace") or "").replace("_", "-")
    desc = "\n".join(strip_html(j.get(k)) for k in ("description", "requirementsSection", "benefitsSection") if j.get(k))
    return RawJob(source="workable", source_id=str(j["id"]), title=j.get("title", ""),
                  company=(j.get("company") or {}).get("title", ""), url=j.get("url", ""),
                  location=(place + (f" ({wp})" if wp else "")).strip(), remote=wp == "remote",
                  description=desc[:8000], posted_at=_dt(j.get("created")))


def collect_workable(client: httpx.Client) -> list[RawJob]:
    out, seen, failed = [], set(), None
    for query, place in WORKABLE_SEARCHES:
        r = client.get("https://jobs.workable.com/api/v1/jobs", params={"query": query, "location": place})
        if r.status_code != 200:
            failed = r
            continue
        for j in r.json().get("jobs", []):
            if j["id"] not in seen and _is_eng(j.get("title", "")):
                seen.add(j["id"])
                out.append(parse_workable(j))
    if failed is not None and not out:
        failed.raise_for_status()  # every search failed: show it in the run log
    return out


# ---------- DMtheFounder (public JSON feed of early-stage startup roles) ----------

def parse_dmthefounder(j: dict) -> RawJob:
    role, _, company = (j.get("title") or "").rpartition(" at ")
    text = strip_html(j.get("content_text"))
    details = text.rpartition("Location:")[2] if "Location:" in text else ""  # "Dubai; Stage: Seed; Salary: $90K"
    location = re.split(r";\s*(?:Stage|Salary):", details)[0].strip()
    salary = details.partition("Salary:")[2].strip()
    return RawJob(source="dmthefounder", source_id=j.get("id") or j["url"], title=role or company, company=company if role else "",
                  url=j["url"], location=location[:500], remote=bool(re.search(r"\bremote\b", location, re.I)),
                  description=text[:8000], salary=salary[:200], posted_at=_dt(j.get("date_published")))


def collect_dmthefounder(client: httpx.Client) -> list[RawJob]:
    r = client.get("https://dmthefounder.com/jobs.json")
    r.raise_for_status()
    jobs = [parse_dmthefounder(j) for j in r.json().get("items", [])]
    return [j for j in jobs if _is_eng(j.title) or re.search(r"founder", j.title, re.I)]


# ---------- freehire (optional, off by default) ----------
# Also carries LinkedIn, Bayt and NaukriGulf listings. Its API is free only for personal, non-commercial use: showing
# or storing the jobs in a product for other people needs their paid API plan. So it stays off until FREEHIRE=true,
# and /api/feed never shares these jobs.

FREEHIRE_SEARCHES = [({"countries": "pk"}, 4), ({"countries": "ae,sa,qa"}, 4), ({"regions": "global", "work_mode": "remote"}, 1)]
FREEHIRE_COUNTRIES = {"pk": "Pakistan", "ae": "United Arab Emirates", "sa": "Saudi Arabia", "qa": "Qatar"}
FREEHIRE_ALREADY_HERE = "himalayas,remotive,remoteok,jobicy,weworkremotely,workingnomads,arbeitnow,workable,adzuna,jooble"


def parse_freehire(j: dict) -> RawJob:
    location = j.get("location") or ""
    for code in j.get("countries") or []:
        name = FREEHIRE_COUNTRIES.get(code)
        if name and name.lower() not in location.lower():
            location = f"{location}, {name}".strip(", ")
    if not location and "global" in (j.get("regions") or []):
        location = "Worldwide"
    mode = j.get("work_mode") or ""
    if mode and mode not in location.lower():
        location = f"{location} ({mode})".strip()
    e = j.get("enrichment") or {}
    sal = ""
    if e.get("salary_min"):
        sal = f"{e.get('salary_currency') or ''} {e['salary_min']:,}–{e.get('salary_max') or e['salary_min']:,}".strip()
    return RawJob(source="freehire", source_id=j["public_slug"], title=j.get("title", ""), company=j.get("company", ""),
                  url=f"https://freehire.me/jobs/{j['public_slug']}", location=location[:500], remote=mode == "remote",
                  description=strip_html(j.get("description"))[:8000], salary=sal, posted_at=_dt(j.get("posted_at")))


def collect_freehire(client: httpx.Client) -> list[RawJob]:
    s = get_settings()
    if not s.freehire:
        return []
    out, seen = [], set()
    for where, pages in FREEHIRE_SEARCHES:
        for page in range(pages):
            r = client.get("https://freehire.me/api/v1/agent/jobs/search", params={
                **where, "category": "fullstack,frontend,software_engineering,ai_engineering", "description_format": "text",
                "source_exclude": FREEHIRE_ALREADY_HERE, "posted_within_days": min(14, s.max_job_age_days),
                "limit": 100, "offset": page * 100})
            r.raise_for_status()
            jobs = r.json().get("data", [])
            for j in jobs:
                if j["public_slug"] not in seen:
                    seen.add(j["public_slug"])
                    out.append(parse_freehire(j))
            if len(jobs) < 100:
                break
    return out


# ---------- JobSpy: LinkedIn, Indeed, Glassdoor, Bayt (personal use only) ----------
# python-jobspy reads the boards' own search pages and apps. It is not an official API: a board can change and break
# it, LinkedIn blocks an IP after roughly 100 requests, and the boards' terms do not allow republishing. So it is for
# your own dashboard only, /api/feed never shares these jobs, and JOBSPY_SITES="" turns it off.

JOBSPY_SOURCES = {"indeed", "linkedin", "glassdoor", "bayt"}
# (location, Indeed country, remote search); Indeed's Pakistan and Gulf sites carry full descriptions
INDEED_PLACES = [("Lahore", "Pakistan", False), ("Karachi", "Pakistan", False), ("Islamabad", "Pakistan", False),
                 ("Pakistan", "Pakistan", True), ("Dubai", "United Arab Emirates", False),
                 ("Abu Dhabi", "United Arab Emirates", False), ("Riyadh", "Saudi Arabia", False),
                 ("Doha", "Qatar", False), ("", "USA", True)]
LINKEDIN_PLACES = [("Pakistan", False), ("United Arab Emirates", False), ("Saudi Arabia", False), ("Worldwide", True)]
GLASSDOOR_PLACES = [("London", "UK"), ("", "USA")]
BAYT_CITIES = ["dubai", "abu dhabi", "riyadh", "doha"]  # Bayt takes no location, so the city goes in the search


def _terms() -> list[str]:
    return [t.strip() for t in get_settings().jobspy_terms.split(",") if t.strip()]


def jobspy_plan(sites: set[str], terms: list[str]) -> list[tuple[str, dict]]:
    """Every search JobSpy runs, in order: Indeed first (fast, full descriptions), LinkedIn last (slow, blocks)."""
    s = get_settings()
    hours = min(s.max_job_age_days, 14) * 24
    plan: list[tuple[str, dict]] = []
    if "indeed" in sites:
        for term in terms:
            for loc, country, remote in INDEED_PLACES:
                # Indeed can't combine hours_old with is_remote, so a remote search puts "remote" in the terms
                plan.append(("indeed", dict(search_term=f"{term} remote" if remote else term, location=loc or None,
                                            country_indeed=country, results_wanted=50, hours_old=hours)))
    if "bayt" in sites:
        for term in terms[:2]:
            for city in BAYT_CITIES:
                plan.append(("bayt", dict(search_term=f"{term} {city}", results_wanted=30)))
    if "glassdoor" in sites:
        for term in terms[:2]:
            for loc, country in GLASSDOOR_PLACES:
                plan.append(("glassdoor", dict(search_term=term, location=loc or None, country_indeed=country,
                                               results_wanted=30, hours_old=hours)))
    if "linkedin" in sites:
        for term in terms[:2]:
            for loc, remote in LINKEDIN_PLACES:
                plan.append(("linkedin", dict(search_term=term, location=loc, is_remote=remote,
                                              results_wanted=s.jobspy_linkedin_results, hours_old=min(hours, 168),
                                              linkedin_fetch_description=True)))
    return plan


def _clean(v):
    """JobSpy returns a pandas table: turn its NaN / NaT / None cells into ''."""
    if v is None:
        return ""
    try:
        if v != v:  # NaN
            return ""
    except (TypeError, ValueError):
        pass
    return v


def parse_jobspy(row: dict) -> RawJob | None:
    g = {k: _clean(v) for k, v in row.items()}
    site, title, url = str(g.get("site") or ""), str(g.get("title") or "").strip(), str(g.get("job_url") or "")
    if site not in JOBSPY_SOURCES or not title or not url:
        return None
    remote = g.get("is_remote") is True or str(g.get("is_remote")).lower() == "true"
    location = str(g.get("location") or "").strip(", ")
    if remote and "remote" not in location.lower():
        location = f"{location} (remote)" if location else "Remote"
    sal = ""
    if g.get("min_amount"):
        lo, hi = int(float(g["min_amount"])), int(float(g.get("max_amount") or g["min_amount"]))
        sal = f"{g.get('currency') or ''} {lo:,}–{hi:,}{' / ' + str(g['interval']) if g.get('interval') else ''}".strip()
    emails = g.get("emails") or []
    if isinstance(emails, str):
        emails = [e.strip() for e in emails.split(",")]
    desc = str(g.get("description") or "")
    return RawJob(source=site, source_id=str(g.get("id") or url), title=title[:300], company=str(g.get("company") or ""),
                  url=url, apply_url=str(g.get("job_url_direct") or ""), location=location[:500] or "Not listed",
                  remote=remote, salary=sal[:200], description=desc[:8000],
                  contact_email=next((e for e in emails if e), "") or find_email(desc),
                  posted_at=_dt(str(g["date_posted"])) if g.get("date_posted") else None)


def collect_jobspy(client: httpx.Client | None = None, scrape=None, pause: float = 4.0) -> list[RawJob]:
    s = get_settings()
    sites = {x.strip().lower() for x in s.jobspy_sites.split(",") if x.strip()} & JOBSPY_SOURCES
    if not sites:
        return []
    if scrape is None:
        from jobspy import scrape_jobs as scrape  # heavy (pandas), so only loaded when it is used
    import time
    proxies = [p.strip() for p in s.jobspy_proxies.split(",") if p.strip()] or None
    out, seen, errors, ok, blocked = [], set(), [], 0, set()
    for site, kw in jobspy_plan(sites, _terms()):
        if site in blocked:
            continue
        try:
            df = scrape(site_name=[site], proxies=proxies, verbose=0, description_format="markdown", **kw)
            rows = df.to_dict("records") if df is not None else []
            ok += 1
        except Exception as e:  # noqa: BLE001 - one search failing must not stop the others
            errors.append(f"{site}: {type(e).__name__}: {e}"[:200])
            rows = []
        if site == "linkedin":
            if not rows:  # LinkedIn answers a blocked IP with nothing: stop asking until next time
                blocked.add(site)
            time.sleep(pause)
        for row in rows:
            job = parse_jobspy(row)
            if not job or not _is_eng(job.title):
                continue
            # The same post is often on Indeed and LinkedIn: keep the first (Indeed, with its description)
            key = (re.sub(r"\W+", " ", job.title.lower()).strip(), job.company.lower().strip())
            if (job.source, job.source_id) in seen or key in seen:
                continue
            seen.update({(job.source, job.source_id), key})
            out.append(job)
    if not ok and errors:
        raise RuntimeError("; ".join(errors[:3]))
    return out


COLLECTORS = {
    "hn": collect_hn,
    "remotive": collect_remotive,
    "remoteok": collect_remoteok,
    "himalayas": collect_himalayas,
    "jobicy": collect_jobicy,
    "wwr": collect_wwr,
    "workingnomads": collect_workingnomads,
    "arbeitnow": collect_arbeitnow,
    "boards": collect_boards,
    "jooble": collect_jooble,
    "adzuna": collect_adzuna,
    "workable": collect_workable,
    "dmthefounder": collect_dmthefounder,
    "freehire": collect_freehire,
    "jobspy": collect_jobspy,  # last: the slowest (LinkedIn)
}


def http_client() -> httpx.Client:
    return httpx.Client(headers=UA, timeout=TIMEOUT, follow_redirects=True)

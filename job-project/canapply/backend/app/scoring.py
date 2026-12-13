"""Fit score 0–100. The job title matters most: a role you want scores high, a different kind of job
(QA, sales, support, solutions...) drops below the default filter however many keywords it shares.
Then skills: real stack skills count more than words almost every post uses (ai, git, rest...).
Your 4 strongest skills count extra."""
import re

from .skills import LIBRARY, role_regex

SYNONYMS = {
    "react": r"react(\.js|js)?",
    "next.js": r"next(\.js|js)",
    "typescript": r"typescript|\bts\b",
    "javascript": r"javascript|\bjs\b|es6",
    "node.js": r"node(\.js|js)?\b",
    ".net": r"\.net|asp\.net|c#|csharp",
    "postgresql": r"postgres(ql)?",
    "prisma": r"prisma",
    "tailwind": r"tailwind",
    "storybook": r"storybook",
    "docker": r"docker",
    "ai": r"\bai\b|artificial intelligence",
    "llm": r"\bllms?\b|large language model|gpt|openai|anthropic|claude|gemini",
    "agents": r"\bagents?\b|agentic",
    "mcp": r"\bmcp\b|model context protocol",
    "rest": r"\brest(ful)?\b|\bapis?\b",
    "redux": r"redux",
    "full-stack": r"full[- ]?stack",
    "frontend": r"front[- ]?end",
}
JUNIOR = (r"\b(intern(ship)?|junior|jr\.?|graduates?|new grads?|grads|trainee|entry[- ]level|apprentice)\b"
          r"|\b(max(imum)?|up to|0\s*[-–to]+\s*[12])\s*(\d\s*)?years? (out of school|of experience)")
# Very senior titles usually ask for 10+ years; they stay visible but drop below the default "fit 40" filter.
TOO_SENIOR = r"\b(principal|distinguished|staff|vp|vice president|director|head of|cto)\b"
TITLE_BONUS = r"full[- ]?stack|front[- ]?end|react|next\.?js|typescript|ai engineer|product engineer|software engineer|founding engineer"


def _rx(skill: str) -> str:
    key = skill.lower().strip()
    return SYNONYMS.get(key) or LIBRARY.get(key) or re.escape(key)


# Words nearly every tech post uses: they count, but for less than a real stack skill.
COMMON = {"ai", "llm", "agents", "rest", "git", "ci/cd", "docker", "backend", "javascript", "css", "seo",
          "sqlite", "vercel", "figma"}
# Titles for a different kind of job than writing product code.
OFF_TRACK = (r"\b(qa|quality|tests?|testing|sdet|solutions?|sales|pre-?sales|support|customer|success|gtm|"
             r"go[- ]to[- ]market|account|manager|director|analyst|scientist|research(er)?|security|devops|sre|"
             r"site reliability|infrastructure|platform engineer|network|embedded|firmware|hardware|designer|"
             r"recruit(er|ing)?|marketing|writer|evangelist|advocate|architect|consultant|specialist|operations)\b")
DEV_TITLE = r"\b(engineer|developer|programmer|swe)\b"


def _hits(rx: str, text: str) -> int:
    return len(re.findall(rx, text))


def score(title: str, description: str, skills: list[str], exclude: list[str],
          strong: list[str] | None = None, roles: list[str] | None = None) -> tuple[int, list[str]]:
    title_l = (title or "").lower()
    text = f"{title_l}\n{(description or '').lower()}"
    strong_l = {x.lower().strip() for x in (strong or []) if x.strip()}
    # strong skills always count, even if they were left out of the main skills list
    all_skills = list(dict.fromkeys([*skills, *(strong or [])]))
    matched = [s for s in all_skills if s.strip() and re.search(_rx(s), text)]

    pts = 10
    pts += min(45, sum(3 if s.lower().strip() in COMMON else 8 for s in matched))
    for s in matched:
        key = s.lower().strip()
        if key not in strong_l:
            continue
        # a common word like "ai" only counts as your strength when the job is really about it
        if key not in COMMON or re.search(_rx(s), title_l) or _hits(_rx(s), text) >= 3:
            pts += 5

    hit = [r for r in (roles or []) if r.strip() and re.search(role_regex(r), title_l)]
    off = bool(re.search(OFF_TRACK, title_l))
    # "Support AI Specialist" doesn't become an AI Engineer job; it only counts if you asked for that kind of role
    wanted = any(not off or re.search(OFF_TRACK, r.lower()) for r in hit)
    if wanted or (not roles and not off and re.search(TITLE_BONUS, title_l)):
        pts += 25
    elif off:
        pts -= 35
    elif re.search(DEV_TITLE, title_l) or re.search(TITLE_BONUS, title_l):
        pts += 12

    if re.search(JUNIOR, title_l):
        pts -= 50
    elif re.search(TOO_SENIOR, title_l):
        pts -= 30
    for ex in exclude:
        if ex.strip() and re.search(_rx(ex), title_l):
            pts -= 45
            break
        if ex.strip() and re.search(_rx(ex), text):
            pts -= 8
    return max(0, min(100, pts)), matched

"""Fit score 0–100 from how many of the profile's skills the post asks for.
Your 4 strongest skills count extra, and a title that matches a role you want gets a bonus."""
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


def score(title: str, description: str, skills: list[str], exclude: list[str],
          strong: list[str] | None = None, roles: list[str] | None = None) -> tuple[int, list[str]]:
    title_l = (title or "").lower()
    text = f"{title_l}\n{(description or '').lower()}"
    strong_l = {x.lower().strip() for x in (strong or []) if x.strip()}
    # strong skills always count, even if they were left out of the main skills list
    all_skills = list(dict.fromkeys([*skills, *(strong or [])]))
    matched = [s for s in all_skills if s.strip() and re.search(_rx(s), text)]
    pts = 15 + min(len(matched), 8) * 9
    pts += 5 * sum(1 for s in matched if s.lower().strip() in strong_l)
    if roles and any(r.strip() and re.search(role_regex(r), title_l) for r in roles):
        pts += 12
    elif re.search(TITLE_BONUS, title_l):
        pts += 13 if not roles else 6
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

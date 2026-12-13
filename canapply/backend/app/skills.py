"""Reads a CV: pulls the text out of the PDF, finds known tech skills in it and suggests job roles.
Works without AI; when AI is configured, main.py merges the AI's list on top."""
import io
import re

# canonical name (as stored in the profile) -> regex on lowercased text
LIBRARY: dict[str, str] = {
    # languages
    "javascript": r"javascript|\bes6\b|ecmascript",
    "typescript": r"typescript",
    "python": r"\bpython\b",
    "java": r"\bjava\b(?!\s*script)",
    "c#": r"c#|\bcsharp\b",
    "c++": r"c\+\+",
    "go": r"\bgolang\b|\bgo\s+(lang|developer|engineer)\b",
    "rust": r"\brust\b",
    "php": r"\bphp\b",
    "ruby": r"\bruby\b(?!\s+on)",
    "kotlin": r"\bkotlin\b",
    "swift": r"\bswift\b",
    "dart": r"\bdart\b",
    "sql": r"\bsql\b",
    "html": r"\bhtml5?\b",
    "css": r"\bcss3?\b",
    # frontend
    "react": r"\breact(\.js|js)?\b(?!\s*native)",
    "next.js": r"\bnext(\.js|js)\b",
    "vue": r"\bvue(\.js|js)?\b",
    "nuxt": r"\bnuxt",
    "angular": r"\bangular",
    "svelte": r"\bsvelte",
    "redux": r"\bredux",
    "tailwind": r"tailwind",
    "sass": r"\bsass\b|\bscss\b",
    "storybook": r"storybook",
    "material ui": r"material[- ]?ui|\bmui\b",
    "shadcn": r"shadcn",
    "framer motion": r"framer[- ]motion",
    "three.js": r"three\.?js",
    "figma": r"\bfigma\b",
    # backend
    "node.js": r"\bnode(\.js|js)?\b",
    "express": r"\bexpress(\.js|js)?\b",
    "nestjs": r"\bnest\.?js\b",
    ".net": r"\.net\b|asp\.net|dotnet",
    "django": r"\bdjango\b",
    "flask": r"\bflask\b",
    "fastapi": r"fastapi",
    "spring": r"\bspring( boot)?\b",
    "laravel": r"\blaravel\b",
    "rails": r"\brails\b|ruby on rails",
    "graphql": r"graphql",
    "rest": r"\brest(ful)?\b( api)?",
    "websockets": r"websockets?|socket\.io",
    "trpc": r"\btrpc\b",
    # data
    "postgresql": r"postgres(ql)?",
    "mysql": r"\bmysql\b",
    "mongodb": r"mongo(db)?\b",
    "redis": r"\bredis\b",
    "sqlite": r"sqlite",
    "prisma": r"\bprisma\b",
    "supabase": r"supabase",
    "firebase": r"firebase",
    "elasticsearch": r"elastic\s?search",
    # cloud / devops
    "docker": r"\bdocker\b",
    "kubernetes": r"kubernetes|\bk8s\b",
    "aws": r"\baws\b|amazon web services",
    "azure": r"\bazure\b",
    "gcp": r"\bgcp\b|google cloud",
    "vercel": r"\bvercel\b",
    "terraform": r"terraform",
    "ci/cd": r"ci/cd|\bci\b|github actions|gitlab ci|jenkins",
    "linux": r"\blinux\b",
    "git": r"\bgit\b|github|gitlab",
    # mobile / desktop
    "react native": r"react[- ]native",
    "flutter": r"\bflutter\b",
    "electron": r"\belectron\b",
    "android": r"\bandroid\b",
    "ios": r"\bios\b",
    # ai / data science
    "ai": r"\bai\b|artificial intelligence",
    "llm": r"\bllms?\b|large language models?|\bgpt\b|openai|anthropic|claude|gemini|llama",
    "agents": r"\bai agents?\b|\bagentic\b|\bagents\b",
    "rag": r"\brag\b|retrieval[- ]augmented",
    "mcp": r"\bmcp\b|model context protocol",
    "langchain": r"langchain|langgraph",
    "machine learning": r"machine learning|\bml\b",
    "pytorch": r"pytorch",
    "tensorflow": r"tensorflow",
    "pandas": r"\bpandas\b",
    # testing / practice
    "jest": r"\bjest\b",
    "playwright": r"playwright",
    "cypress": r"cypress",
    "testing": r"unit test|integration test|\btdd\b|testing library",
    "microservices": r"micro-?services",
    "stripe": r"\bstripe\b",
    "seo": r"\bseo\b",
    "full-stack": r"full[- ]?stack",
    "frontend": r"front[- ]?end",
    "backend": r"back[- ]?end",
}

# role -> regex on a job title (lowercased)
ROLES: dict[str, str] = {
    "Frontend Developer": r"front[- ]?end|\bui\b engineer|ui developer|web developer",
    "React Developer": r"\breact\b(?!\s*native)",
    "Full-stack Developer": r"full[- ]?stack",
    "Backend Developer": r"back[- ]?end|api engineer|server",
    "Software Engineer": r"software (engineer|developer)|\bswe\b|product engineer|founding engineer",
    "AI Engineer": r"\bai\b|\bml\b|machine learning|\bllm\b|genai|applied scientist",
    "Mobile Developer": r"mobile|react native|flutter|\bios\b|android",
    "DevOps Engineer": r"devops|\bsre\b|platform engineer|infrastructure|cloud engineer",
    "Data Engineer": r"\bdata (engineer|scientist|analyst)",
    "Node.js Developer": r"\bnode",
    ".NET Developer": r"\.net|c#",
    "Python Developer": r"python|django|fastapi",
}

_GENERIC = {"developer", "engineer", "senior", "junior", "lead", "the", "and", "remote", "-", "/"}


def pdf_text(data: bytes, max_chars: int = 30000) -> str:
    """Text of a PDF ("" if it can't be read, e.g. a scanned image)."""
    try:
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(data))
        parts = [(page.extract_text() or "") for page in reader.pages[:10]]
        return re.sub(r"[ \t]+", " ", "\n".join(parts)).strip()[:max_chars]
    except Exception:  # noqa: BLE001 - a broken PDF just means no text
        return ""


def find_skills(text: str) -> list[str]:
    """Known skills mentioned in the text, most mentioned first."""
    low = (text or "").lower()
    hits = []
    for name, rx in LIBRARY.items():
        n = len(re.findall(rx, low))
        if n:
            hits.append((n, name))
    hits.sort(key=lambda h: -h[0])
    return [name for _, name in hits]


def suggest_roles(skills: list[str], text: str = "") -> list[str]:
    s = set(skills)
    fe = bool(s & {"react", "next.js", "vue", "angular", "svelte", "tailwind", "frontend", "css"})
    be = bool(s & {"node.js", "express", "nestjs", ".net", "django", "flask", "fastapi", "spring", "laravel", "rails",
                   "postgresql", "mysql", "mongodb", "backend", "graphql"})
    out: list[str] = []
    if fe and be or "full-stack" in s:
        out.append("Full-stack Developer")
    if fe:
        out.append("Frontend Developer")
    if "react" in s:
        out.append("React Developer")
    if be:
        out.append("Backend Developer")
    if s & {"llm", "agents", "rag", "mcp", "langchain", "machine learning", "pytorch", "tensorflow"}:
        out.append("AI Engineer")
    if s & {"react native", "flutter", "android", "ios", "swift", "kotlin"}:
        out.append("Mobile Developer")
    if s & {"kubernetes", "terraform", "aws", "azure", "gcp"} and "docker" in s:
        out.append("DevOps Engineer")
    if "node.js" in s:
        out.append("Node.js Developer")
    if ".net" in s or "c#" in s:
        out.append(".NET Developer")
    if "python" in s:
        out.append("Python Developer")
    if s & {"pandas", "machine learning"} and "python" in s:
        out.append("Data Engineer")
    out.append("Software Engineer")
    return list(dict.fromkeys(out))


def role_regex(role: str) -> str:
    """Regex that finds `role` in a job title: a known pattern, or the role's own non-generic words."""
    for name, rx in ROLES.items():
        if name.lower() == role.lower().strip():
            return rx
    words = [w for w in re.split(r"\s+", role.lower().strip()) if w and w not in _GENERIC]
    return r"\s+".join(re.escape(w) for w in words) if words else r"(?!x)x"


def all_roles() -> list[str]:
    return list(ROLES)

import html
import re

_TAG = re.compile(r"<[^>]+>")
_WS = re.compile(r"[ \t\r\f\v]+")
_EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_OBFUSCATED = re.compile(r"([A-Za-z0-9._%+-]+)\s*[\[(]\s*at\s*[\])]\s*([A-Za-z0-9-]+)\s*[\[(]\s*dot\s*[\])]\s*([A-Za-z.]{2,})", re.I)
_IGNORE_EMAIL_DOMAINS = ("example.com", "sentry.io", "email.com")


def strip_html(text: str | None) -> str:
    if not text:
        return ""
    if "&lt;" in text and "<" not in text.replace("&lt;", ""):
        text = html.unescape(text)  # some feeds send the HTML itself escaped
    text = re.sub(r"<\s*(br|/p|/li|/div|/h\d)\s*/?>", "\n", text, flags=re.I)
    text = re.sub(r"<\s*p\s*>", "\n", text, flags=re.I)
    text = html.unescape(_TAG.sub("", text))
    lines = [_WS.sub(" ", line).strip() for line in text.split("\n")]
    out = "\n".join(line for line in lines if line)
    return out.strip()


def find_email(text: str) -> str:
    """First real-looking email written in the post (also 'name [at] domain [dot] com')."""
    for m in _EMAIL.finditer(text):
        email = m.group(0).rstrip(".")
        if not email.lower().endswith(_IGNORE_EMAIL_DOMAINS):
            return email
    m = _OBFUSCATED.search(text)
    if m:
        return f"{m.group(1)}@{m.group(2)}.{m.group(3)}".rstrip(".")
    return ""


def snippet(text: str, start: int, end: int, pad: int = 70) -> str:
    a, b = max(0, start - pad), min(len(text), end + pad)
    s = text[a:b].replace("\n", " ").strip()
    return ("…" if a > 0 else "") + s + ("…" if b < len(text) else "")

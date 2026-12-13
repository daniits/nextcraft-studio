"""Sends approved emails through SMTP (Gmail: smtp.gmail.com:587 with an App Password).
Credentials saved from the dashboard win over the SMTP_* environment variables."""
import smtplib
from dataclasses import dataclass
from email.message import EmailMessage
from email.utils import formataddr, make_msgid

from . import crypto
from .config import get_settings
from .db import Draft, Profile


@dataclass
class Creds:
    user: str
    password: str
    from_name: str
    source: str  # "dashboard" | "env" | "none"


def creds(p: Profile | None) -> Creds:
    s = get_settings()
    if p is not None and p.smtp_user:
        pw = crypto.decrypt(p.smtp_password_enc)
        if pw:
            return Creds(p.smtp_user, pw, p.from_name or s.from_name or p.name, "dashboard")
    if s.smtp_user and s.smtp_password:
        return Creds(s.smtp_user, s.smtp_password, s.from_name or (p.name if p else ""), "env")
    return Creds("", "", "", "none")


def is_configured(p: Profile | None = None) -> bool:
    return creds(p).source != "none"


def build_message(d: Draft, p: Profile, c: Creds | None = None) -> EmailMessage:
    c = c or creds(p)
    msg = EmailMessage()
    msg["From"] = formataddr((c.from_name or p.name, c.user))
    msg["To"] = d.to_email
    msg["Subject"] = d.subject
    msg["Message-ID"] = make_msgid(domain=c.user.split("@")[-1] if "@" in c.user else None)
    msg.set_content(d.body)
    if d.attach_cv and p.cv_bytes:
        msg.add_attachment(p.cv_bytes, maintype="application", subtype="pdf",
                           filename=p.cv_filename or "CV.pdf")
    return msg


def _deliver(c: Creds, msg: EmailMessage | None) -> None:
    s = get_settings()
    with smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=30) as server:
        server.starttls()
        try:
            server.login(c.user, c.password)
        except smtplib.SMTPAuthenticationError as e:
            raise RuntimeError("Gmail did not accept this email and App Password. Make a new App Password "
                               "(myaccount.google.com/apppasswords) and paste it again.") from e
        if msg is not None:
            server.send_message(msg)


def send(d: Draft, p: Profile) -> None:
    c = creds(p)
    if c.source == "none":
        raise RuntimeError("Email sending is not set up: add your Gmail and App Password in Settings")
    _deliver(c, build_message(d, p, c))


def send_test(p: Profile) -> str:
    """Logs in and sends a short test email to yourself. Returns the address it went to."""
    c = creds(p)
    if c.source == "none":
        raise RuntimeError("Add your Gmail and App Password first")
    msg = EmailMessage()
    msg["From"] = formataddr((c.from_name or p.name, c.user))
    msg["To"] = c.user
    msg["Subject"] = "CanApply: email sending works"
    msg.set_content("This is a test from your CanApply dashboard. Approved emails will now go out from this address "
                    "at the time you schedule them.")
    _deliver(c, msg)
    return c.user

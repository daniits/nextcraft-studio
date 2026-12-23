import os
import tempfile

os.environ["DATABASE_URL"] = "sqlite:///" + os.path.join(tempfile.mkdtemp(), "test.db")
os.environ["ADMIN_TOKEN"] = "t-admin"
os.environ["CRON_TOKEN"] = "t-cron"
os.environ["VIEWER_TOKEN"] = "t-viewer"
os.environ["AI_API_KEY"] = ""
os.environ["SMTP_USER"] = "me@example.org"
os.environ["SMTP_PASSWORD"] = "x"
os.environ["AUTO_SEND_MINUTES"] = "0"
os.environ["AUTO_COLLECT_HOUR"] = "-1"

from datetime import datetime, timedelta, timezone  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import crypto, eligibility, scoring, skills, tasks  # noqa: E402
from app.collectors import parse_hn_comment  # noqa: E402
from app.db import Job, SessionLocal  # noqa: E402
from app.main import app  # noqa: E402

A = {"Authorization": "Bearer t-admin"}


# ---------- "Can I apply?" ----------

@pytest.mark.parametrize("title,loc,desc,expected", [
    ("Senior Engineer", "Remote (Worldwide)", "", "open"),
    ("Engineer", "REMOTE (US or anywhere)", "", "open"),
    ("Engineer", "Remote · Pakistan", "", "open"),
    ("Engineer", "Lahore, Pakistan", "", "open"),
    ("Engineer", "USA Only", "", "restricted"),
    ("Engineer", "Remote", "You must have the right to work in the UK.", "restricted"),
    ("Engineer", "Remote", "We do not offer visa sponsorship.", "restricted"),
    ("Engineer", "Remote", "Open to candidates anywhere in the US.", "restricted"),
    ("Engineer", "Dubai, UAE", "Full relocation package and visa sponsorship provided.", "visa"),
    ("Engineer", "Dubai, UAE", "Great team.", "unclear"),
    ("Engineer", "Colombia", "", "restricted"),
    ("Engineer", "Remote", "Nice product.", "unclear"),
])
def test_eligibility(title, loc, desc, expected):
    status, reason = eligibility.check(title, loc, desc)
    assert status == expected, reason
    assert reason


def test_eligibility_structured_list():
    assert eligibility.check("Dev", "", "", [])[0] == "open"
    assert eligibility.check("Dev", "", "", ["Pakistan", "India"])[0] == "open"
    assert eligibility.check("Dev", "", "", ["Colombia"])[0] == "restricted"


def test_markets():
    assert set(eligibility.markets("Dubai, UAE").split(",")) == {"AE"}
    assert "PK" in eligibility.markets("Lahore")
    assert "REMOTE" in eligibility.markets("Worldwide", remote=True)


# ---------- fit score ----------

def test_score_rewards_matching_stack_and_penalises_php():
    skills = ["react", "next.js", "typescript", "node.js", "postgresql"]
    good, matched = scoring.score("Senior Full Stack Engineer", "React, Next.js, TypeScript, Node, Postgres", skills, ["php"])
    bad, _ = scoring.score("PHP Laravel Developer", "PHP, Laravel, MySQL", skills, ["php", "laravel"])
    junior, _ = scoring.score("Junior React Developer", "React", skills, [])
    assert good > 70 and len(matched) == 5
    assert bad < 30
    assert junior < good


# ---------- Hacker News parsing ----------

def test_parse_hn_comment():
    c = {"id": 1, "parent_id": 99, "created_at": "2026-12-10T10:00:00Z",
         "text": "Acme AI | Founding Engineer | REMOTE (anywhere) | $100k<p>We build agents. Email jobs [at] acme [dot] ai"}
    job = parse_hn_comment(c, "99")
    assert job.company == "Acme AI" and job.title == "Founding Engineer"
    assert job.remote and job.contact_email == "jobs@acme.ai"
    assert parse_hn_comment({**c, "parent_id": 5}, "99") is None


# ---------- API flow: job -> draft -> approve -> send (SMTP mocked) ----------

def test_api_flow(monkeypatch):
    sent = []
    monkeypatch.setattr("app.mailer.send", lambda d, p: sent.append(d.to_email))
    with TestClient(app) as client:
        assert client.get("/api/jobs").status_code == 401
        db = SessionLocal()
        job = Job(source="test", source_id="1", title="Full Stack Engineer", company="Acme", url="https://x",
                  location_text="Remote (worldwide)", remote=True, description="React and Node", status="new",
                  eligibility="open", fit_score=80, posted_at=datetime.now(timezone.utc))
        db.add(job)
        db.commit()
        jid = job.id
        db.close()

        r = client.get("/api/jobs", headers=A, params={"eligibility": "open"})
        assert r.status_code == 200 and r.json()["total"] == 1

        d = client.post(f"/api/jobs/{jid}/draft", headers=A).json()
        assert d["subject"] and d["status"] == "draft"

        # cannot approve without a recipient
        assert client.patch(f"/api/drafts/{d['id']}", headers=A, json={"status": "approved"}).status_code == 400

        # approve for the future: cron must not send it yet
        future = (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()
        client.patch(f"/api/drafts/{d['id']}", headers=A, json={"to_email": "founder@acme.ai", "status": "approved", "scheduled_at": future})
        assert client.post("/api/tasks/send", headers={"Authorization": "Bearer t-cron"}).json()["sent"] == 0

        # send now
        r = client.post(f"/api/drafts/{d['id']}/send-now", headers=A).json()
        assert r["result"]["sent"] == 1 and sent == ["founder@acme.ai"]
        assert r["draft"]["status"] == "sent"

        # a draft that is never approved is never sent
        d2 = client.post(f"/api/jobs/{jid}/draft", headers=A).json()
        client.patch(f"/api/drafts/{d2['id']}", headers=A, json={"to_email": "x@acme.ai"})
        assert client.post("/api/tasks/send", headers={"Authorization": "Bearer t-cron"}).json()["sent"] == 0
        assert sent == ["founder@acme.ai"]


# ---------- CV skills, strong skills and target roles ----------

def test_find_skills_and_roles_from_cv_text():
    cv = ("Senior Frontend Developer. 5 years with React, Next.js and TypeScript. Built REST APIs in Node.js "
          "with PostgreSQL and Prisma. Shipped LLM agents with the OpenAI API. Docker, GitHub Actions. React React.")
    found = skills.find_skills(cv)
    assert found[0] == "react"
    assert {"next.js", "typescript", "node.js", "postgresql", "prisma", "llm", "docker"} <= set(found)
    assert "java" not in found  # "javascript" must not count as java
    roles = skills.suggest_roles(found)
    assert "Full-stack Developer" in roles and "AI Engineer" in roles


def test_strong_skills_and_target_roles_raise_the_score():
    sk = ["react", "node.js", "python"]
    base, _ = scoring.score("Backend Engineer", "Python and Node.js", sk, [])
    strong, _ = scoring.score("Backend Engineer", "Python and Node.js", sk, [], strong=["python"])
    role, _ = scoring.score("Backend Engineer", "Python and Node.js", sk, [], roles=["Backend Developer"])
    assert strong > base and role > base
    # a role you did not pick gets less of a title bonus than one you did
    other, _ = scoring.score("Frontend Engineer", "React", sk, [], roles=["Backend Developer"])
    picked, _ = scoring.score("Frontend Engineer", "React", sk, [], roles=["Frontend Developer"])
    assert picked > other


def test_crypto_roundtrip():
    enc = crypto.encrypt("abcd efgh")
    assert enc and enc != "abcd efgh" and crypto.decrypt(enc) == "abcd efgh"
    assert crypto.decrypt("not-a-token") == ""


# ---------- email settings, facets and filters ----------

def test_email_settings_never_return_the_password():
    with TestClient(app) as client:
        assert client.put("/api/settings/email", headers=A, json={"smtp_user": "nope"}).status_code == 400
        r = client.put("/api/settings/email", headers=A,
                       json={"smtp_user": "me@gmail.com", "smtp_password": "abcd efgh ijkl mnop", "from_name": "Me"})
        body = r.json()
        assert r.status_code == 200 and body["source"] == "dashboard" and body["configured"]
        assert "abcd" not in r.text and "smtp_password" not in body
        db = SessionLocal()
        from app.tasks import get_profile
        p = get_profile(db)
        assert crypto.decrypt(p.smtp_password_enc) == "abcdefghijklmnop"  # spaces removed
        db.close()
        # saving again without a password keeps the old one
        assert client.put("/api/settings/email", headers=A, json={"smtp_user": "me@gmail.com"}).status_code == 200
        assert client.delete("/api/settings/email", headers=A).json()["source"] == "env"


def test_facets_and_new_filters():
    with TestClient(app) as client:
        db = SessionLocal()
        old = datetime.now(timezone.utc) - timedelta(days=10)
        db.add_all([
            Job(source="facet", source_id="a", title="React Dev", company="A", markets="REMOTE", eligibility="open",
                fit_score=90, status="new", contact_email="a@a.io", posted_at=datetime.now(timezone.utc)),
            Job(source="facet", source_id="b", title="Vue Dev", company="B", markets="AE", eligibility="visa",
                fit_score=50, status="new", posted_at=old),
        ])
        db.commit()
        db.close()
        q = {"q": "Dev", "status": "new"}
        f = client.get("/api/jobs/facets", headers=A, params=q).json()
        assert f["market"]["REMOTE"] >= 1 and f["market"]["AE"] >= 1
        assert f["eligibility"].get("open", 0) >= 1 and f["eligibility"].get("visa", 0) >= 1
        recent = client.get("/api/jobs", headers=A, params={**q, "days": 3}).json()["items"]
        assert "Vue Dev" not in [j["title"] for j in recent]
        mail = client.get("/api/jobs", headers=A, params={**q, "has_email": True}).json()["items"]
        assert [j["title"] for j in mail] == ["React Dev"]
        newest = client.get("/api/jobs", headers=A, params={**q, "sort": "newest"}).json()["items"]
        assert newest[0]["title"] == "React Dev"


# ---------- application tracker ----------

def test_application_tracker(monkeypatch):
    monkeypatch.setattr("app.mailer.send", lambda d, p: None)
    with TestClient(app) as client:
        db = SessionLocal()
        j1 = Job(source="track", source_id="1", title="React Dev", company="One", status="saved", eligibility="open")
        j2 = Job(source="track", source_id="2", title="Node Dev", company="Two", status="new", eligibility="open")
        db.add_all([j1, j2])
        db.commit()
        id1, id2 = j1.id, j2.id
        db.close()

        def find(jid):
            items = client.get("/api/applications", headers=A).json()["items"]
            return next((a for a in items if a["job"]["id"] == jid), None)

        assert find(id1)["stage"] == "pending" and find(id1)["step"] == "saved"
        assert find(id2) is None  # a new job you haven't touched isn't an application

        # email drafted, approved and sent -> applied, with the date
        d = client.post(f"/api/jobs/{id2}/draft", headers=A).json()
        assert find(id2)["step"] == "draft"
        client.patch(f"/api/drafts/{d['id']}", headers=A, json={"to_email": "hi@two.io", "status": "approved"})
        assert find(id2)["step"] == "scheduled"
        client.post(f"/api/drafts/{d['id']}/send-now", headers=A)
        a = find(id2)
        assert a["stage"] == "applied" and a["step"] == "email_sent" and a["applied_at"]

        # tick / untick by hand
        client.patch(f"/api/jobs/{id1}", headers=A, json={"status": "applied"})
        assert find(id1)["stage"] == "applied" and find(id1)["applied_at"]
        client.patch(f"/api/jobs/{id1}", headers=A, json={"status": "saved"})
        assert find(id1)["stage"] == "pending" and find(id1)["applied_at"] is None

        # a reply moves it to responses and marks the email replied
        client.patch(f"/api/jobs/{id2}", headers=A, json={"outcome": "interview"})
        assert find(id2)["stage"] == "response" and find(id2)["email"]["replied"] is True

        # a job found elsewhere can be added by hand
        m = client.post("/api/applications", headers=A, json={"title": "Frontend", "company": "Elsewhere", "url": "https://x.io/j"}).json()
        assert m["stage"] == "applied"
        assert client.post("/api/applications", headers=A, json={"title": "", "company": "X"}).status_code == 400
        counts = client.get("/api/applications", headers=A).json()["counts"]
        assert counts["applied"] >= 1 and counts["response"] >= 1 and counts["pending"] >= 1


# ---------- new worldwide sources: parsers ----------

def test_parse_wwr_item():
    from app.collectors import parse_wwr_item
    item = ("<title>Acme: Senior React Developer</title><region>Anywhere in the World</region><country></country>"
            "<pubDate>Wed, 09 Dec 2026 10:00:00 +0000</pubDate><guid>https://weworkremotely.com/remote-jobs/acme-react</guid>"
            "<description><![CDATA[<p>React and Node</p>]]></description>")
    job = parse_wwr_item(item)
    assert job.company == "Acme" and job.title == "Senior React Developer"
    assert job.location == "Anywhere in the World" and job.posted_at.year == 2026
    assert eligibility.check(job.title, job.location, job.description)[0] == "open"


def test_parse_ats_boards():
    from app.collectors import parse_ashby, parse_greenhouse, parse_lever
    gh = parse_greenhouse({"id": 1, "title": "Software Engineer", "location": {"name": "Remote - US"},
                           "absolute_url": "https://x", "content": "&lt;p&gt;Hi&lt;/p&gt;", "updated_at": "2026-12-10T00:00:00Z"},
                          "acme", "Acme")
    assert gh.source_id == "acme:1" and gh.remote and gh.description == "Hi"
    lv = parse_lever({"id": "a", "text": "Frontend Engineer", "categories": {"location": "Dubai"}, "workplaceType": "onsite",
                      "hostedUrl": "https://y", "createdAt": 1797000000000, "descriptionPlain": "React"}, "acme", "Acme")
    assert lv.location.startswith("Dubai") and not lv.remote and lv.posted_at
    ab = parse_ashby({"id": "b", "title": "AI Engineer", "location": "Remote", "isRemote": True,
                      "secondaryLocations": [{"location": "Pakistan"}], "jobUrl": "https://z", "publishedAt": "2026-12-01T00:00:00Z",
                      "descriptionPlain": "LLMs"}, "acme", "Acme")
    assert ab.remote and "Pakistan" in ab.location
    assert eligibility.check(ab.title, ab.location, ab.description)[0] == "open"


def test_anywhere_but_us_hints_is_unclear():
    st, reason = eligibility.check("Frontend Engineer", "Anywhere in the World",
                                   "Great benefits including 401(k) matching and health insurance.")
    assert st == "unclear" and "401(k)" in reason
    assert eligibility.check("Frontend Engineer", "Anywhere in the World", "Work from anywhere, we hire in Asia too. 401(k) for US staff.")[0] == "open"


def test_strip_escaped_html():
    from app.textutil import strip_html
    assert strip_html("&lt;p&gt;Hello &amp;amp; bye&lt;/p&gt;") .startswith("Hello")


def test_us_with_trailing_dot_and_wwr_headquarters():
    assert eligibility.check("Engineer", "Remote", "Legal eligibility to work in the U.S. on an ongoing basis")[0] == "restricted"
    from app.collectors import parse_wwr_item
    item = ("<title>Okta: Senior Engineer</title><region>Anywhere in the World</region>"
            "<guid>https://weworkremotely.com/remote-jobs/okta-x</guid>"
            "<description>&lt;p&gt;&lt;strong&gt;Headquarters:&lt;/strong&gt; Remote - US&lt;/p&gt;&lt;p&gt;Build things&lt;/p&gt;</description>")
    job = parse_wwr_item(item)
    assert job.location == "Remote - US"
    assert eligibility.check(job.title, job.location, job.description)[0] == "restricted"


@pytest.mark.parametrize("loc,expected", [
    ("Canada Remote", "restricted"), ("United States | Remote", "restricted"), ("Remote - Brazil", "restricted"),
    ("San Francisco, CA or Remote, US", "restricted"), ("APAC - Remote", "open"), ("Remote", "open"), ("Dubai", "unclear"),
])
def test_location_beats_friendly_body(loc, expected):
    body = "We are a remote-first team and you can work from anywhere you like."
    assert eligibility.check("Software Engineer", loc, body)[0] == expected


def test_albert_style_post_is_not_a_fit():
    title = "New grads who've SHIPPED AI features (max 2 years out of school) + Principal/Distinguished engineers"
    s, _ = scoring.score(title, "python, claude, postgres, react.js", ["react", "llm", "postgresql"], [])
    assert s < 40
    st, reason = eligibility.check(title, "REMOTE, ALMOST ANYWHERE", "meaningful 401(k) match, platinum PPO")
    assert st == "unclear" and "401(k)" in reason
    staff, _ = scoring.score("Staff Software Engineer", "React TypeScript Node", ["react", "typescript", "node.js"], [])
    senior, _ = scoring.score("Senior Software Engineer", "React TypeScript Node", ["react", "typescript", "node.js"], [])
    assert staff < senior


def test_wrong_kind_of_job_scores_low_even_with_matching_keywords():
    sk = ["react", "next.js", "ai", "llm", "agents", "rest", "git", "ci/cd", "full-stack"]
    strong, roles = ["react", "next.js", "ai", "llm"], ["Full-stack Developer", "Frontend Developer"]
    buzz = "We are an AI company. AI agents, LLM, REST APIs, git, CI/CD, full-stack. AI AI AI."
    for title in ("Senior QA Engineer", "Support AI Automations Specialist", "Senior Solutions Engineer", "GTM Engineer"):
        s, _ = scoring.score(title, buzz, sk, [], strong, roles)
        assert s < 40, title
    fit, _ = scoring.score("Full-Stack Developer", "React, Next.js, TypeScript, AI features", sk, [], strong, roles)
    assert fit >= 70


def test_broad_role_does_not_rescue_an_off_track_title():
    roles = ["AI Engineer"]
    s, _ = scoring.score("Support AI Automations Specialist", "AI, LLM", ["ai", "llm"], [], [], roles)
    ok, _ = scoring.score("AI Engineer", "AI, LLM", ["ai", "llm"], [], [], roles)
    qa, _ = scoring.score("QA Engineer", "Playwright", ["playwright"], [], [], ["QA Engineer"])
    assert s < 40 <= ok and qa >= 40


def test_relocation_alone_is_not_a_visa():
    st, _ = eligibility.check("Engineer", "Palo Alto, CA, US; Remote, US",
                              "This position is not eligible for relocation assistance.")
    assert st == "restricted"
    st, why = eligibility.check("Engineer", "Amsterdam", "We offer relocation assistance to new employees.")
    assert st == "unclear" and "visa" in why
    st, _ = eligibility.check("Engineer", "Amsterdam", "Visa & relocation support possible.")
    assert st == "visa"
    st, _ = eligibility.check("Engineer", "Berlin", "Sorry, we do not offer visa sponsorship.")
    assert st == "restricted"


def test_company_size_worldwide_is_not_work_from_anywhere():
    st, _ = eligibility.check("Engineer", "Remote", "Used by 24,000+ businesses worldwide.")
    assert st == "unclear"
    st, _ = eligibility.check("Engineer", "Remote", "You can work from anywhere.")
    assert st == "open"


def test_public_feed_shares_only_open_jobs_from_allowed_sources():
    now = datetime.now(timezone.utc)
    db = SessionLocal()
    db.add_all([
        Job(source="greenhouse", source_id="feed-1", title="Feed Open", company="A", url="https://a.example/1",
            eligibility="open", eligibility_reason="Remote, worldwide", posted_at=now),
        Job(source="greenhouse", source_id="feed-2", title="Feed Restricted", company="B", url="https://b.example/2",
            eligibility="restricted", posted_at=now),
        Job(source="remotive", source_id="feed-3", title="Feed Board", company="C", url="https://c.example/3",
            eligibility="open", posted_at=now),
        Job(source="lever", source_id="feed-4", title="Feed Old", company="D", url="https://d.example/4",
            eligibility="open", posted_at=now - timedelta(days=90)),
    ])
    db.commit()
    db.close()
    with TestClient(app) as client:
        r = client.get("/api/feed")  # no token needed
        assert r.status_code == 200
        titles = [j["title"] for j in r.json()["jobs"]]
        assert "Feed Open" in titles
        assert not {"Feed Restricted", "Feed Board", "Feed Old"} & set(titles)
        job = next(j for j in r.json()["jobs"] if j["title"] == "Feed Open")
        assert job["verdict"] == "open_to_pakistan" and job["apply_url"] == "https://a.example/1"
        rss = client.get("/api/feed?format=rss")
        assert rss.headers["content-type"].startswith("application/rss+xml")
        assert "Feed Open at A" in rss.text and "Feed Restricted" not in rss.text


@pytest.mark.parametrize("title,location,body,expected", [
    ("Forward Deployed Engineer", "Massachusetts, United States",
     "We can sponsor visas to Germany; for any other country, you need to have existing right to work.", "restricted"),
    ("GTM Engineer", "Germany, Estonia, Netherlands",
     "We can sponsor visas to Germany; for any other country, you need to have existing right to work.", "visa"),
    ("Software Engineer, Observability (Japan, Singapore)", "Remote, APAC (remote)", "We hire globally.", "restricted"),
    ("Senior Customer Engineer, APAC (Based in Singapore)", "Hybrid – Singapore", "", "restricted"),
    ("Senior Customer Engineer, APAC", "Hybrid – Remote India", "", "restricted"),
    ("Senior Support Engineer", "Remote, South Korea – Korea, Republic of",
     "Our engineers work across the Americas, Europe and Asia, from anywhere.", "restricted"),
    ("Software Engineer - Spark (APAC)", "Remote, APAC", "", "open"),
    ("Product Security Engineer", "Remote, Global (remote)", "Fully remote. We hire globally from anywhere.", "open"),
    ("Backend Engineer", "Fully remote", "Work from anywhere in the world.", "open"),
    ("Technical Support Engineer", "Hybrid - Islamabad & Lahore, Pakistan", "", "open"),
    # Live feed, 18 Dec: a country next to a region, and "worldwide customers".
    ("Senior Observability Architect | Germany | Remote", "Germany (Remote) · EMEA",
     "Skills to collaborate with our remote-first internal teams and with our worldwide customers.", "restricted"),
    ("Senior Solutions Architect", "Hong Kong; Singapore; Sydney · APAC", "", "restricted"),
    ("Specialist Solutions Architect, Fraud & Risk (Asia-Pacific)", "Singapore · Singapore Locations", "", "restricted"),
    ("Frontend Engineer", "Remote", "We serve our worldwide customers from a remote-first team.", "unclear"),
    ("Web Developer", "Home based - Worldwide", "", "open"),
    ("Principal Security Engineer", "APAC - Remote; Kuala Lumpur, Malaysia", "", "open"),
    ("Senior Vue Developer", "Europe, Latin America & the Caribbean, Asia-Pacific, the U.S., Canada", "", "open"),
    ("Software Engineer - Digital Workplace", "Home based - EMEA · Home Based - Americas", "", "restricted"),
])
def test_feed_regressions(title, location, body, expected):
    assert eligibility.check(title, location, body)[0] == expected


def test_visa_rules_need_a_visa():
    assert eligibility.check("Head of Events", "Remote", "Decide where we sponsor, where we speak.")[0] != "visa"
    assert eligibility.check("Founding Engineer", "Berlin | ONSITE | VISA + relocation", "")[0] == "visa"
    assert eligibility.check("Engineer", "Berlin", "We can sponsor visas to Germany.")[0] == "visa"


def test_prune_keeps_jobs_you_touched():
    from datetime import timedelta
    from app.db import Job, SessionLocal, utcnow
    db = SessionLocal()
    old = utcnow() - timedelta(days=400)
    for i, st in enumerate(["new", "skipped", "saved", "applied"]):
        db.add(Job(source="test-prune", source_id=str(i), url="u", title="t", company="c", status=st, posted_at=old))
    db.add(Job(source="test-prune", source_id="fresh", url="u", title="t", company="c", status="new", posted_at=utcnow()))
    db.commit()
    assert tasks.prune_old(db) >= 2
    left = sorted(j.source_id for j in db.query(Job).filter(Job.source == "test-prune"))
    assert left == ["2", "3", "fresh"]
    db.close()


def test_viewer_token_can_look_but_not_change_anything():
    V = {"Authorization": "Bearer t-viewer"}
    with TestClient(app) as client:
        assert client.get("/api/whoami", headers=V).json() == {"role": "viewer"}
        assert client.get("/api/whoami", headers=A).json() == {"role": "admin"}
        for path in ["/api/stats", "/api/jobs", "/api/jobs/facets", "/api/applications", "/api/drafts", "/api/profile"]:
            assert client.get(path, headers=V).status_code == 200, path
        assert client.get("/api/profile", headers=V).json()["email"] == ""
        # every write and the email settings stay with the admin
        assert client.get("/api/settings/email", headers=V).status_code == 403
        assert client.put("/api/profile", headers=V, json={}).status_code == 403
        assert client.post("/api/drafts/1/send-now", headers=V).status_code == 403
        assert client.patch("/api/drafts/1", headers=V, json={"status": "approved"}).status_code == 403
        assert client.post("/api/tasks/collect", headers=V).status_code == 403
        assert client.post("/api/tasks/send", headers=V).status_code == 403
        assert client.get("/api/stats", headers={"Authorization": "Bearer nope"}).status_code == 401


def test_admin_still_works_if_viewer_token_equals_admin_token(monkeypatch):
    from app import main
    monkeypatch.setattr(main.settings, "viewer_token", "t-admin")
    with TestClient(app) as client:
        assert client.get("/api/whoami", headers=A).json() == {"role": "admin"}
        assert client.get("/api/settings/email", headers=A).status_code == 200


# ---------- Workable, DMtheFounder, freehire ----------

def test_parse_workable():
    from app.collectors import parse_workable
    job = parse_workable({"id": "w1", "title": "Full Stack Engineer", "description": "<p>React</p>",
                          "requirementsSection": "<ul><li>Node</li></ul>", "url": "https://jobs.workable.com/view/w1",
                          "location": {"city": "Lahore", "countryName": "Pakistan"}, "workplace": "on_site",
                          "created": "2026-12-17T10:00:00.000Z", "company": {"title": "Acme"}})
    assert job.company == "Acme" and job.location == "Lahore, Pakistan (on-site)" and not job.remote
    assert "React" in job.description and "Node" in job.description and job.posted_at.day == 17
    assert eligibility.check(job.title, job.location, job.description)[0] == "open"


def test_parse_dmthefounder():
    from app.collectors import parse_dmthefounder
    job = parse_dmthefounder({"id": "https://d.example/1", "url": "https://d.example/1", "title": "Founding Engineer at Pool",
                              "content_text": "Build it. Location: United States (Remote, US time zones); Stage: Pre-seed; Salary: $90K",
                              "date_published": "2026-12-23T12:58:28.221Z"})
    assert job.title == "Founding Engineer" and job.company == "Pool"
    assert job.remote and job.location == "United States (Remote, US time zones)" and job.salary == "$90K"
    assert eligibility.check(job.title, job.location, job.description)[0] != "open"


def test_parse_freehire_names_the_country():
    from app.collectors import parse_freehire
    job = parse_freehire({"public_slug": "dev-acme-1", "title": "Full Stack Developer", "company": "Acme", "location": "",
                          "countries": ["pk"], "work_mode": "remote", "description": "React", "posted_at": "2026-12-20T00:00:00Z"})
    assert job.location == "Pakistan (remote)" and job.remote and job.url.endswith("/dev-acme-1")
    assert eligibility.check(job.title, job.location, job.description)[0] == "open"


def test_freehire_is_off_by_default_and_never_in_the_public_feed(monkeypatch):
    from app import main
    from app.collectors import collect_freehire
    from app.db import utcnow
    assert collect_freehire(None) == []
    monkeypatch.setattr(main.settings, "feed_sources", "all")
    with TestClient(app) as client:
        db = SessionLocal()
        db.add(Job(source="freehire", source_id="fh-feed", title="Freehire Private", company="A", url="https://f.example/1",
                   eligibility="open", posted_at=utcnow()))
        db.commit()
        db.close()
        assert "Freehire Private" not in client.get("/api/feed").text


# ---------- JobSpy (LinkedIn, Indeed, Bayt) and SmartRecruiters ----------

NAN = float("nan")


def _jobspy_row(**kw):
    row = {"id": "in-1", "site": "indeed", "job_url": "https://pk.indeed.com/viewjob?jk=1", "job_url_direct": None,
           "title": "Full Stack Developer", "company": "Acme", "location": "Lahore, PPB, Pakistan",
           "date_posted": "2026-12-22", "is_remote": False, "min_amount": NAN, "max_amount": NAN, "currency": NAN,
           "interval": NAN, "emails": None, "description": "React, Node.js and PostgreSQL"}
    row.update(kw)
    return row


def test_parse_jobspy_reads_a_pandas_row():
    from app.collectors import parse_jobspy
    job = parse_jobspy(_jobspy_row())
    assert (job.source, job.source_id, job.salary, job.apply_url) == ("indeed", "in-1", "", "")
    assert job.posted_at.year == 2026 and eligibility.check(job.title, job.location, job.description)[0] == "open"
    job = parse_jobspy(_jobspy_row(site="linkedin", id="li-2", is_remote=True, location="", min_amount=3000.0,
                                   max_amount=4500.0, currency="USD", interval="monthly", emails=["hr@acme.example"]))
    assert job.location == "Remote" and job.remote and job.salary == "USD 3,000–4,500 / monthly"
    assert job.contact_email == "hr@acme.example"
    assert parse_jobspy(_jobspy_row(site="zip_recruiter")) is None  # only the boards we chose


def test_collect_jobspy_dedupes_and_stops_linkedin_once_blocked(monkeypatch):
    from app import collectors

    class DF:
        def __init__(self, rows):
            self.rows = rows

        def to_dict(self, orient):
            return self.rows

    calls = []

    def fake_scrape(site_name, **kw):
        site = site_name[0]
        calls.append(site)
        if site == "linkedin":
            return DF([])  # a blocked IP gets nothing back
        if site == "indeed" and kw["search_term"] == "react developer" and kw["location"] == "Lahore":
            return DF([_jobspy_row(), _jobspy_row(id="in-2", title="Sales Manager")])
        return DF([_jobspy_row(site="bayt", id="bayt-9")])  # same title and company as the Indeed post

    monkeypatch.setattr(collectors.get_settings(), "jobspy_sites", "indeed,linkedin,bayt")
    monkeypatch.setattr(collectors.get_settings(), "jobspy_terms", "react developer,full stack developer")
    jobs = collectors.collect_jobspy(scrape=fake_scrape, pause=0)
    assert [(j.source, j.source_id) for j in jobs] == [("indeed", "in-1")]  # no sales job, no Bayt duplicate
    assert calls.count("linkedin") == 1  # stopped after the first empty answer
    monkeypatch.setattr(collectors.get_settings(), "jobspy_sites", "")
    assert collectors.collect_jobspy(scrape=fake_scrape) == []


def test_jobspy_jobs_never_reach_the_public_feed(monkeypatch):
    from app import main
    from app.db import utcnow
    monkeypatch.setattr(main.settings, "feed_sources", "all")
    with TestClient(app) as client:
        db = SessionLocal()
        db.add(Job(source="linkedin", source_id="li-feed", title="Linkedin Private", company="A",
                   url="https://l.example/1", eligibility="open", posted_at=utcnow()))
        db.commit()
        db.close()
        assert "Linkedin Private" not in client.get("/api/feed").text


def test_parse_smartrecruiters():
    from app.collectors import parse_smartrecruiters
    job = parse_smartrecruiters({
        "id": "77", "name": "Senior Backend Engineer ", "releasedDate": "2026-12-20T10:00:00.000Z",
        "location": {"city": "Karachi", "country": "pk", "remote": False, "hybrid": True,
                     "fullLocation": "Karachi, , Pakistan"},
        "postingUrl": "https://jobs.smartrecruiters.com/DeliveryHero/77-x",
        "jobAd": {"sections": {"jobDescription": {"text": "<p>Build <b>APIs</b></p>"},
                               "qualifications": {"text": "<ul><li>Go or Node.js</li></ul>"}}},
    }, "DeliveryHero", "Delivery Hero")
    assert job.location == "Karachi, Pakistan (hybrid)" and job.title == "Senior Backend Engineer"
    assert "Build APIs" in job.description and "Node.js" in job.description and job.source_id == "DeliveryHero:77"

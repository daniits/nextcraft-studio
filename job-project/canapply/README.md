# CanApply · Know before you apply

An AI job agent for developers outside the US and EU. Every day it collects new jobs, checks whether you can
actually apply from where you live (remote region, visa, "no sponsorship", local-only rules), scores how well
each job fits your skills, and drafts honest emails that only use facts from your profile. You read, approve
and schedule each email; it then goes out from your own Gmail at that time.

- **backend/**: FastAPI (Python), SQLAlchemy, Postgres (SQLite locally)
- **frontend/**: Next.js 14: public landing page at `/`, dashboard at `/dashboard` (Overview, Jobs, Tracker, Outreach, Settings)
- **.github/workflows/cron.yml**: daily job collection, email sending every 10 minutes, follow-up drafts

Job sources: Hacker News "Who is hiring?", Remotive, Remote OK, Himalayas, Jobicy, We Work Remotely, Working Nomads,
Arbeitnow, Workable's job search, DMtheFounder, and the public Greenhouse / Lever / Ashby / SmartRecruiters boards of 40 companies (Gulf: Careem, Tamara, Ziina, Lean, Rain;
Delivery Hero's Pakistan and Gulf roles; Pakistan teams: Motive, Turing, Toptal; remote-first: GitLab, Vercel, Supabase, n8n…; add more with `EXTRA_BOARDS`).
**JobSpy** (on by default, `JOBSPY_SITES`) searches Indeed (Lahore, Karachi, Islamabad, Dubai, Abu Dhabi, Riyadh, Doha, remote),
LinkedIn (Pakistan, UAE, Saudi Arabia, worldwide remote) and Bayt. It reads the boards' own search pages, not an official API:
for your own dashboard only, never in the public feed. LinkedIn blocks an IP after about 100 requests, so it stops at the
first empty answer and tries again next time; `JOBSPY_PROXIES` helps.
Optional, with a free key: Jooble (Gulf, Pakistan and 60+ countries) and Adzuna (UK, US, Europe, India). `FREEHIRE=true` adds freehire.me
(LinkedIn, Bayt and NaukriGulf listings) for your own dashboard only: its free API does not allow use in a product for
other people, and the public feed never includes it. Apart from JobSpy, only public APIs and feeds are used. Remote OK requires a link back to the original post, which every job keeps.

## Run locally

```bash
# backend
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                     # set ADMIN_TOKEN at least
uvicorn app.main:app --reload --port 8000
pytest -q                                                # 40 tests

# frontend (new terminal)
cd frontend
npm install
echo "NEXT_PUBLIC_API_URL=http://localhost:8000" > .env.local
npm run dev                                              # http://localhost:3000 (landing), /dashboard to sign in with ADMIN_TOKEN
```
Click **Collect new jobs now** on the Jobs page for the first batch.

## Public job feed

`GET /api/feed` (no login) lists recent jobs that a candidate in Pakistan can apply to, or that sponsor a visa,
with the line each verdict is based on. `?format=rss` gives RSS. It only shares jobs from company career boards
(Greenhouse, Lever, Ashby) by default; set `FEED_SOURCES` to add job boards after checking their terms.

## Deploy (about 30 minutes, all free tiers)

### 1. GitHub
Create a private repo `canapply` and push this folder (the `.gitignore` already skips `node_modules`, `.env`, `*.db`).

### 2. Database: Neon
neon.tech → New project `canapply` → copy the connection string (starts with `postgresql://`).

### 3. Backend: Render
render.com → New → **Blueprint** → pick the repo (it reads `render.yaml`). Fill in:
- `DATABASE_URL`: the Neon string
- `FRONTEND_ORIGIN`: leave as `https://example.com` for now, change after step 4
- `AI_API_KEY`: a **new** Gemini key from aistudio.google.com/api-keys
- `SMTP_USER`: your Gmail address · `SMTP_PASSWORD`: a Gmail **App Password** (myaccount.google.com/apppasswords; needs 2-Step Verification)
- `JOOBLE_API_KEY`: optional

`ADMIN_TOKEN` and `CRON_TOKEN` are generated for you: copy both from the service's Environment tab.
To give someone a read-only look at the dashboard (a demo or a partner), add `VIEWER_TOKEN` with any long random value and send them that. They can open every page but cannot send, approve or change anything, and never see your email settings. Change or delete it to end their access.
Check `https://<your-service>.onrender.com/health` shows `{"ok":true}`.

### 4. Dashboard: Vercel
vercel.com → Add New → Project → the same repo → **Root Directory: `frontend`** →
Environment Variable `NEXT_PUBLIC_API_URL = https://<your-service>.onrender.com` → Deploy.
Then set Render's `FRONTEND_ORIGIN` to your Vercel URL (e.g. `https://canapply.vercel.app`) and save.

### 5. Schedule: GitHub Actions
Repo → Settings → Secrets and variables → Actions → New repository secret:
- `API_URL` = `https://<your-service>.onrender.com`
- `CRON_TOKEN` = the value from Render

Then Actions → "CanApply schedule" → **Run workflow** with `collect` to test it.

### 6. First use
Open the dashboard, sign in with `ADMIN_TOKEN`, go to **Settings** and upload your CV (PDF). CanApply reads the skills in it,
then asks for your 4 strongest skills and the jobs you want; both raise the fit score of matching jobs.
Under **Settings → Email sending**, add your Gmail and an App Password and click **Send test email**. From then on, every
email you approve goes out by itself at its scheduled time (the API checks every `AUTO_SEND_MINUTES`, default 5).

## Safety rules built in
- Nothing is emailed unless you approve it; approved emails go out at their time, at most `SEND_DAILY_LIMIT` per day.
- The Gmail App Password saved from the dashboard is encrypted in the database (key: `SECRET_KEY`, or derived from
  `ADMIN_TOKEN`) and never sent back to the browser. Each email is claimed before sending, so it can't go out twice.
- The AI may only use the facts you list in Settings, and never claims anything in "Learning".
- Job posts are treated as data: instructions hidden inside a post are ignored.
- Render's free plan sleeps after 15 minutes; the workflow wakes it first. GitHub may delay scheduled runs by a few minutes.

## Next
- WhatsApp: daily digest and "1 = send, 2 = skip" approvals (WhatsApp Cloud API)
- "Ask my AI" profile page with recruiter alerts
- MCP server so Claude or ChatGPT can query your pipeline
- Multi-user accounts, so it can be sold as a product

# CanApply live karna: step by step

Sab free hai. Har step ke baad Claude ko batayein, woh check karega.
Har account aap ka apna (personal) hai. Laptop wapas karne se pehle neeche wala "Logout checklist" zaroor karein.

## 1. GitHub: private repo (5 min)
1. github.com par login karein.
2. Upar **+** → **New repository** → Name: `canapply` → **Private** → README, .gitignore, license kuch add na karein → **Create repository**.
3. Claude ko apna GitHub username batayein. Woh code push karega. Ek browser window login ke liye khul sakti hai: wahan khud login karein.

## 2. Neon: database (5 min)
1. neon.tech → GitHub ya Google se sign up.
2. **New project** → name `canapply` → region **AWS Asia Pacific (Singapore)** → Create.
3. **Connection string** copy karein (`postgresql://…` se shuru hoti hai). Yeh password jaisi cheez hai: chat mein paste na karein, seedha Render mein daalein.

## 3. Gemini: AI key (2 min)
1. aistudio.google.com/apikey → **Create API key**.
2. Copy kar ke rakhein (Render mein lagegi). Chat mein paste na karein.

## 4. Render: backend (10 min)
1. render.com → GitHub se sign up → GitHub ko `canapply` repo ka access dein.
2. **New** → **Blueprint** → `canapply` repo chunein. Woh `render.yaml` parh lega.
3. Yeh values bharein:
   - `DATABASE_URL`: Neon wali string
   - `AI_API_KEY`: Gemini key
   - `FRONTEND_ORIGIN`: abhi `https://example.com` likh dein (step 6 mein badlenge)
   - `SMTP_USER`, `SMTP_PASSWORD`, `JOOBLE_API_KEY`, `ADZUNA_*`, `EXTRA_BOARDS`: khaali chhod dein
4. **Apply** → build 5–8 minute leta hai.
5. Service ka URL copy karein (jaise `https://canapply-api.onrender.com`) aur Claude ko batayein. URL secret nahi hai.
6. Render → service → **Environment** → `ADMIN_TOKEN` ki value copy kar ke kahin mehfooz rakhein. Dashboard mein login isi se hoga. Chat mein paste na karein.

## 5. Vercel: dashboard (5 min)
1. vercel.com → GitHub se sign up.
2. **Add New** → **Project** → `canapply` → **Root Directory: `frontend`**.
3. Environment Variable: `NEXT_PUBLIC_API_URL` = Render wala URL.
4. **Deploy**. URL Claude ko batayein (jaise `https://canapply.vercel.app`).

## 6. Render ko Vercel ka pata batana (1 min)
Render → service → Environment → `FRONTEND_ORIGIN` = Vercel URL → **Save** (service khud restart hogi).

## 7. GitHub Actions: roz ka schedule (3 min)
GitHub → `canapply` repo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**:
- `API_URL` = Render URL
- `CRON_TOKEN` = Render → Environment → `CRON_TOKEN` ki value

Phir **Actions** tab → "CanApply schedule" → **Run workflow** → task `collect` → Run. Pehli dafa jobs collect hone mein ~10 minute lagte hain.

## 8. Check
- Vercel URL kholein → **Sign in** → `ADMIN_TOKEN` daalein → Jobs page.
- Monis ke liye feed: `<Render URL>/api/feed` (JSON) aur `<Render URL>/api/feed?format=rss` (RSS).

## Logout checklist (laptop wapas karne se pehle)
- [ ] github.com, render.com, vercel.com, neon.tech, aistudio.google.com: sab se logout
- [ ] Windows **Credential Manager** → Windows Credentials → `git:https://github.com` delete
- [ ] Browser ke saved passwords aur history (in sites ki) delete
- [ ] `Desktop\canapply` folder apne Mac par copy kar ke yahan se delete (ya GitHub par to hai hi)

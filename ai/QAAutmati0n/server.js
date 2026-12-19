const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const { getMe, parseFigmaUrl, previewDesign } = require('./src/figma');
const { chromium } = require('playwright');
const { login, validSelectors } = require('./src/agent');
const { runAudit } = require('./src/audit');
const { writeWorkbook } = require('./src/excel');
const { normalizeChecks } = require('./src/compare');

try { process.loadEnvFile(); } catch { /* .env is optional */ }

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || 'localhost';
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;
const REDIRECT_URI = `${BASE_URL}/auth/figma/callback`;
const REPORTS_DIR = path.join(__dirname, 'reports');
fs.mkdirSync(REPORTS_DIR, { recursive: true });

const app = express();
app.use(express.json({ limit: '1mb' }));

// In-memory sessions: the Figma token never leaves the server or touches disk.
const sessions = new Map();
const parseCookies = header => Object.fromEntries((header || '').split(';').map(c => c.trim().split('=')).filter(([k]) => k));
app.use((req, res, next) => {
  const sid = parseCookies(req.headers.cookie).sid;
  if (sid && sessions.has(sid)) {
    req.session = sessions.get(sid);
  } else {
    const id = crypto.randomBytes(24).toString('hex');
    req.session = { id };
    sessions.set(id, req.session);
    res.setHeader('Set-Cookie', `sid=${id}; HttpOnly; SameSite=Lax; Path=/`);
  }
  next();
});

app.use(express.static(path.join(__dirname, 'public')));
app.use('/reports', express.static(REPORTS_DIR));

// ---------- Figma connection ----------
const oauthEnabled = () => Boolean(process.env.FIGMA_CLIENT_ID && process.env.FIGMA_CLIENT_SECRET);
const publicUser = u => ({ handle: u?.handle || 'Figma user', email: u?.email || '', img: u?.img_url || '' });

app.get('/api/figma/status', (req, res) => {
  const figma = req.session.figma;
  res.json({ connected: Boolean(figma), via: figma?.auth.type, user: figma && publicUser(figma.user), oauthEnabled: oauthEnabled() });
});

app.post('/api/figma/token', async (req, res) => {
  const token = String(req.body.token || '').trim();
  if (!token) return res.status(400).json({ error: 'Paste a Figma personal access token' });
  const auth = { type: 'pat', token };
  try {
    const user = await getMe(auth);
    req.session.figma = { auth, user };
    res.json({ connected: true, user: publicUser(user) });
  } catch (err) {
    res.status(401).json({ error: `Figma rejected this token. ${err.message}` });
  }
});

app.post('/api/figma/disconnect', (req, res) => {
  delete req.session.figma;
  res.json({ connected: false });
});

app.get('/auth/figma', (req, res) => {
  if (!oauthEnabled()) return res.status(400).send('Figma OAuth is not configured. Set FIGMA_CLIENT_ID and FIGMA_CLIENT_SECRET in .env');
  req.session.oauthState = crypto.randomBytes(16).toString('hex');
  const url = new URL('https://www.figma.com/oauth');
  url.search = new URLSearchParams({
    client_id: process.env.FIGMA_CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    scope: process.env.FIGMA_OAUTH_SCOPES || 'current_user:read,file_content:read',
    state: req.session.oauthState,
    response_type: 'code',
  });
  res.redirect(url.toString());
});

app.get('/auth/figma/callback', async (req, res) => {
  const { code, state, error } = req.query;
  if (error || !code || state !== req.session.oauthState) return res.redirect('/?figma=error');
  delete req.session.oauthState;
  try {
    const basic = Buffer.from(`${process.env.FIGMA_CLIENT_ID}:${process.env.FIGMA_CLIENT_SECRET}`).toString('base64');
    const tokenRes = await fetch('https://api.figma.com/v1/oauth/token', {
      method: 'POST',
      headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ redirect_uri: REDIRECT_URI, code, grant_type: 'authorization_code' }),
    });
    if (!tokenRes.ok) throw new Error(`${tokenRes.status} ${await tokenRes.text()}`);
    const auth = { type: 'oauth', token: (await tokenRes.json()).access_token };
    const user = await getMe(auth).catch(() => null);
    req.session.figma = { auth, user };
    res.redirect('/?figma=connected');
  } catch (err) {
    console.error('Figma OAuth failed:', err.message);
    res.redirect('/?figma=error');
  }
});

// ---------- Setup previews ----------
app.post('/api/figma/preview', async (req, res) => {
  if (!req.session.figma) return res.status(401).json({ error: 'Connect Figma first' });
  try {
    res.json(await previewDesign(String(req.body?.figmaUrl || ''), req.session.figma.auth));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// One screenshot of the testing link, so the user can see the start page (usually the login screen) before the audit.
let previewBusy = false;
app.post('/api/site/preview', async (req, res) => {
  req.setTimeout?.(120000);
  const url = String(req.body?.url || '');
  if (!isHttpUrl(url)) return res.status(400).json({ error: 'Testing link must start with http:// or https://' });
  if (previewBusy) return res.status(429).json({ error: 'A preview is already loading. Try again in a moment.' });
  previewBusy = true;
  const mobile = req.body?.device === 'mobile';
  const width = mobile ? Math.min(Math.max(Number(req.body?.width) || 390, 320), 600) : Math.min(Math.max(Number(req.body?.width) || 1440, 800), 1920);
  let browser;
  try {
    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width, height: mobile ? 844 : 900 }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    const loginForm = await page.evaluate(() => {
      const shown = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
      const any = sel => [...document.querySelectorAll(sel)].some(shown);
      return {
        email: any('input[type=email], input[name*="email" i], input[id*="email" i], input[autocomplete=username], input[name*="user" i]'),
        password: any('input[type=password]'),
      };
    });
    const snap = async () => {
      const height = Math.min(await page.evaluate(() => document.documentElement.scrollHeight), 2400);
      const shot = await page.screenshot({ type: 'jpeg', quality: 72, clip: { x: 0, y: 0, width, height: Math.max(height, 400) } });
      return { image: `data:image/jpeg;base64,${shot.toString('base64')}`, title: await page.title(), url: page.url() };
    };
    const start = await snap();
    const result = { ...start, finalUrl: start.url, status: response?.status() ?? null, width, login: loginForm };

    // "Try login": sign in with the same code the audit uses, and show the screen it lands on.
    const s = req.body?.signIn;
    if (s) {
      const steps = [];
      const log = (msg, level = 'info') => steps.push({ msg: String(msg), level });
      const opts = {
        email: String(s.email || ''),
        password: String(s.password || ''),
        loginFlow: ['two-step', 'auto', 'one-step'].includes(s.loginFlow) ? s.loginFlow : 'two-step',
        selectors: await validSelectors(page, s.selectors || {}, log),
      };
      try {
        if (!opts.email || !opts.password) throw new Error('Add the login email and password first.');
        await login(page, opts, log);
        result.after = { ok: true, ...(await snap()) };
      } catch (err) {
        result.after = { ok: false, error: err.message, ...(await snap().catch(() => ({}))) };
      }
      result.after.steps = steps;
    }
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: `Could not open the page: ${err.message.split('\n')[0]}` });
  } finally {
    previewBusy = false;
    await browser?.close().catch(() => {});
  }
});

// ---------- Audits ----------
const jobs = new Map();
const isHttpUrl = s => { try { return /^https?:$/.test(new URL(s).protocol); } catch { return false; } };

app.post('/api/audit', (req, res) => {
  if (!req.session.figma) return res.status(401).json({ error: 'Connect Figma first' });
  const b = req.body || {};
  if (!isHttpUrl(b.testUrl)) return res.status(400).json({ error: 'Testing website link must start with http:// or https://' });
  if (b.afterLoginUrl && !isHttpUrl(b.afterLoginUrl)) return res.status(400).json({ error: 'The "page after login" link must start with http:// or https://' });
  try { parseFigmaUrl(b.figmaUrl); } catch (err) { return res.status(400).json({ error: err.message }); }

  const flow = ['crawl', 'walk', 'explore', 'steps', 'none'].includes(b.flow) ? b.flow : 'walk';
  const steps = (Array.isArray(b.steps) ? b.steps : [])
    .filter(s => ['open', 'click'].includes(s?.type) && String(s.value || '').trim())
    .slice(0, 30)
    .map(s => ({ type: s.type, value: String(s.value).trim().slice(0, 300) }));
  if (flow === 'steps' && !steps.length) return res.status(400).json({ error: 'Add at least one step (a page to open or something to click)' });

  const input = {
    testUrl: b.testUrl,
    afterLoginUrl: b.afterLoginUrl || '',
    email: b.email || '',
    password: b.password || '',
    figmaUrl: b.figmaUrl,
    checkLogin: b.checkLogin !== false,
    loginFlow: ['two-step', 'auto', 'one-step'].includes(b.loginFlow) ? b.loginFlow : 'two-step',
    checks: normalizeChecks(b.checks),
    device: ['auto', 'desktop', 'mobile'].includes(b.device) ? b.device : 'auto',
    flow,
    steps,
    fillForms: b.fillForms !== false,
    allowSubmit: b.allowSubmit === true,
    maxClicks: Math.min(Math.max(Number(b.maxClicks) || 80, 1), 500),
    testEmail: String(b.testEmail || '').trim().slice(0, 120),
    viewportWidth: Number(b.viewportWidth) || 0,
    maxSteps: Math.min(Math.max(Number(b.maxSteps) || 10, 1), 100),
    stopBeforeSubmit: b.stopBeforeSubmit !== false,
    headless: b.headless !== false,
    selectors: {
      email: b.selectors?.email || '',
      password: b.selectors?.password || '',
      loginButton: b.selectors?.loginButton || '',
      next: b.selectors?.next || '',
    },
  };

  const id = `${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}-${crypto.randomBytes(3).toString('hex')}`;
  const job = { events: [], listeners: new Set(), done: false };
  jobs.set(id, job);
  const emit = (type, data) => {
    const ev = { type, data };
    job.events.push(ev);
    for (const send of job.listeners) send(ev);
  };
  const log = (msg, level = 'info') => emit('log', { msg, level, t: Date.now() });
  log.stage = name => emit('stage', { name });
  log.shot = shot => emit('shot', { ...shot, image: `/reports/${id}/${shot.screenshot}`, figmaImage: shot.figmaImage && `/reports/${id}/${shot.figmaImage}` });
  // Browser frames go only to whoever is watching right now; they are not kept for replay.
  log.frame = data => { for (const send of job.listeners) send({ type: 'frame', data: { data } }); };

  runAudit(input, req.session.figma.auth, path.join(REPORTS_DIR, id), log)
    .then(report => emit('done', { id, report }))
    .catch(err => {
      console.error(`Audit ${id} failed:`, err);
      emit('fail', { message: err.message, screenshot: err.screenshot ? `/reports/${id}/${err.screenshot}` : null });
    })
    .finally(() => {
      job.done = true;
      setTimeout(() => jobs.delete(id), 30 * 60 * 1000);
    });

  res.json({ id });
});

app.get('/api/audit/:id/events', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).end();
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders();
  const send = ev => res.write(`event: ${ev.type}\ndata: ${JSON.stringify(ev.data)}\n\n`);
  job.events.forEach(send);
  if (job.done) return res.end();
  job.listeners.add(send);
  req.on('close', () => job.listeners.delete(send));
});

app.get('/api/reports', (req, res) => {
  const list = fs.readdirSync(REPORTS_DIR)
    .filter(id => fs.existsSync(path.join(REPORTS_DIR, id, 'report.json')))
    .sort().reverse().slice(0, 30)
    .map(id => {
      const r = JSON.parse(fs.readFileSync(path.join(REPORTS_DIR, id, 'report.json'), 'utf8'));
      return { id, createdAt: r.createdAt, testUrl: r.meta.testUrl, figmaFile: r.meta.figmaFile, summary: r.summary };
    });
  res.json(list);
});

app.get('/api/reports/:id', (req, res) => {
  const file = path.join(REPORTS_DIR, path.basename(req.params.id), 'report.json');
  if (!fs.existsSync(file)) return res.status(404).json({ error: 'Report not found' });
  res.type('json').send(fs.readFileSync(file, 'utf8'));
});

// Excel workbook for a report. Older reports were saved before Excel export existed, so build it on first request.
app.get('/api/reports/:id/xlsx', async (req, res) => {
  const id = path.basename(req.params.id);
  const dir = path.join(REPORTS_DIR, id);
  const json = path.join(dir, 'report.json');
  if (!fs.existsSync(json)) return res.status(404).json({ error: 'Report not found' });
  const file = path.join(dir, 'report.xlsx');
  try {
    if (!fs.existsSync(file)) await writeWorkbook(JSON.parse(fs.readFileSync(json, 'utf8')), file);
    res.download(file, `layoutpatrol-${id}.xlsx`);
  } catch (err) {
    res.status(500).json({ error: `Could not create the Excel file: ${err.message}` });
  }
});

app.listen(PORT, HOST, () => {
  console.log(`Design QA Agent running at http://${HOST}:${PORT}`);
  console.log(oauthEnabled() ? 'Figma OAuth: enabled' : 'Figma OAuth: off (users connect with a personal access token)');
});

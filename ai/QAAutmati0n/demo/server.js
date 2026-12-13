// A small sample app (two-step login, dashboard with popups, a few pages and a 3-step survey) for trying the agent.
// Login: demo@example.com / demo1234. /login is email → Continue → password; /login-classic has both on one page.
const express = require('express');

const PORT = Number(process.env.DEMO_PORT) || 4000;
const app = express();
app.use(express.urlencoded({ extended: false }));

const css = `
  body { margin: 0; font-family: "Inter", Arial, sans-serif; background: #f4f5f7; color: #1a1a2e; }
  .card { width: 420px; max-width: calc(100% - 64px); margin: 48px auto; background: #fff; border-radius: 16px; padding: 32px; display: flex; flex-direction: column; gap: 16px; }
  h1 { font-size: 24px; line-height: 32px; font-weight: 700; margin: 0; }
  p.sub { font-size: 14px; line-height: 20px; color: #6b6b80; margin: 0; }
  label.field { font-size: 14px; font-weight: 600; display: flex; flex-direction: column; gap: 6px; }
  input[type=email], input[type=password], input[type=text], textarea, select { font: inherit; font-size: 14px; padding: 10px 12px; border: 1px solid #d0d0da; border-radius: 8px; }
  .option { display: flex; align-items: center; gap: 10px; font-size: 15px; padding: 12px 14px; border: 1px solid #e0e0ea; border-radius: 10px; }
  .options { display: flex; flex-direction: column; gap: 10px; }
  button { font: inherit; font-size: 15px; font-weight: 600; background: #5b5bd6; color: #fff; border: 0; border-radius: 10px; height: 44px; }
  .progress { font-size: 12px; letter-spacing: 0.5px; color: #8a8aa0; text-transform: uppercase; }
  .error { color: #c62828; font-size: 13px; }
  nav { display: flex; gap: 20px; align-items: center; padding: 16px 32px; background: #fff; border-bottom: 1px solid #e0e0ea; font-size: 14px; }
  nav b { margin-right: auto; font-size: 16px; }
  nav a { color: #1a1a2e; text-decoration: none; }
  .row-actions { display: flex; gap: 8px; flex-wrap: wrap; }
  button.ghost { background: #fff; color: #1a1a2e; border: 1px solid #d0d0da; height: 36px; padding: 0 14px; font-size: 13px; }
  button.danger { color: #c62828; }
  .tips { padding: 12px 14px; border-radius: 10px; background: #f0f0ff; }
  .overlay { position: fixed; inset: 0; background: rgba(15, 15, 30, 0.45); display: flex; align-items: center; justify-content: center; z-index: 50; }
  .overlay[hidden] { display: none; }
  .modal { box-sizing: border-box; width: 480px; max-width: calc(100% - 32px); background: #fff; border-radius: 16px; padding: 28px; display: flex; flex-direction: column; gap: 14px; position: relative; }
  .modal .x { position: absolute; top: 12px; right: 12px; width: 32px; height: 32px; background: transparent; color: #6b6b80; font-size: 20px; }
  .modal h2 { font-size: 20px; line-height: 28px; margin: 0; }
  .promo { font-family: Georgia, serif; }
  .promo h2 { font-size: 26px; }
  a.button { display: flex; align-items: center; justify-content: center; text-decoration: none; font-size: 15px; font-weight: 600; background: #5b5bd6; color: #fff; border-radius: 10px; height: 44px; }
`;

const page = (title, body) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>${css}</style></head><body>${body}</body></html>`;
const loggedIn = req => /(^|;\s*)demo_auth=1/.test(req.headers.cookie || '');

app.get('/', (req, res) => res.redirect(loggedIn(req) ? '/home' : '/login'));

const nav = '<nav><b>Acme</b><a href="/home">Home</a><a href="/profile">Profile</a><a href="/help">Help</a><a href="/logout">Log out</a></nav>';
const guarded = (title, body) => (req, res) => (loggedIn(req) ? res.send(page(title, nav + body)) : res.redirect('/login'));

app.get('/home', guarded('Home', `
  <div class="card"><h1>Dashboard</h1><p class="sub">You have one survey waiting for you.</p>
  <a class="button" href="/survey/1">Start survey</a>
  <div class="row-actions">
    <button type="button" class="ghost" onclick="document.getElementById('tips').hidden=false">Show tips</button>
    <button type="button" class="ghost" onclick="fetch('/api/export').then(r=>r.ok||console.warn(r.status))">Export data</button>
    <button type="button" class="ghost" onclick="openPopup('invite')">Invite teammate</button>
    <button type="button" class="ghost" onclick="openPopup('promo')">Upgrade plan</button>
    <button type="button" class="ghost" onclick="openPopup('terms')">Terms</button>
    <button type="button" class="ghost">Coming soon</button>
    <button type="button" class="ghost danger" onclick="alert('deleted!')">Delete account</button>
  </div>
  <a href="/whats-new" class="sub">What's new</a>
  <div id="tips" role="note" class="tips" hidden><b>Tip</b><p class="sub">Answer honestly, it takes two minutes.</p></div></div>
  <!-- Proper popup: role="dialog", closes with Esc and with ×. -->
  <div class="overlay" id="invite" hidden>
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="inviteTitle">
      <button type="button" class="x" aria-label="Close" onclick="closePopup('invite')">×</button>
      <h2 id="inviteTitle">Invite a teammate</h2>
      <p class="sub">They will get an email with a link to join your workspace.</p>
      <label class="field">Email<input type="email" placeholder="teammate@company.com"></label>
      <button type="button">Send invite</button>
    </div>
  </div>
  <!-- Bug on purpose: wrong font (Georgia) and too wide; no ARIA, and Esc does not close it. -->
  <div class="overlay" id="promo" hidden data-no-esc>
    <div class="modal promo" style="width: 560px">
      <h2>Go Pro today</h2>
      <p class="sub">Unlimited surveys, exports and teammates.</p>
      <button type="button" onclick="closePopup('promo')">Not now</button>
    </div>
  </div>
  <!-- Bug on purpose: no way to close it at all. -->
  <div class="overlay" id="terms" hidden data-no-esc>
    <div class="modal" role="dialog" aria-modal="true"><h2>Updated terms</h2><p class="sub">We changed how we store survey answers.</p></div>
  </div>
  <script>
    function openPopup(id) { document.getElementById(id).hidden = false; }
    function closePopup(id) { document.getElementById(id).hidden = true; }
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      for (const o of document.querySelectorAll('.overlay:not([hidden]):not([data-no-esc])')) o.hidden = true;
    });
  </script>`));
app.get('/api/export', (req, res) => res.status(500).json({ error: 'export service down' }));
app.get('/profile', guarded('Profile', `
  <div class="card"><h1>Your profile</h1><label class="field">Full name<input type="text" placeholder="Jane Doe"></label>
  <label class="field">Company<input type="text" placeholder="Acme Inc."></label><button type="button">Save changes</button></div>`));
app.get('/help', guarded('Help', `
  <div class="card"><h1>Help center</h1><p class="sub">Answers to common questions about surveys.</p>
  <div role="tablist" class="row-actions">
    <button role="tab" aria-selected="true" class="ghost" onclick="for (const p of document.querySelectorAll('[role=tabpanel]')) p.hidden = p.id !== 'faq'">FAQ</button>
    <button role="tab" class="ghost" onclick="for (const p of document.querySelectorAll('[role=tabpanel]')) p.hidden = p.id !== 'contact'">Contact</button>
  </div>
  <div role="tabpanel" id="faq"><p class="sub">How long does a survey take? About two minutes.</p></div>
  <div role="tabpanel" id="contact" hidden><p class="sub">Write to help@acme.test and we reply within a day.</p></div>
  <a class="button" href="/home">Back to dashboard</a></div>`));
app.get('/logout', (req, res) => {
  res.setHeader('Set-Cookie', 'demo_auth=; Path=/; Max-Age=0');
  res.redirect('/login');
});

// Two-step login on one URL, like many React apps: the email screen asks the server, then the password screen appears.
app.get('/login', (req, res) => res.send(page('Login', `
  <form class="card" method="post" action="/login" id="login">
    <h1>Welcome back</h1>
    <p class="sub" id="sub">Sign in to continue to your survey</p>
    ${req.query.error ? '<p class="error" role="alert">Wrong email or password</p>' : ''}
    <p class="error" role="alert" id="err" hidden></p>
    <div id="stepEmail" style="display:flex;flex-direction:column;gap:16px">
      <label class="field">Email Address<input type="text" name="email" placeholder="name@company.com"></label>
      <button type="button" id="continue">Continue</button>
      <button type="button" class="ghost">Continue with Google</button>
    </div>
    <div id="stepPassword" style="display:none;flex-direction:column;gap:16px">
      <label class="field">Password<input type="password" name="password"></label>
      <button type="submit">Sign in</button>
    </div>
  </form>
  <script>
    const email = document.querySelector('[name=email]');
    document.getElementById('continue').onclick = async () => {
      if (email.value === 'otp@example.com') { // accounts without a password get a one-time code instead
        document.getElementById('login').innerHTML = '<h1>Verify Your Identity</h1><p class="sub">Enter the one time code we sent to your email</p><div style="display:flex;gap:8px">' + '<input type="text" maxlength="1" style="width:40px">'.repeat(6) + '</div><button type="button">Verify</button>';
        return;
      }
      const ok = await fetch('/api/check-email?email=' + encodeURIComponent(email.value)).then(r => r.ok);
      if (!ok) { const e = document.getElementById('err'); e.textContent = 'We could not find an account with that email'; e.hidden = false; return; }
      document.getElementById('err').hidden = true;
      document.getElementById('stepEmail').style.display = 'none';
      document.getElementById('stepPassword').style.display = 'flex';
      document.getElementById('sub').textContent = 'Enter the password for ' + email.value;
    };
  </script>`)));
app.get('/api/check-email', (req, res) => setTimeout(() => res.sendStatus(req.query.email === 'demo@example.com' ? 200 : 404), 700));

app.get('/login-classic', (req, res) => res.send(page('Login', `
  <form class="card" method="post" action="/login">
    <h1>Welcome back</h1>
    <p class="sub">Sign in to continue to your survey</p>
    <label class="field">Email<input type="email" name="email" placeholder="you@company.com"></label>
    <label class="field">Password<input type="password" name="password"></label>
    <button type="submit">Sign in</button>
  </form>`)));

app.post('/login', (req, res) => {
  if (req.body.email === 'demo@example.com' && req.body.password === 'demo1234') {
    res.setHeader('Set-Cookie', 'demo_auth=1; Path=/; HttpOnly');
    return res.redirect('/home');
  }
  res.redirect('/login?error=1');
});

const steps = {
  1: `<p class="progress">Question 1 of 3</p>
      <h1>How did you hear about us?</h1>
      <div class="options">
        ${['Search engine', 'Social media', 'A friend', 'Other'].map(o => `<label class="option"><input type="radio" name="source" value="${o}" required>${o}</label>`).join('')}
      </div>`,
  2: `<p class="progress">Question 2 of 3</p>
      <h1>Which features do you use?</h1>
      <p class="sub">Select all that apply</p>
      <div class="options">
        ${['Reports', 'Dashboards', 'Exports'].map(o => `<label class="option"><input type="checkbox" name="features" value="${o}">${o}</label>`).join('')}
      </div>
      <label class="field">Anything else?<input type="text" name="other" placeholder="Type your answer"></label>`,
  3: `<p class="progress">Question 3 of 3</p>
      <h1>How satisfied are you?</h1>
      <label class="field">Rating<select name="rating" required><option value="">Choose a rating</option>${[5, 4, 3, 2, 1].map(n => `<option>${n}</option>`).join('')}</select></label>
      <label class="field">Comments<textarea name="comments" rows="3" placeholder="Tell us more"></textarea></label>`,
};

app.get('/survey/:n', (req, res) => {
  if (!loggedIn(req)) return res.redirect('/login');
  const n = Number(req.params.n);
  if (!steps[n]) return res.redirect('/survey/1');
  res.send(page(`Survey ${n}`, `
    <form class="card" method="post" action="/survey/${n}">
      ${steps[n]}
      <button type="submit">${n < 3 ? 'Next' : 'Submit'}</button>
    </form>`));
});

app.post('/survey/:n', (req, res) => {
  const n = Number(req.params.n);
  res.redirect(n < 3 ? `/survey/${n + 1}` : '/thanks');
});

app.get('/thanks', (req, res) => res.send(page('Thanks', `
  <div class="card"><h1>Thank you!</h1><p class="sub">Your answers have been saved.</p></div>`)));

app.listen(PORT, () => console.log(`Demo survey on http://localhost:${PORT} (login demo@example.com / demo1234)`));

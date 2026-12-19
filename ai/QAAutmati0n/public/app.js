const $ = id => document.getElementById(id);
const form = $('setup');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const api = async (url, body) => {
  const res = await fetch(url, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
};

// Shared gradient for every score ring.
document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9c7bff"/><stop offset="1" stop-color="#4b22ef"/></linearGradient>
</defs></svg>`);

function countUp(el, to, duration = 900) {
  if (reducedMotion || !to) { el.textContent = to; return; }
  const start = performance.now();
  const frame = now => {
    const p = Math.min(1, (now - start) / duration);
    el.textContent = Math.round(to * (1 - (1 - p) ** 3));
    if (p < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

const VIEWS = ['dashboard', 'reports', 'setup', 'run', 'report'];
const TITLES = { dashboard: 'Dashboard', reports: 'Reports', setup: 'New audit', run: 'Running audit', report: 'Report' };
function showView(name) {
  $('landing').hidden = true;
  $('shell').hidden = false;
  for (const v of VIEWS) $(`view-${v}`).hidden = v !== name;
  $('newAudit').hidden = ['setup', 'dashboard', 'reports'].includes(name);
  const navKey = name === 'report' ? 'reports' : name;
  document.querySelectorAll('.side [data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === navKey));
  $('pageTitle').textContent = name === 'report' && state.report ? `Report · ${state.report.meta?.figmaFile || ''}` : TITLES[name];
  document.title = `${TITLES[name]} · LayoutPatrol`;
  setDrawer(false);
  window.scrollTo({ top: 0 });
}
// Keep the address bar in step with the view, so refresh and Back work.
const setHash = h => { if (location.hash !== `#${h}`) history.pushState(null, '', `#${h}`); };

function setDrawer(open) {
  $('shell').classList.toggle('open', open);
  $('hamb').setAttribute('aria-expanded', open);
}
$('hamb').addEventListener('click', () => setDrawer(true));
$('shade').addEventListener('click', () => setDrawer(false));
document.addEventListener('keydown', e => { if (e.key === 'Escape') setDrawer(false); });

function showError(msg) {
  $('formError').textContent = msg;
  $('formError').hidden = !msg;
}

$('newAudit').addEventListener('click', () => { location.hash = 'new'; });
$('backToSetup').addEventListener('click', () => { location.hash = 'new'; });

// ---------- Figma connection ----------
let figmaConnected = false;

function renderFigma(status) {
  figmaConnected = status.connected;
  $('figmaConnected').hidden = !status.connected;
  $('figmaConnect').hidden = status.connected;
  $('oauthBtn').hidden = $('oauthOr').hidden = !status.oauthEnabled;
  if (status.connected) {
    $('figmaHandle').textContent = status.user.handle;
    $('figmaEmail').textContent = status.user.email;
    $('figmaAvatar').src = status.user.img || '';
    $('figmaAvatar').hidden = !status.user.img;
  }
  $('sideFigma').classList.toggle('on', status.connected);
  updateChecklist();
  $('sideFigma').querySelector('span').textContent = status.connected ? status.user.handle : 'Not connected';
  if (wiz.step === 1 && !$('view-setup').hidden) loadFrames(); else renderFrames();
  if (!$('view-dashboard').hidden) renderDashboard();
}

async function loadFigmaStatus() {
  renderFigma(await api('/api/figma/status'));
  const flag = new URLSearchParams(location.search).get('figma');
  if (flag === 'error') showError('Figma connection was cancelled or failed. Try again.');
  if (flag) { history.replaceState(null, '', '/#new'); route(); }
}

$('figmaTokenBtn').addEventListener('click', async () => {
  showError('');
  $('figmaTokenBtn').disabled = true;
  try {
    const { user } = await api('/api/figma/token', { token: $('figmaToken').value });
    $('figmaToken').value = '';
    renderFigma({ connected: true, user, oauthEnabled: !$('oauthBtn').hidden });
  } catch (err) {
    showError(err.message);
  } finally {
    $('figmaTokenBtn').disabled = false;
  }
});

$('figmaDisconnect').addEventListener('click', async () => {
  await api('/api/figma/disconnect', {});
  loadFigmaStatus();
});

$('clearSelectors').addEventListener('click', () => {
  SELECTOR_KEYS.forEach(k => { form.elements[k].value = ''; });
  showError('');
});

$('pwToggle').addEventListener('click', () => {
  const pw = form.elements.password;
  pw.type = pw.type === 'password' ? 'text' : 'password';
  $('pwToggle').textContent = pw.type === 'password' ? 'Show' : 'Hide';
});

// Remember non-secret fields between visits.
const SELECTOR_KEYS = ['sel_email', 'sel_password', 'sel_loginButton', 'sel_next'];
const REMEMBER = ['flow', 'loginFlow', 'device', 'testEmail', 'maxClicks', 'testUrl', 'email', 'afterLoginUrl', 'figmaUrl', 'viewportWidth', 'maxSteps', 'sel_email', 'sel_password', 'sel_loginButton', 'sel_next'];
let savedSteps = [];
try {
  const saved = JSON.parse(localStorage.getItem('qa-form') || '{}');
  // Skip a saved selector that is really an email (browser autofill used to put one there).
  const notSelector = (k, v) => k.startsWith('sel_') && /@/.test(v) && !/[[\]]/.test(v);
  for (const k of REMEMBER) if (saved[k] && !notSelector(k, saved[k])) form.elements[k].value = saved[k];
  if (saved.checkLogin === false) form.elements.checkLogin.checked = false;
  if (saved.fillForms === false) form.elements.fillForms.checked = false;
  if (saved.allowSubmit === true) form.elements.allowSubmit.checked = true;
  if (Array.isArray(saved.checks) && saved.checks.length) {
    for (const box of form.querySelectorAll('input[name="checks"]')) box.checked = saved.checks.includes(box.value);
  }
  savedSteps = Array.isArray(saved.steps) ? saved.steps : [];
} catch { /* storage unavailable */ }

// ---------- "My steps" builder ----------
function addStepRow(step = { type: 'open', value: '' }) {
  const li = document.createElement('li');
  li.innerHTML = `
    <select aria-label="Step type"><option value="open">Open page</option><option value="click">Click</option></select>
    <input type="text" aria-label="Step value">
    <button type="button" class="remove" aria-label="Remove step">×</button>`;
  const select = li.querySelector('select');
  const input = li.querySelector('input');
  select.value = step.type;
  input.value = step.value;
  const placeholder = () => { input.placeholder = select.value === 'open' ? '/dashboard or a full link' : 'Button or link text, e.g. Projects'; };
  select.addEventListener('change', placeholder);
  placeholder();
  $('stepList').append(li);
  return input;
}
const readSteps = () => [...$('stepList').children]
  .map(li => ({ type: li.querySelector('select').value, value: li.querySelector('input').value.trim() }))
  .filter(s => s.value);
$('addStep').addEventListener('click', () => addStepRow().focus());
$('stepList').addEventListener('click', e => { if (e.target.closest('.remove')) e.target.closest('li').remove(); });
savedSteps.forEach(addStepRow);

function applyFlow() {
  const steps = form.elements.flow.value === 'steps';
  $('crawlBox').hidden = form.elements.flow.value !== 'crawl';
  $('stepsBox').hidden = !steps;
  if (steps && !$('stepList').children.length) addStepRow();
}
form.addEventListener('change', e => { if (e.target.name === 'flow') applyFlow(); });
applyFlow();

// ---------- New audit wizard ----------
// Five steps in one form: every field keeps its name, so the submit code below reads them as before.
const STEP_NAMES = ['', 'Design', 'Website', 'Login', 'Test plan', 'Review'];
const FLOW_NAMES = { crawl: 'Click everything', walk: 'Walk forward', explore: 'Explore links', steps: 'My steps', none: 'Just this page' };
const CHECK_NAMES = { fontSize: 'Font size', fontFamily: 'Font family', modal: 'Popups', fontStyle: 'Weight & line height', color: 'Colors', layout: 'Spacing & layout', content: 'Text content', behaviour: 'Links & errors' };
const wiz = { step: 1, visited: new Set([1]), frames: null, framesKey: '', framesBusy: false, framesError: '', selected: '', site: null, siteKey: '', siteBusy: '', siteError: '', mode: 'side' };
const isWebLink = s => /^https?:\/\/[^\s/]+\.?[^\s]*$/i.test(s);
const loginFrame = () => wiz.frames?.frames.find(fr => /log\s*-?\s*in|sign\s*-?\s*in|auth/i.test(fr.name));
const selectedFrame = () => wiz.frames?.frames.find(fr => fr.id === wiz.selected) || null;
const WIZ_ICON = {
  frames: '<svg viewBox="0 0 24 24"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/></svg>',
  page: '<svg viewBox="0 0 24 24"><path d="M3 5h18v14H3zM3 9h18"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  warn: '<svg viewBox="0 0 24 24"><path d="M12 3l10 18H2zM12 10v4M12 17.5v.5"/></svg>',
};
const spinner = text => `<div class="pv-empty loading"><i class="spin"></i><span>${esc(text)}</span></div>`;
const emptyPane = (icon, text) => `<div class="pv-empty">${WIZ_ICON[icon]}<span>${text}</span></div>`;

function wizGo(n) {
  n = Math.max(1, Math.min(5, n));
  wiz.step = n;
  wiz.visited.add(n);
  document.querySelectorAll('.wiz-panel').forEach(p => { p.hidden = Number(p.dataset.panel) !== n; });
  document.querySelectorAll('#wizSteps li').forEach(li => {
    const k = Number(li.dataset.step);
    li.classList.toggle('on', k === n);
    li.querySelector('button').setAttribute('aria-current', k === n ? 'step' : 'false');
  });
  $('wizBack').style.visibility = n === 1 ? 'hidden' : '';
  $('wizNext').hidden = n === 5;
  $('runBtn').hidden = n !== 5;
  $('wizNext').innerHTML = `Next: ${STEP_NAMES[n + 1] || ''}<svg class="ico" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>`;
  $('wizWhere').textContent = `Step ${n} of 5 · ${STEP_NAMES[n]}`;
  showError('');
  const shown = !$('view-setup').hidden;
  if (n === 1) shown ? loadFrames() : renderFrames();
  if (n === 2 || n === 3) { if (shown) loadSite(); renderSite(); }
  updateChecklist();
  if (shown) window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
}
$('wizSteps').addEventListener('click', e => { const li = e.target.closest('li[data-step]'); if (li) wizGo(Number(li.dataset.step)); });
$('wizBack').addEventListener('click', () => wizGo(wiz.step - 1));
$('wizNext').addEventListener('click', () => wizGo(wiz.step + 1));

// Enter moves the wizard on instead of starting the audit from step 1.
form.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.isComposing || e.target.tagName !== 'INPUT' || ['checkbox', 'radio'].includes(e.target.type)) return;
  e.preventDefault();
  const id = e.target.id;
  if (id === 'figmaToken') return $('figmaTokenBtn').click();
  if (id === 'figmaUrl') return loadFrames(true);
  if (id === 'testUrl') return loadSite({ force: true });
  if (id === 'email' || id === 'password') return $('tryLogin').click();
  if (wiz.step < 5) wizGo(wiz.step + 1); else form.requestSubmit();
});

// ----- Step 1: Figma screens -----
async function loadFrames(force = false) {
  const url = form.elements.figmaUrl.value.trim();
  if (!url || !figmaConnected) { wiz.frames = null; wiz.framesError = ''; return renderFrames(); }
  if (!force && (wiz.framesKey === url || wiz.framesBusy)) return renderFrames();
  wiz.framesKey = url;
  wiz.framesBusy = true;
  wiz.framesError = '';
  renderFrames();
  try {
    const data = await api('/api/figma/preview', { figmaUrl: url });
    if (wiz.framesKey !== url) return;
    wiz.frames = data;
    if (!data.frames.some(fr => fr.id === wiz.selected)) wiz.selected = data.frames.find(fr => fr !== loginFrame())?.id || data.frames[0]?.id || '';
  } catch (err) {
    wiz.frames = null;
    wiz.framesError = err.message;
  } finally {
    wiz.framesBusy = false;
    renderFrames();
    renderSite();
    updateChecklist();
  }
}
$('loadFrames').addEventListener('click', () => {
  if (!figmaConnected) return showError('Connect Figma first, with the button or an access token.');
  if (!form.elements.figmaUrl.value.trim()) return showError('Paste the Figma design link first.');
  showError('');
  loadFrames(true);
});

function renderFrames() {
  const state = $('framesState');
  const grid = $('frameGrid');
  const frames = wiz.frames?.frames || [];
  const setState = (icon, title, text) => {
    state.hidden = false;
    grid.hidden = true;
    state.className = `empty-state${icon === 'warn' ? ' bad' : ''}`;
    state.innerHTML = `${WIZ_ICON[icon]}<b>${esc(title)}</b><span>${text}</span>`;
  };
  $('frameFilter').hidden = frames.length < 7;
  if (wiz.framesBusy) {
    $('framesTitle').textContent = 'Loading your screens…';
    $('framesSub').textContent = 'Reading the Figma file';
    state.hidden = true;
    grid.hidden = false;
    grid.innerHTML = '<div class="frame-card skel"><i></i><b></b></div>'.repeat(6);
    return;
  }
  if (wiz.framesError) return setState('warn', 'Could not load the screens', esc(wiz.framesError));
  if (!figmaConnected) { $('framesTitle').textContent = 'Your screens'; $('framesSub').textContent = 'Figma is not connected'; return setState('frames', 'Connect Figma to see your screens', $('oauthBtn').hidden ? 'Paste your access token above and press <em>Connect</em>.' : 'Use <em>Connect with Figma</em> above, or paste an access token.'); }
  if (!wiz.frames) { $('framesTitle').textContent = 'Your screens'; $('framesSub').textContent = 'Nothing loaded yet'; return setState('frames', 'Your Figma screens show up here', 'Paste the design link, then press <em>Load screens</em>.'); }
  $('framesTitle').textContent = wiz.frames.name || 'Figma file';
  $('framesSub').textContent = `${frames.length} screen${frames.length === 1 ? '' : 's'}${wiz.frames.total > frames.length ? ` (first ${frames.length} of ${wiz.frames.total})` : ''}${wiz.frames.note ? ` · ${wiz.frames.note}` : ''}`;
  if (!frames.length) return setState('warn', 'No screens under this link', 'Link a frame, or the section or page that holds your frames.');
  state.hidden = true;
  grid.hidden = false;
  const q = $('frameFilter').value.trim().toLowerCase();
  const login = loginFrame();
  grid.innerHTML = frames.filter(fr => !q || fr.name.toLowerCase().includes(q)).map(fr => `
    <button type="button" class="frame-card${fr.id === wiz.selected ? ' on' : ''}" data-frame="${esc(fr.id)}" aria-pressed="${fr.id === wiz.selected}">
      <i class="thumb">${fr.image ? `<img src="${esc(fr.image)}" alt="" loading="lazy">` : WIZ_ICON.frames}</i>
      <b title="${esc(fr.name)}">${esc(fr.name)}</b>
      <small>${fr.width} × ${fr.height}<em>${fr.width && fr.width < 600 ? 'Mobile' : 'Desktop'}</em>${fr === login ? '<em class="lg">Login</em>' : ''}</small>
    </button>`).join('') || '<p class="muted">No screen matches this filter.</p>';
}
$('frameFilter').addEventListener('input', renderFrames);
$('frameGrid').addEventListener('click', e => {
  const card = e.target.closest('[data-frame]');
  if (!card) return;
  wiz.selected = card.dataset.frame;
  renderFrames();
  renderSite();
});
$('frameGrid').addEventListener('dblclick', e => { if (e.target.closest('[data-frame]')) wizGo(2); });
form.elements.figmaUrl.addEventListener('change', () => loadFrames());

// ----- Steps 2 and 3: the live page -----
// "Auto" view follows the chosen Figma screen, as the audit does.
function viewFor() {
  const f = form.elements;
  const frame = selectedFrame() || wiz.frames?.frames[0];
  const width = Number(f.viewportWidth.value) || frame?.width || 0;
  const device = f.device.value === 'auto' ? (frame && frame.width < 600 ? 'mobile' : 'desktop') : f.device.value;
  return { device, width };
}

async function loadSite({ force = false, signIn = false } = {}) {
  const f = form.elements;
  const url = f.testUrl.value.trim();
  if (!isWebLink(url)) { wiz.site = null; wiz.siteError = url ? 'The testing link must start with http:// or https://' : ''; return renderSite(); }
  const view = viewFor();
  const key = `${url}|${view.device}|${view.width}`;
  if (wiz.siteBusy || (!force && !signIn && wiz.siteKey === key && (wiz.site || wiz.siteError))) return renderSite();
  wiz.siteKey = key;
  wiz.siteBusy = signIn ? 'login' : 'page';
  wiz.siteError = '';
  renderSite();
  try {
    const body = { url, ...view };
    if (signIn) body.signIn = { email: f.email.value.trim(), password: f.password.value, loginFlow: f.loginFlow.value, selectors: Object.fromEntries(SELECTOR_KEYS.map(k => [k.slice(4), f[k].value.trim()])) };
    wiz.site = await api('/api/site/preview', body);
  } catch (err) {
    wiz.site = null;
    wiz.siteError = err.message;
  } finally {
    wiz.siteBusy = '';
    renderSite();
    updateChecklist();
  }
}
$('loadSite').addEventListener('click', () => loadSite({ force: true }));
$('tryLogin').addEventListener('click', () => {
  const f = form.elements;
  if (!isWebLink(f.testUrl.value.trim())) { showError('Add the testing link in step 2 first.'); return; }
  if (!f.email.value.trim() || !f.password.value) { showError('Add the login email and password to try the login.'); return; }
  showError('');
  loadSite({ signIn: true });
});
form.elements.testUrl.addEventListener('change', () => { if (wiz.step === 2) loadSite(); });
form.elements.device.addEventListener('change', () => { if (wiz.step === 2) loadSite(); });

function frameImg(fr) {
  return fr?.image ? `<img src="${esc(fr.image)}" alt="Figma screen ${esc(fr.name)}">` : emptyPane('frames', fr ? 'This screen has no preview image' : figmaConnected ? 'Load screens in step 1' : 'Connect Figma in step 1');
}

function renderSite() {
  const s = wiz.site;
  const busy = wiz.siteBusy;
  const fr = selectedFrame();
  const frames = wiz.frames?.frames || [];

  // Step 2: pick a frame and compare.
  $('cmpFrame').innerHTML = frames.length
    ? frames.map(x => `<option value="${esc(x.id)}"${x.id === wiz.selected ? ' selected' : ''}>${esc(x.name)} · ${x.width}×${x.height}</option>`).join('')
    : `<option value="">${figmaConnected ? 'Load screens in step 1' : 'Connect Figma in step 1'}</option>`;
  $('cmpFrame').disabled = !frames.length;
  $('cmpFigmaName').textContent = fr ? fr.name : 'No screen';
  $('cmpFigma').innerHTML = frameImg(fr);
  const live = busy ? spinner(busy === 'login' ? 'Signing in…' : 'Opening the page in Chromium…')
    : s ? `<img src="${s.image}" alt="Live page">`
      : wiz.siteError ? emptyPane('warn', esc(wiz.siteError))
        : emptyPane('page', 'Add the testing link and press <em>Open page</em>');
  $('cmpLive').innerHTML = live;
  $('cmpLiveName').textContent = s ? `${s.title || host(s.finalUrl)} · ${s.width}px` : busy ? 'Opening…' : 'Not opened';
  const stacked = wiz.mode !== 'side';
  $('cmpPanes').hidden = stacked;
  $('cmpStack').hidden = !stacked;
  $('cmpRangeBox').hidden = wiz.mode !== 'overlay';
  if (stacked) {
    $('cmpStack').className = `cmp-stack ${wiz.mode}`;
    $('cmpStack').innerHTML = fr?.image && s && !busy
      ? `<img src="${esc(fr.image)}" alt=""><img class="top" src="${s.image}" alt="" style="opacity:${wiz.mode === 'diff' ? 1 : $('cmpRange').value / 100}">`
      : emptyPane('frames', 'Pick a Figma screen and open the page to overlay them');
  }

  // Step 3: the login screen.
  const lf = loginFrame();
  $('loginFigmaFig').hidden = !lf;
  if (lf) { $('loginFigmaName').textContent = `${lf.name} (matched by name)`; $('loginFigma').innerHTML = frameImg(lf); }
  $('loginLive').innerHTML = busy ? spinner(busy === 'login' ? 'Opening the login page…' : 'Opening the page…')
    : s ? `<img src="${s.image}" alt="Login screen">`
      : wiz.siteError ? emptyPane('warn', esc(wiz.siteError)) : emptyPane('lock', 'Add the testing link in step 2 to see the login screen');
  $('loginLiveName').textContent = s ? (s.title || host(s.finalUrl)) : 'Not opened';
  const a = s?.after;
  $('afterFig').hidden = !a || busy;
  if (a && !busy) {
    $('afterFig').querySelector('.ptag').className = `ptag ${a.ok ? 'ok' : 'bad'}`;
    $('afterFig').querySelector('.ptag').textContent = a.ok ? 'After login' : 'Login failed';
    $('afterName').textContent = a.title || (a.url ? host(a.url) : '');
    $('afterLive').innerHTML = a.image ? `<img src="${a.image}" alt="Screen after login">` : emptyPane('warn', esc(a.error || 'No screenshot'));
  }
  $('loginLog').hidden = !a?.steps?.length || Boolean(busy);
  $('loginLog').innerHTML = (a?.steps || []).map(st => `<li class="${esc(st.level)}">${esc(st.msg)}</li>`).join('')
    + (a && !a.ok ? `<li class="error">${esc(a.error)}</li>` : '');
  let badge;
  if (busy) badge = `<span class="badge"><i class="spin sm"></i>${busy === 'login' ? 'Trying to sign in…' : 'Opening the page…'}</span>`;
  else if (a?.ok) badge = '<span class="badge ok">✓ Login works</span><span class="muted">The agent can sign in with this account.</span>';
  else if (a) badge = '<span class="badge bad">Login failed</span><span class="muted">Check the email, password or login steps.</span>';
  else if (!s) badge = `<span class="badge">${wiz.siteError ? 'Could not open the page' : 'Not opened yet'}</span>`;
  else if (s.login.password) badge = '<span class="badge ok">Login form found</span><span class="muted">Email and password fields are on this page.</span>';
  else if (s.login.email) badge = '<span class="badge ok">Login form found</span><span class="muted">Email field here, the password comes on the next screen.</span>';
  else badge = '<span class="badge warn">No login form on this page</span><span class="muted">If your app has a login, put the login page link in step 2.</span>';
  $('loginStatus').innerHTML = `${badge}${s && !busy ? '<button type="button" class="link" data-reload>Reload</button>' : ''}`;
  $('loadSite').disabled = $('tryLogin').disabled = Boolean(busy);
}
// Screenshots are small next to each other: click one to see it full size.
document.querySelector('.wiz').addEventListener('click', e => {
  const img = e.target.closest('.pv-img img');
  if (!img) return;
  const box = document.createElement('div');
  box.className = 'zoom';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', img.alt || 'Screenshot');
  box.innerHTML = `<button type="button" aria-label="Close">×</button><img src="${img.src}" alt="${esc(img.alt)}">`;
  const close = () => { box.remove(); removeEventListener('keydown', onKey); };
  const onKey = ev => { if (ev.key === 'Escape') close(); };
  box.addEventListener('click', close);
  addEventListener('keydown', onKey);
  document.body.append(box);
  box.querySelector('button').focus();
});
$('loginStatus').addEventListener('click', e => { if (e.target.closest('[data-reload]')) loadSite({ force: true }); });
$('cmpFrame').addEventListener('change', e => { wiz.selected = e.target.value; renderFrames(); renderSite(); });
$('cmpMode').addEventListener('click', e => {
  const b = e.target.closest('[data-mode]');
  if (!b) return;
  wiz.mode = b.dataset.mode;
  $('cmpMode').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
  renderSite();
});
$('cmpRange').addEventListener('input', () => { const top = $('cmpStack').querySelector('.top'); if (top) top.style.opacity = $('cmpRange').value / 100; });

// ----- Step 5: review -----
function renderReview() {
  const f = form.elements;
  const frames = wiz.frames?.frames || [];
  const checks = [...form.querySelectorAll('input[name="checks"]:checked')].map(b => CHECK_NAMES[b.value]);
  const view = viewFor();
  const signs = f.email.value.trim() && f.password.value;
  const a = wiz.site?.after;
  const card = (n, icon, title, ok, body) => `
    <article class="rv${ok ? '' : ' todo'}">
      <header><i>${ok ? '✓' : n}</i><b>${title}</b><button type="button" class="link" data-edit="${n}">Edit</button></header>
      ${body}
    </article>`;
  const thumbs = frames.slice(0, 4).map(fr => `<span>${fr.image ? `<img src="${esc(fr.image)}" alt="">` : ''}</span>`).join('');
  $('reviewGrid').innerHTML = [
    card(1, 'frames', 'Design', figmaConnected && f.figmaUrl.value.trim(),
      !figmaConnected ? '<p class="warn-text">Figma is not connected.</p>'
        : !f.figmaUrl.value.trim() ? '<p class="warn-text">Add the Figma design link.</p>'
          : `<p><b>${esc(wiz.frames?.name || 'Figma design')}</b><br><span class="muted">${frames.length ? `${frames.length} screens loaded` : 'Screens not loaded yet (the audit loads them anyway)'}</span></p>${thumbs ? `<div class="rv-thumbs">${thumbs}</div>` : ''}`),
    card(2, 'page', 'Website', isWebLink(f.testUrl.value.trim()),
      isWebLink(f.testUrl.value.trim())
        ? `<p><b>${esc(host(f.testUrl.value.trim()))}</b><br><span class="muted">${view.device === 'mobile' ? 'Mobile' : 'Desktop'} view${view.width ? `, ${view.width}px wide` : ''}</span></p>${wiz.site ? `<div class="rv-shot"><img src="${wiz.site.image}" alt=""></div>` : ''}`
        : '<p class="warn-text">Add the testing link.</p>'),
    card(3, 'lock', 'Login', true,
      signs ? `<p><b>${esc(f.email.value.trim())}</b><br><span class="muted">${f.loginFlow.selectedOptions[0].text}</span></p><p class="${a?.ok ? 'ok-text' : a ? 'warn-text' : 'muted'}">${a?.ok ? '✓ Login tested and works' : a ? 'The last login try failed' : 'Login not tried yet'}</p>`
        : '<p><b>No login</b><br><span class="muted">The agent checks the start page as it is.</span></p>'),
    card(4, 'frames', 'Test plan', checks.length && (f.flow.value !== 'steps' || readSteps().length),
      `<p><b>${FLOW_NAMES[f.flow.value]}</b>${f.flow.value === 'steps' ? `<br><span class="muted">${readSteps().length} step(s)</span>` : ''}</p>
       <div class="rv-chips">${checks.map(c => `<span>${esc(c)}</span>`).join('') || '<p class="warn-text">Pick at least one check.</p>'}</div>`),
  ].join('');
}
$('reviewGrid').addEventListener('click', e => { const b = e.target.closest('[data-edit]'); if (b) wizGo(Number(b.dataset.edit)); });

// ----- Progress -----
function updateChecklist() {
  const f = form.elements;
  const creds = Boolean(f.email.value.trim() && f.password.value);
  const noLogin = !f.email.value.trim() && !f.password.value;
  const ok = {
    1: figmaConnected && Boolean(f.figmaUrl.value.trim()),
    2: isWebLink(f.testUrl.value.trim()),
    3: creds || (noLogin && wiz.visited.has(3)),
    4: (f.flow.value !== 'steps' || readSteps().length > 0) && form.querySelectorAll('input[name="checks"]:checked').length > 0,
  };
  const sub = {
    1: wiz.frames ? `${wiz.frames.frames.length} screens loaded` : ok[1] ? 'Link added' : 'Figma screens',
    2: ok[2] ? host(f.testUrl.value.trim()) : 'Live page vs design',
    3: wiz.site?.after?.ok ? 'Login works' : creds ? 'Account added' : ok[3] ? 'No login' : 'Login screen',
    4: FLOW_NAMES[f.flow.value],
    5: 'Start the audit',
  };
  const n = Object.values(ok).filter(Boolean).length;
  document.querySelectorAll('#wizSteps li').forEach(li => {
    const k = Number(li.dataset.step);
    li.classList.toggle('done', Boolean(ok[k]));
    li.classList.toggle('todo', k < 5 && !ok[k] && wiz.visited.has(k) && k !== wiz.step);
    li.querySelector('[data-sub]').textContent = sub[k];
  });
  $('readyCount').textContent = `${n} of 4`;
  $('readyText').textContent = n === 4 ? 'Ready to start' : 'steps ready';
  $('readyBar').style.width = `${n * 25}%`;
  document.querySelector('.wiz-head').classList.toggle('all-ready', n === 4);
  if (wiz.step === 5) renderReview();
}
form.addEventListener('input', updateChecklist);
form.addEventListener('change', updateChecklist);
$('stepList').addEventListener('click', () => setTimeout(updateChecklist));

// ---------- Run ----------
const STAGES = ['figma', 'login', 'screens', 'compare', 'report'];
const PLACEHOLDER = {
  figma: 'Reading your Figma design…',
  login: 'Signing in to your app…',
  screens: 'Moving through your screens…',
  compare: 'Comparing every element with Figma…',
  report: 'Building your PDF report…',
};
const RUN_LABEL = $('runBtn').innerHTML;
let stage = -1;
let source, timerId, startedAt;
const counts = { screens: 0, texts: 0, answers: 0 };

function setStages(outcome) {
  document.querySelectorAll('#stages li').forEach((li, i) => {
    li.className = outcome === 'done' || i < stage ? 'done' : i === stage ? (outcome === 'fail' ? 'fail' : 'active') : '';
  });
  if (!outcome && $('liveImg').hidden) $('placeholderText').textContent = PLACEHOLDER[STAGES[stage]] || '';
  if (!outcome && PLACEHOLDER[STAGES[stage]]) $('nowText').textContent = PLACEHOLDER[STAGES[stage]];
  const pct = outcome === 'done' ? 100 : Math.min(96, Math.round((Math.max(stage, 0) / STAGES.length) * 100 + (outcome ? 0 : 8)));
  $('runBar').style.width = `${pct}%`;
  $('runBar').classList.toggle('fail', outcome === 'fail');
  $('runPct').textContent = outcome === 'fail' ? 'Stopped' : `${pct}%`;
  $('runStageName').textContent = outcome === 'done' ? 'Report ready' : document.querySelectorAll('#stages li b')[stage]?.textContent || 'Starting';
}

function updateCounters() {
  $('cScreens').textContent = counts.screens;
  $('cTexts').textContent = counts.texts;
  $('cAnswers').textContent = counts.answers;
}

function tick() {
  const s = Math.floor((Date.now() - startedAt) / 1000);
  $('timer').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function addLog({ msg, level }) {
  const li = document.createElement('li');
  li.className = level;
  li.textContent = msg;
  $('log').append(li);
  $('log').scrollTop = $('log').scrollHeight;
  const answered = /^Answered (\d+)/.exec(msg);
  if (answered) { counts.answers += Number(answered[1]); updateCounters(); }
  const current = document.querySelectorAll('#stages li')[stage];
  if (current && level !== 'error') current.querySelector('small').textContent = msg;
  $('nowText').textContent = msg;
}

// Live browser frames (a few per second) from the agent's screencast.
let streaming = false;
function showLiveFrame(src) {
  $('liveImg').src = src;
  $('liveImg').hidden = false;
  $('livePlaceholder').hidden = true;
}

// A screen was captured: put its matching Figma frame next to the live browser and summarise what differs.
function addShot(shot) {
  counts.screens = shot.index;
  counts.texts += shot.texts;
  updateCounters();
  if (!streaming) showLiveFrame(shot.image);
  $('liveUrl').textContent = shot.url;

  // No match: show the closest frame (faded) and say why, instead of an empty pane.
  const hasFrame = Boolean(shot.frameName);
  const image = shot.figmaImage;
  $('figmaImg').hidden = !image;
  $('figmaImg').style.opacity = hasFrame ? '' : '0.35';
  $('figmaPlaceholder').hidden = Boolean(image);
  if (image) $('figmaImg').src = image;
  else $('figmaPlaceholder').querySelector('p').textContent = 'No Figma frame matches this screen. Check that the Figma link has the design of this page.';
  $('figmaName').textContent = hasFrame ? `${shot.frameName} · screen ${shot.index}`
    : shot.closest ? `No match · closest “${shot.closest.name}” (${Math.round(shot.closest.coverage)}% of its text)` : `No match for screen ${shot.index}`;
  if (!hasFrame && shot.note) addLog({ msg: `Screen ${shot.index}: ${shot.note}`, level: 'warn' });

  $('lastCheck').hidden = false;
  $('lastCheck').innerHTML = `<b>Screen ${shot.index}: ${esc(shot.title || shot.url)}</b>${shot.score != null ? ` · ${shot.score}% match` : ''} · `
    + (shot.issues ? `${shot.issues} issue(s)<ul>${(shot.top || []).map(t => `<li>${esc(t)}</li>`).join('')}${shot.issues > 3 ? `<li>…and ${shot.issues - 3} more</li>` : ''}</ul>`
      : `<span class="ok-text">${hasFrame ? 'matches the design' : 'checked'}</span>`);

  const badge = shot.issues ? `<span class="count ${shot.issues > 5 ? 'high' : 'medium'}">${shot.issues}</span>` : '<span class="count ok">✓</span>';
  $('filmstrip').insertAdjacentHTML('beforeend',
    `<div class="film"><img src="${esc(shot.image)}" alt="">${badge}<span class="film-label">${shot.index}. ${esc(shot.title || shot.url)}</span></div>`);
  $('filmstrip').scrollLeft = $('filmstrip').scrollWidth;
}

const FLOW_STAGE = { crawl: 'Click through the app', walk: 'Walk through screens', explore: 'Explore linked pages', steps: 'Run your steps', none: 'Capture the page' };

function startRun(body) {
  stage = 0;
  const signsIn = Boolean(body.email || body.password);
  document.querySelector('#stages [data-stage="login"] b').textContent = !signsIn ? 'Capture start page' : body.checkLogin ? 'Check login page & sign in' : 'Sign in';
  document.querySelector('#stages [data-stage="screens"] b').textContent = FLOW_STAGE[body.flow];
  const copy = { title: 'Auditing your app' };
  Object.assign(counts, { screens: 0, texts: 0, answers: 0 });
  updateCounters();
  $('log').innerHTML = '';
  $('filmstrip').innerHTML = '';
  document.querySelectorAll('#stages small').forEach(s => { s.textContent = ''; });
  streaming = false;
  $('liveImg').hidden = true;
  $('livePlaceholder').hidden = false;
  $('figmaImg').hidden = true;
  $('figmaPlaceholder').hidden = false;
  $('figmaPlaceholder').querySelector('p').textContent = 'The matching Figma frame appears here';
  $('figmaName').textContent = 'Waiting for the first screen…';
  $('lastCheck').hidden = true;
  $('nowText').textContent = 'Starting…';
  $('liveUrl').textContent = 'about:blank';
  $('liveBadge').className = 'pane-tag rec';
  $('liveBadge').textContent = '● LIVE';
  $('view-run').classList.remove('finished');
  $('runTitle').textContent = copy.title;
  $('runSub').textContent = 'Sit back, the agent is on it.';
  $('failBox').hidden = true;
  setStages();
  $('runBtn').disabled = true;
  $('runBtn').textContent = 'Running…';
  startedAt = Date.now();
  clearInterval(timerId);
  timerId = setInterval(tick, 1000);
  tick();
  runStarted = true;
  $('navRun').hidden = false;
  setHash('run');
  showView('run');
}

function endRun(label) {
  clearInterval(timerId);
  $('runBtn').disabled = false;
  $('runBtn').innerHTML = RUN_LABEL;
  $('view-run').classList.add('finished');
  $('liveBadge').className = 'pane-tag rec off';
  $('liveBadge').textContent = label;
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  showError('');
  const f = form.elements;
  if (wiz.step < 5) return wizGo(wiz.step + 1);
  // A missing field sends the user back to the step that holds it.
  const failAt = (n, msg) => { wizGo(n); showError(msg); };
  if (!figmaConnected) return failAt(1, 'Connect Figma first.');
  if (!f.figmaUrl.value.trim()) return failAt(1, 'Add the Figma design link.');
  if (!f.testUrl.value.trim()) return failAt(2, 'Add the testing link of your website.');
  // The selector boxes take CSS selectors only. Credentials that ended up there (usually via browser autofill)
  // are cleared rather than blocking the run.
  const cleared = SELECTOR_KEYS.filter(k => {
    const v = f[k].value.trim();
    return v && (v === f.email.value.trim() || v === f.password.value || (/@/.test(v) && !/[[\]]/.test(v)));
  });
  cleared.forEach(k => { f[k].value = ''; });
  if (f.flow.value === 'steps' && !readSteps().length) return failAt(4, 'Add at least one step, or pick another way to move through the app.');
  const checks = [...form.querySelectorAll('input[name="checks"]:checked')].map(b => b.value);
  if (!checks.length) return failAt(4, 'Pick at least one thing to check under “What to check”.');
  try { localStorage.setItem('qa-form', JSON.stringify({ ...Object.fromEntries(REMEMBER.map(k => [k, f[k].value])), checkLogin: f.checkLogin.checked, fillForms: f.fillForms.checked, allowSubmit: f.allowSubmit.checked, steps: readSteps(), checks })); } catch { /* ignore */ }

  const body = {
    testUrl: f.testUrl.value.trim(),
    email: f.email.value.trim(),
    password: f.password.value,
    figmaUrl: f.figmaUrl.value.trim(),
    checkLogin: f.checkLogin.checked,
    loginFlow: f.loginFlow.value,
    device: f.device.value,
    checks,
    flow: f.flow.value,
    steps: readSteps(),
    fillForms: f.fillForms.checked,
    allowSubmit: f.allowSubmit.checked,
    testEmail: f.testEmail.value.trim(),
    maxClicks: Number(f.maxClicks.value) || 80,
    afterLoginUrl: f.afterLoginUrl.value.trim(),
    viewportWidth: Number(f.viewportWidth.value) || 0,
    maxSteps: Number(f.maxSteps.value) || 10,
    stopBeforeSubmit: !f.clickSubmit.checked,
    headless: !f.showBrowser.checked,
    selectors: { email: f.sel_email.value.trim(), password: f.sel_password.value.trim(), loginButton: f.sel_loginButton.value.trim(), next: f.sel_next.value.trim() },
  };

  let id;
  try {
    ({ id } = await api('/api/audit', body));
  } catch (err) {
    return showError(err.message);
  }
  wizGo(1);
  startRun(body);
  if (cleared.length) addLog({ msg: `Removed your email/password from ${cleared.length} Custom CSS selector box(es); those boxes only take selectors, so auto-detect is used.`, level: 'warn' });
  source?.close();
  source = new EventSource(`/api/audit/${id}/events`);
  source.addEventListener('stage', ev => {
    stage = STAGES.indexOf(JSON.parse(ev.data).name);
    setStages();
  });
  source.addEventListener('log', ev => addLog(JSON.parse(ev.data)));
  source.addEventListener('shot', ev => addShot(JSON.parse(ev.data)));
  source.addEventListener('frame', ev => {
    streaming = true;
    showLiveFrame(`data:image/jpeg;base64,${JSON.parse(ev.data).data}`);
  });
  source.addEventListener('done', ev => {
    source.close();
    endRun('DONE');
    setStages('done');
    $('runTitle').textContent = 'Audit complete';
    $('runSub').textContent = 'Opening your report…';
    const { id: reportId, report } = JSON.parse(ev.data);
    setTimeout(() => renderReport(reportId, report), 900);
    loadRecent();
  });
  source.addEventListener('fail', ev => {
    source.close();
    endRun('STOPPED');
    setStages('fail');
    const { message, screenshot } = JSON.parse(ev.data);
    addLog({ msg: message, level: 'error' });
    $('runTitle').textContent = 'Audit stopped';
    $('runSub').textContent = 'Fix the problem below and run it again.';
    $('failMsg').textContent = message;
    $('failBox').hidden = false;
    if (screenshot) {
      $('liveImg').src = screenshot;
      $('liveImg').hidden = false;
      $('livePlaceholder').hidden = true;
    }
  });
  source.onerror = () => {
    if (source.readyState !== EventSource.CLOSED) return;
    endRun('OFFLINE');
    setStages('fail');
    $('runTitle').textContent = 'Lost connection to the server';
  };
});

// ---------- Report ----------
const SEVERITIES = ['high', 'medium', 'low', 'info'];
const SEV_LABEL = { high: 'High', medium: 'Medium', low: 'Low', info: 'Not in Figma' };
const ICON = {
  layout: '<span class="f-ico layout"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 17h16M12 9v6"/></svg></span>',
  behaviour: '<span class="f-ico behaviour"><svg viewBox="0 0 24 24"><path d="M9 3l2 7H5l8 11-2-8h6z"/></svg></span>',
  content: '<span class="f-ico content"><svg viewBox="0 0 24 24"><path d="M5 6h14M5 12h10M5 18h7"/></svg></span>',
};
const GROUPS = [
  { key: 'type', label: 'Typography', icon: '<span class="f-ico type">Aa</span>', cats: ['Font family', 'Font not loaded', 'Font size', 'Font weight', 'Line height', 'Letter spacing', 'Text case'] },
  { key: 'layout', label: 'Spacing & layout', icon: ICON.layout, cats: ['Spacing', 'Gap', 'Alignment', 'Padding (top)', 'Padding (left)', 'Width', 'Height', 'Corner radius'] },
  { key: 'color', label: 'Color', icon: '<span class="f-ico color"></span>', cats: ['Text color', 'Button color', 'Background'] },
  { key: 'content', label: 'Content', icon: ICON.content, cats: ['Text content', 'Missing on live', 'Not in Figma'] },
  { key: 'behaviour', label: 'Behaviour', icon: ICON.behaviour, cats: ['Broken link', 'Server error', 'Request failed', 'JavaScript error', 'No response'] },
  { key: 'modal', label: 'Popups', icon: '<span class="f-ico layout"><svg viewBox="0 0 24 24"><rect x="5" y="6" width="14" height="12" rx="2"/><path d="M5 10h14"/></svg></span>', cats: ['Modal width', 'Modal height', 'Modal corner radius', 'Modal close'] },
];
// Which breakdown tiles to show: only the groups this report actually checked (older reports checked everything).
const CHECK_TO_GROUP = { fontSize: 'type', fontFamily: 'type', fontStyle: 'type', modal: 'modal', color: 'color', layout: 'layout', content: 'content', behaviour: 'behaviour' };
const checkedGroups = report => {
  const checks = report.meta?.checks;
  return checks?.length ? new Set(checks.map(c => CHECK_TO_GROUP[c])) : new Set(GROUPS.map(g => g.key).filter(k => k !== 'modal'));
};
const groupOf = cat => (GROUPS.find(g => g.cats.includes(cat)) || GROUPS[1]).key;
const MODES = [['split', 'Side by side'], ['swipe', 'Swipe'], ['overlay', 'Overlay'], ['pixel', 'Pixel diff'], ['figma', 'Figma'], ['live', 'Live']];

const state = { id: null, report: null, screen: 0, sev: new Set(['high', 'medium', 'low']), group: '', mode: null, active: null, pos: 50, op: 0.5, diff: false };

const counted = issues => issues.filter(i => i.severity !== 'info');
const worst = issues => SEVERITIES.slice(0, 3).find(s => issues.some(i => i.severity === s)) || 'ok';
const fallbackScore = step => (step.stats?.checks ? Math.round((100 * (step.stats.checks - counted(step.issues).length)) / step.stats.checks) : null);

// startEmpty: draw the ring at 0 so it can animate up to the score.
function ring(score, size, stroke, startEmpty = false) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return { c, svg: `<svg viewBox="0 0 ${size} ${size}"><circle class="track-c" cx="${size / 2}" cy="${size / 2}" r="${r}" style="stroke:var(--subtle);stroke-width:${stroke}"/>
    <circle class="val" cx="${size / 2}" cy="${size / 2}" r="${r}" style="stroke:url(#ringGrad);stroke-width:${stroke};stroke-linecap:round" stroke-dasharray="${c}" stroke-dashoffset="${score == null || startEmpty ? c : c * (1 - score / 100)}"/></svg>` };
}

function verdict(score, issues) {
  if (issues === 0) return 'Pixel perfect!';
  if (score == null) return `${issues} differences found`;
  if (score >= 95) return 'Almost pixel-perfect';
  if (score >= 85) return 'Close, a few things to polish';
  if (score >= 70) return 'Noticeable drift from the design';
  return 'Far from the design';
}

function renderReport(id, report) {
  Object.assign(state, { id, report, group: '', mode: null, active: null });
  const steps = report.steps;
  state.screen = Math.max(0, steps.findIndex(s => counted(s.issues).length));
  const s = report.summary;
  const m = report.meta;
  $('reportTitle').textContent = m.figmaFile || 'Design QA report';
  $('reportMeta').innerHTML = [
    `<a class="meta-chip" href="${esc(m.testUrl)}" target="_blank" rel="noopener">${esc(host(m.testUrl))}</a>`,
    `<span class="meta-chip">${m.viewportWidth}px${m.device && m.device !== 'auto' ? ` · ${esc(m.device)}` : ''}</span>`,
    `<span class="meta-chip">${steps.length} screen${steps.length === 1 ? '' : 's'}</span>`,
    `<span class="meta-chip">${esc(when(report.createdAt))}</span>`,
  ].join('');
  $('screenCount').textContent = steps.length;
  const dir = `/reports/${encodeURIComponent(id)}/`;
  $('downloadPdf').hidden = !report.files?.pdf;
  $('downloadHtml').hidden = !report.files?.html;
  if (report.files?.pdf) $('downloadPdf').href = dir + report.files.pdf;
  if (report.files?.html) $('downloadHtml').href = dir + report.files.html;
  $('downloadJson').href = `/api/reports/${encodeURIComponent(id)}`;
  $('downloadXlsx').href = `/api/reports/${encodeURIComponent(id)}/xlsx`;
  $('downloadJson').download = `design-qa-${id}.json`;
  $('reportWarning').hidden = !m.warning;
  $('reportWarning').textContent = m.warning ? `The agent stopped early: ${m.warning}. Only the screens captured before that are in this report.` : '';

  const score = s.score ?? null;
  const big = ring(score, 132, 11, true);
  $('scoreCard').innerHTML = `
    <div class="ring">${big.svg}
      <div class="ring-label"><b><span id="scoreNum">0</span>${score == null ? '' : '<small>%</small>'}</b><span class="ring-cap">Design match</span></div>
    </div>
    <div class="verdict">
      <h2>${esc(verdict(score, s.totalIssues))}</h2>
      <p>${s.totalIssues} ${s.totalIssues === 1 ? 'difference' : 'differences'} across ${s.steps} ${s.steps === 1 ? 'screen' : 'screens'} · ${s.matched} elements matched${s.checks ? ` · ${s.checks} checks` : ''}${s.visualMatch != null ? ` · ${s.visualMatch}% pixel match` : ''}${s.clicks ? ` · ${s.clicks} clicks tested` : ''}</p>
      <div class="sev-pills">${['high', 'medium', 'low'].map(k => `<span class="sev-pill ${k}"><i class="dot"></i><b data-count="${s.bySeverity[k]}">0</b> ${SEV_LABEL[k]}</span>`).join('')}</div>
    </div>`;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const val = $('scoreCard').querySelector('.val');
    if (score != null) val.style.strokeDashoffset = big.c * (1 - score / 100);
    if (score == null) $('scoreNum').textContent = '—';
    else countUp($('scoreNum'), score, 1400);
    $('scoreCard').querySelectorAll('[data-count]').forEach(el => countUp(el, Number(el.dataset.count)));
  }));

  renderBreakdown();
  renderTabs();
  renderScreen();
  setHash(`report-${id}`);
  showView('report');
  if (s.totalIssues === 0 && steps.length) confetti();
}

function renderBreakdown() {
  const all = counted(state.report.steps.flatMap(s => s.issues));
  const shown = checkedGroups(state.report);
  const stats = GROUPS.filter(g => shown.has(g.key)).map(g => {
    const items = all.filter(i => groupOf(i.category) === g.key);
    const byCat = items.reduce((acc, i) => ({ ...acc, [i.category]: (acc[i.category] || 0) + 1 }), {});
    return { ...g, n: items.length, detail: Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} ${n}`).join(' · ') };
  });
  const max = Math.max(1, ...stats.map(g => g.n));
  $('breakdown').innerHTML = stats.map(g => `
    <button type="button" class="bd" data-group="${g.key}" aria-pressed="${state.group === g.key}">
      <div class="bd-top"><span class="bd-name">${g.icon}${g.label}</span><span class="bd-count${g.n ? '' : ' zero'}">${g.n || '✓'}</span></div>
      <div class="bd-bar"><i data-w="${(g.n / max) * 100}"></i></div>
      <small>${esc(g.detail || 'All good')}</small>
    </button>`).join('');
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $('breakdown').querySelectorAll('.bd-bar i').forEach(i => { i.style.width = `${i.dataset.w}%`; });
  }));
}

$('breakdown').addEventListener('click', e => {
  const tile = e.target.closest('[data-group]');
  if (!tile) return;
  state.group = state.group === tile.dataset.group ? '' : tile.dataset.group;
  state.active = null;
  $('breakdown').querySelectorAll('[data-group]').forEach(t => t.setAttribute('aria-pressed', t.dataset.group === state.group));
  renderIssues();
});

function renderTabs() {
  const base = `/reports/${encodeURIComponent(state.id)}/`;
  $('tabs').innerHTML = state.report.steps.map((step, i) => {
    const issues = counted(step.issues);
    const score = step.score ?? fallbackScore(step);
    return `<button type="button" class="scr" role="tab" data-screen="${i}" aria-selected="${i === state.screen}">
      <div class="scr-thumb"><img src="${base}${esc(step.screenshot)}" alt="" loading="lazy"><span class="count ${worst(issues)}">${issues.length || '✓'}</span></div>
      <div class="scr-name"><span>${step.index}</span><em>${esc(step.label || step.title || 'Untitled')}</em></div>
      <small>${score == null ? 'No matching frame' : `${score}% match`}</small>
    </button>`;
  }).join('');
}

$('tabs').addEventListener('click', e => {
  const tab = e.target.closest('[data-screen]');
  if (!tab) return;
  Object.assign(state, { screen: Number(tab.dataset.screen), active: null });
  $('tabs').querySelectorAll('[data-screen]').forEach(t => t.setAttribute('aria-selected', t === tab));
  renderScreen();
});

function renderScreen() {
  const step = state.report.steps[state.screen];
  const f = step.frame;
  const score = step.score ?? fallbackScore(step);
  const mini = ring(score, 26, 4);
  $('screen').innerHTML = `
    <div class="screen-head">
      <div>
        <h2>${step.index}. ${esc(step.label || step.title || 'Untitled screen')}</h2>
        <p>${esc(step.url)}${f ? ` · matched to Figma “${esc(f.name)}”` : ''}</p>
      </div>
      <div class="head-chips">${step.visual ? `<span class="mini-score plain">${step.visual.match}% pixels</span>` : ''}${score == null ? '' : `<span class="mini-score">${mini.svg}${score}% match</span>`}</div>
    </div>
    ${step.note ? `<p class="notice">${esc(step.note)}</p>` : ''}
    <div class="screen-body">
      <div class="card issues-card">
        <div class="toolbar" id="toolbar"></div>
        <ul class="issues" id="issueList"></ul>
      </div>
      <div class="card viewer-card" id="viewerCard"></div>
    </div>
    ${step.interactions?.length ? `<details class="card clicks-card" open>
      <summary>Clicks tested on this screen <span>${step.interactions.length}</span></summary>
      <ul class="clicks">${step.interactions.map(it => `<li><b>“${esc(it.element)}”</b><span class="out">${esc(it.outcome)}</span>${it.problems.map(p => `<span class="tagpill ${p === 'No response' ? 'low' : p === 'JavaScript error' || p === 'Request failed' ? 'medium' : 'high'}">${esc(p)}</span>`).join('')}</li>`).join('')}</ul>
    </details>` : ''}`;
  renderViewer();
  renderIssues();
}

function currentMode() {
  const f = state.report.steps[state.screen].frame;
  if (!f?.image) return 'live';
  if (state.mode === 'pixel' && !state.report.steps[state.screen].visual?.diff) return 'split';
  return state.mode || (f.width > 800 ? 'swipe' : 'split');
}

function renderViewer() {
  const step = state.report.steps[state.screen];
  const f = step.frame;
  const base = `/reports/${encodeURIComponent(state.id)}/`;
  const hasFigma = Boolean(f?.image);
  const mode = currentMode();
  const img = (src, alt) => (src ? `<img src="${base}${esc(src)}" alt="${esc(alt)}">` : '<p class="missing">Image not available</p>');
  const pane = (kind, title, src) => `
    <figure class="pane"><figcaption>${esc(title)}</figcaption>
      <div class="pane-scroll"><div class="shot" data-kind="${kind}">${img(src, title)}</div></div>
    </figure>`;
  const figmaPane = () => pane('figma', `Figma · ${f?.name || ''}`, f?.image);
  const livePane = () => pane('live', 'Live website', step.screenshot);
  const stacked = () => `
    <figure class="pane"><figcaption>${mode === 'swipe' ? 'Figma ◀ ▶ Live' : 'Figma laid over live'}</figcaption>
      <div class="pane-scroll"><div class="shot" data-kind="live">
        ${img(step.screenshot, 'Live website')}
        <img class="over" src="${base}${esc(f.image)}" alt="Figma frame" style="width:${(f.width / step.pageSize.w) * 100}%">
        ${mode === 'swipe' ? '<div class="handle"></div>' : ''}
      </div></div>
    </figure>`;
  const pixelPane = () => pane('pixel', 'Pixel diff · pink = different from Figma', step.visual?.diff);
  const body = { split: () => figmaPane() + livePane(), figma: figmaPane, live: livePane, swipe: stacked, overlay: stacked, pixel: pixelPane }[mode]();
  const controls = mode === 'swipe'
    ? `<div class="controls"><span>Figma</span><input type="range" id="posRange" min="0" max="100" value="${state.pos}" aria-label="Swipe position"><span>Live</span></div>`
    : mode === 'overlay'
      ? `<div class="controls"><span>Opacity</span><input type="range" id="opRange" min="0" max="100" value="${state.op * 100}" aria-label="Figma opacity" ${state.diff ? 'disabled' : ''}>
          <label class="switch"><input type="checkbox" id="diffToggle" ${state.diff ? 'checked' : ''}><span class="track"></span><span>Difference</span></label></div>`
      : '';

  $('viewerCard').innerHTML = `
    <div class="viewer-head">
      <span>Preview${state.report.files?.annotated?.[step.index] ? ` <a class="link small-link" href="${base}${esc(state.report.files.annotated[step.index])}" download>Annotated PNG</a>` : ''}</span>
      <div class="seg" role="group" aria-label="Preview mode">
        ${MODES.map(([k, label]) => `<button type="button" data-mode="${k}" aria-pressed="${k === mode}" ${(!hasFigma && k !== 'live') || (k === 'pixel' && !step.visual?.diff) ? 'disabled' : ''}>${label}</button>`).join('')}
      </div>
    </div>
    <div class="viewer ${mode}${state.diff ? ' diff' : ''}${state.active != null ? ' focused' : ''}" id="viewer" style="--pos:${state.pos}%;--op:${state.op}">${body}</div>
    ${controls}`;
  drawBoxes();
}

function shownIssues() {
  const step = state.report.steps[state.screen];
  return step.issues.map((issue, i) => ({ ...issue, i }))
    .filter(x => state.sev.has(x.severity) && (!state.group || groupOf(x.category) === state.group));
}

function drawBoxes() {
  const step = state.report.steps[state.screen];
  const f = step.frame;
  const shown = shownIssues();
  const pct = (v, t) => `${(v / t) * 100}%`;
  document.querySelectorAll('#viewer .shot').forEach(shot => {
    shot.querySelectorAll('.box').forEach(b => b.remove());
    if (shot.dataset.kind === 'pixel') return; // the diff image is cropped, so boxes would not line up
    const figma = shot.dataset.kind === 'figma';
    const [w, h] = figma ? [f?.width, f?.height] : [step.pageSize.w, step.pageSize.h];
    if (!w || !h || (figma && !f?.image)) return;
    shot.insertAdjacentHTML('beforeend', shown.map(x => {
      const b = figma ? x.figmaBox : x.liveBox;
      return b ? `<div class="box ${x.severity}${x.i === state.active ? ' active' : ''}" data-i="${x.i}" style="left:${pct(b.x, w)};top:${pct(b.y, h)};width:${pct(Math.max(b.w, 2), w)};height:${pct(Math.max(b.h, 2), h)}"></div>` : '';
    }).join(''));
  });
}

// ----- Visual diffs -----
const num = v => parseFloat(v);
function visual(x) {
  const e = num(x.expected), a = num(x.actual);
  const col = (inner, label, bad) => `<span class="vis-col${bad ? ' bad' : ''}">${inner}<em>${esc(label)}</em></span>`;
  const pair = (left, right) => `<div class="vis" title="Figma → Live">${left}<i class="arrow">→</i>${right}</div>`;
  const plain = `<div class="vis plain" title="Figma → Live"><span class="e">${esc(x.expected)}</span><i class="arrow">→</i><span class="a">${esc(x.actual)}</span></div>`;

  switch (x.category) {
    case 'Font size': {
      if (!e || !a) return plain;
      const k = Math.min(1, 34 / Math.max(e, a));
      return pair(col(`<b class="sample" style="font-size:${e * k}px">Aa</b>`, x.expected), col(`<b class="sample" style="font-size:${a * k}px">Aa</b>`, x.actual, true));
    }
    case 'Font weight':
      return pair(col(`<b class="sample" style="font-size:26px;font-weight:${e}">Aa</b>`, x.expected), col(`<b class="sample" style="font-size:26px;font-weight:${a}">Aa</b>`, x.actual, true));
    case 'Font family':
    case 'Font not loaded': {
      const shown = (/renders as ([^)]+)\)/.exec(x.actual) || [])[1] || x.actual.replace(/\s*\(.*\)$/, '');
      const sample = fam => `<b class="sample" style="font-size:26px;font-weight:500;font-family:'${esc(fam)}', sans-serif">Ag</b>`;
      return pair(col(sample(x.expected), x.expected), col(sample(shown), shown, true));
    }
    case 'Text color':
    case 'Button color':
    case 'Background': {
      const sw = v => {
        const hex = (/#[0-9a-f]{6}/i.exec(v) || [])[0];
        const alpha = /@ (\d+)%/.exec(v);
        return `<span class="swatch">${hex ? `<i style="background:${hex};opacity:${alpha ? Number(alpha[1]) / 100 : 1}"></i>` : ''}</span>`;
      };
      return pair(col(sw(x.expected), x.expected), col(sw(x.actual), x.actual, true));
    }
    case 'Spacing': case 'Gap': case 'Padding (top)': case 'Padding (left)': case 'Width': case 'Height': case 'Modal width': case 'Modal height': {
      if (Number.isNaN(e) || Number.isNaN(a)) return plain;
      const max = Math.max(e, a, 1);
      return `<div class="vis bars" title="Figma → Live">
        <span>Figma</span><i class="b" style="width:${(Math.max(e, 0) / max) * 100}%"></i><em>${esc(x.expected)}</em>
        <span>Live</span><i class="b bad" style="width:${(Math.max(a, 0) / max) * 100}%"></i><em class="bad">${esc(x.actual)}</em>
      </div>`;
    }
    case 'Corner radius':
      return pair(col(`<span class="radius-box" style="border-radius:${Math.min(e, 15)}px"></span>`, x.expected), col(`<span class="radius-box" style="border-radius:${Math.min(a, 15)}px"></span>`, x.actual, true));
    case 'Text content':
    case 'Text case':
      return `<div class="vis textdiff"><del>${esc(x.expected)}</del><ins>${esc(x.actual)}</ins></div>`;
    case 'Broken link':
    case 'Server error':
    case 'Request failed':
      return `<div class="vis"><span class="tagpill high">${esc(x.actual)}</span></div>`;
    case 'JavaScript error':
      return '<div class="vis"><span class="tagpill medium">JS error</span></div>';
    case 'No response':
      return '<div class="vis"><span class="tagpill low">No change</span></div>';
    case 'Missing on live':
      return '<div class="vis"><span class="tagpill high">Not on the page</span></div>';
    case 'Not in Figma':
      return '<div class="vis"><span class="tagpill info">Extra element</span></div>';
    default:
      return plain;
  }
}

function renderIssues() {
  const step = state.report.steps[state.screen];
  const all = step.issues;
  const groupLabel = GROUPS.find(g => g.key === state.group)?.label;
  $('toolbar').innerHTML = SEVERITIES.map(s =>
    `<button type="button" class="chip" data-sev="${s}" aria-pressed="${state.sev.has(s)}"><i class="dot ${s}"></i>${SEV_LABEL[s]}<span class="n">${all.filter(x => x.severity === s).length}</span></button>`).join('')
    + (groupLabel ? `<button type="button" class="chip group-chip" data-clear-group>${esc(groupLabel)} ✕</button>` : '');

  const shown = shownIssues();
  if (!counted(all).length) {
    $('issueList').innerHTML = '<li class="empty-list"><span class="big">✨</span><b>Matches the design</b>No differences found on this screen.</li>';
  } else if (!shown.length) {
    $('issueList').innerHTML = '<li class="empty-list">No issues match these filters.</li>';
  } else {
    $('issueList').innerHTML = shown.map((x, k) => {
      const meta = [x.selector && `<code>${esc(x.selector)}</code>`, x.layer && `Layer “${esc(x.layer)}”`].filter(Boolean).join(' · ');
      return `<li class="issue${x.i === state.active ? ' active' : ''}" data-i="${x.i}" style="--k:${Math.min(k, 12)}">
        <i class="dot ${x.severity}" title="${SEV_LABEL[x.severity]}"></i>
        <div>
          <div class="issue-title"><b>${esc(x.category)}</b><span>${esc(x.element)}</span></div>
          ${x.message ? `<div class="issue-msg">${esc(x.message)}</div>` : ''}
          ${meta ? `<div class="issue-meta">${meta}</div>` : ''}
        </div>
        ${visual(x)}
      </li>`;
    }).join('');
  }
  drawBoxes();
  $('viewer').classList.toggle('focused', state.active != null);
}

function setActive(i, { scrollList = false } = {}) {
  state.active = i;
  document.querySelectorAll('.issue, #viewer .box').forEach(el => el.classList.toggle('active', Number(el.dataset.i) === i));
  $('viewer').classList.toggle('focused', i != null);
  if (i == null) return;
  if (scrollList) document.querySelector(`.issue[data-i="${i}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  document.querySelectorAll(`#viewer .box[data-i="${i}"]`).forEach(box => {
    box.closest('.pane-scroll').scrollTo({ top: Math.max(box.offsetTop - 80, 0), behavior: 'smooth' });
  });
  if (window.innerWidth < 1100 && !scrollList) $('viewer').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

$('screen').addEventListener('click', e => {
  const chip = e.target.closest('[data-sev]');
  if (chip) {
    const s = chip.dataset.sev;
    state.sev.has(s) ? state.sev.delete(s) : state.sev.add(s);
    state.active = null;
    return renderIssues();
  }
  if (e.target.closest('[data-clear-group]')) {
    state.group = '';
    $('breakdown').querySelectorAll('[data-group]').forEach(t => t.setAttribute('aria-pressed', 'false'));
    return renderIssues();
  }
  const modeBtn = e.target.closest('[data-mode]');
  if (modeBtn) {
    state.mode = modeBtn.dataset.mode;
    return renderViewer();
  }
  const row = e.target.closest('.issue');
  if (row) setActive(state.active === Number(row.dataset.i) ? null : Number(row.dataset.i));
});

$('screen').addEventListener('input', e => {
  if (e.target.id === 'posRange') {
    state.pos = Number(e.target.value);
    $('viewer').style.setProperty('--pos', `${state.pos}%`);
  } else if (e.target.id === 'opRange') {
    state.op = Number(e.target.value) / 100;
    $('viewer').style.setProperty('--op', state.op);
  } else if (e.target.id === 'diffToggle') {
    state.diff = e.target.checked;
    $('viewer').classList.toggle('diff', state.diff);
    $('opRange').disabled = state.diff;
  }
});

document.addEventListener('keydown', e => {
  if ($('view-report').hidden || e.target.closest('input, select, textarea') || e.metaKey || e.ctrlKey) return;
  const dir = { ArrowDown: 1, j: 1, ArrowUp: -1, k: -1 }[e.key];
  if (!dir) return;
  const ids = [...document.querySelectorAll('.issue')].map(el => Number(el.dataset.i));
  if (!ids.length) return;
  e.preventDefault();
  const at = ids.indexOf(state.active);
  setActive(ids[at < 0 ? (dir > 0 ? 0 : ids.length - 1) : Math.min(ids.length - 1, Math.max(0, at + dir))], { scrollList: true });
});

function confetti() {
  if (reducedMotion) return;
  const colors = ['#4b22ef', '#794aff', '#c4b8ff', '#e0461c', '#f4b860', '#05795b'];
  $('confetti').innerHTML = Array.from({ length: 90 }, () =>
    `<i style="left:${Math.random() * 100}%;background:${colors[Math.floor(Math.random() * colors.length)]};animation-duration:${2 + Math.random() * 2}s;animation-delay:${Math.random() * 0.6}s;transform:rotate(${Math.random() * 360}deg)"></i>`).join('');
  setTimeout(() => { $('confetti').innerHTML = ''; }, 5000);
}

// ---------- Past reports ----------
let reportsList = [];
let runStarted = false;

async function loadRecent() {
  reportsList = await api('/api/reports').catch(() => []);
  const list = reportsList;
  $('recent').innerHTML = `<option value="">${list.length ? 'Past reports' : 'No past reports'}</option>${list.map(r =>
    `<option value="${esc(r.id)}">${new Date(r.createdAt).toLocaleString()} · ${esc(r.figmaFile)} · ${r.summary.score != null ? `${r.summary.score}% · ` : ''}${r.summary.totalIssues} issues</option>`).join('')}`;
  renderDashboard();
  renderReportList();
  renderLandingFacts();
}

$('recent').addEventListener('change', e => {
  if (!e.target.value) return;
  location.hash = `report-${e.target.value}`;
  e.target.value = '';
});

// ---------- Dashboard ----------
const ARROW = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
const host = u => { try { return new URL(u).host; } catch { return u || ''; } };
const day = d => new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const when = d => new Date(d).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const scorePill = s => (s == null ? '<span class="pill">No frame match</span>'
  : `<span class="pill ${s >= 90 ? 'good' : s >= 75 ? 'warn' : 'hot'}">${s}% match</span>`);

function reportRow(r) {
  const s = r.summary;
  return `<a class="row" href="#report-${esc(r.id)}" data-search="${esc(`${r.figmaFile} ${host(r.testUrl)} ${when(r.createdAt)}`.toLowerCase())}">
    <div><b>${esc(r.figmaFile || 'Untitled Figma file')}</b><small>${esc(host(r.testUrl))} · ${when(r.createdAt)}</small></div>
    <span class="n">${s.steps} screen${s.steps === 1 ? '' : 's'} · ${s.totalIssues} difference${s.totalIssues === 1 ? '' : 's'}</span>
    ${scorePill(s.score)}
    ${s.bySeverity?.high ? `<span class="pill hot">${s.bySeverity.high} high</span>` : '<span></span>'}
    ${ARROW}
  </a>`;
}

function renderDashboard() {
  const list = reportsList;
  const connect = figmaConnected ? '' : `<div class="card connect-card"><div><b>Connect Figma to run an audit</b><p>Paste a personal access token on the New audit page.</p></div><a class="btn primary" href="#new">Connect Figma</a></div>`;
  if (!list.length) {
    $('dash').innerHTML = `${connect}<div class="card empty"><svg class="mark" viewBox="0 0 586 586" aria-hidden="true"><use href="#lp-mark"/></svg>
      <h2>Run your first audit</h2><p>Paste a Figma link and a staging URL. LayoutPatrol checks each screen and saves the report here.</p>
      <a class="btn primary lg" href="#new">Start a new audit</a></div>`;
    return;
  }
  const sum = k => list.reduce((n, r) => n + (r.summary[k] || 0), 0);
  const sev = (r, k) => r.summary.bySeverity?.[k] || 0;
  const scored = list.filter(r => r.summary.score != null).map(r => r.summary.score);
  const avg = scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : null;
  const high = list.reduce((n, r) => n + sev(r, 'high'), 0);
  const last = list.slice(0, 8).reverse();
  const max = Math.max(1, ...last.map(r => r.summary.totalIssues));

  const cats = {};
  list.forEach(r => Object.entries(r.summary.byCategory || {}).forEach(([c, n]) => { if (c !== 'Not in Figma') cats[c] = (cats[c] || 0) + n; }));
  const top = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const topMax = top[0]?.[1] || 1;

  const sites = {};
  list.forEach(r => { (sites[host(r.testUrl)] ||= []).push(r); });
  const siteRows = Object.entries(sites).map(([h, rs]) => {
    const sc = rs.filter(r => r.summary.score != null);
    return { h, n: rs.length, a: sc.length ? Math.round(sc.reduce((n, r) => n + r.summary.score, 0) / sc.length) : null, last: rs[0] };
  });

  const latest = list[0];
  const ls = latest.summary;
  const big = ring(ls.score, 132, 11);
  const bar = r => {
    const t = r.summary.totalIssues;
    const parts = ['high', 'medium', 'low'].map(k => `<span class="s-${k}" style="flex:${sev(r, k)}"></span>`).join('');
    return `<a href="#report-${esc(r.id)}" style="height:${Math.max(2, (t / max) * 100)}%" aria-label="${esc(r.figmaFile)}, ${t} differences">${parts}<b>${t}</b><small>${day(r.createdAt)}</small></a>`;
  };

  $('dash').innerHTML = `${connect}
    <div class="stats">
      <div class="card stat lead-stat"><p>Audits saved</p><b>${list.length}</b><small>${sum('steps')} screens checked</small></div>
      <div class="card stat"><p>Differences found</p><b>${sum('totalIssues')}</b><small>${sum('clicks')} clicks tested</small></div>
      <div class="card stat"><p>Average design match</p><b>${avg == null ? '—' : `${avg}<small>%</small>`}</b><small>${scored.length ? `Best ${Math.max(...scored)}% · lowest ${Math.min(...scored)}%` : 'No frame matches yet'}</small></div>
      <div class="card stat"><p>High priority</p><b>${high}</b><small>Fix these first</small></div>
    </div>
    <div class="duo">
      <div class="card panel">
        <div class="panel-head"><h2>Differences per audit</h2>
          <div class="legend"><span><i class="s-high"></i>High</span><span><i class="s-medium"></i>Medium</span><span><i class="s-low"></i>Low</span></div></div>
        <div class="chart stacked">${last.map(bar).join('')}</div>
      </div>
      <div class="card panel latest">
        <div class="panel-head"><h2>Latest audit</h2><span class="pill">${day(latest.createdAt)}</span></div>
        <div class="ring">${big.svg}<div class="ring-label"><b>${ls.score == null ? '—' : `${ls.score}<small>%</small>`}</b><span class="ring-cap">Design match</span></div></div>
        <div><h3>${esc(latest.figmaFile || 'Untitled Figma file')}</h3><p class="muted">${esc(host(latest.testUrl))} · ${ls.steps} screens · ${ls.totalIssues} differences</p></div>
        <div class="sev-pills">${['high', 'medium', 'low'].map(k => `<span class="sev-pill ${k}"><i class="dot"></i><b>${sev(latest, k)}</b> ${SEV_LABEL[k]}</span>`).join('')}</div>
        <div class="btn-pair"><a class="btn primary" href="#report-${esc(latest.id)}">Open report</a><a class="btn secondary" href="/api/reports/${encodeURIComponent(latest.id)}/xlsx" download>Excel</a></div>
      </div>
    </div>
    <div class="duo even">
      <div class="card panel">
        <div class="panel-head"><h2>Top problem areas</h2><span class="pill">All audits</span></div>
        <div class="hbars">${top.map(([c, n], i) => `<div><span>${esc(c)}</span><u style="width:${(n / topMax) * 100}%"${i > 1 ? ' class="soft"' : ''}></u><b>${n}</b></div>`).join('') || '<p class="muted">No differences recorded yet.</p>'}</div>
      </div>
      <div class="card panel">
        <div class="panel-head"><h2>Sites tested</h2><span class="pill">${siteRows.length}</span></div>
        <div class="sites">${siteRows.map(x => `<a href="#report-${esc(x.last.id)}"><span class="site-ico">${esc(x.h.slice(0, 1).toUpperCase())}</span><div><b>${esc(x.h)}</b><small>${x.n} audit${x.n === 1 ? '' : 's'} · last ${day(x.last.createdAt)}</small></div>${scorePill(x.a)}</a>`).join('')}</div>
      </div>
    </div>
    <div class="card panel">
      <div class="panel-head"><h2>Recent audits</h2><a class="link" href="#reports">View all</a></div>
      <div class="rows">${list.slice(0, 5).map(reportRow).join('')}</div>
    </div>`;
}

function renderReportList() {
  $('reportList').innerHTML = reportsList.length
    ? `<div class="rows">${reportsList.map(reportRow).join('')}</div><p id="noMatch" class="empty-list" hidden>No reports match this search.</p>`
    : '<div class="empty"><h2>No reports yet</h2><p>Finished audits appear here.</p><a class="btn primary" href="#new">Start a new audit</a></div>';
  filterReports();
}
function filterReports() {
  const q = $('reportSearch').value.toLowerCase().trim();
  let n = 0;
  document.querySelectorAll('#reportList .row').forEach(r => { r.hidden = !r.dataset.search.includes(q); if (!r.hidden) n++; });
  if ($('noMatch')) $('noMatch').hidden = n > 0;
}
$('reportSearch').addEventListener('input', filterReports);

// ---------- Landing ----------
const LP_SECTIONS = ['features', 'workflow', 'exports', 'faq'];
const LP_BUGS = [
  ['spacing', 'Spacing', 'The gap above the revenue figure is 32 px instead of 12 px.'],
  ['type', 'Typography', 'The revenue figure renders at 24 px. Figma has 32 px.'],
  ['color', 'Colour', 'Positive growth uses the warning colours instead of green.'],
  ['keys', 'Keyboard', 'The date range dialog stays open when Escape is pressed.'],
];
function lpPick(i) {
  document.querySelectorAll('#lpProps button, #lpIssues button').forEach(b => b.setAttribute('aria-pressed', false));
  document.querySelectorAll('#lpProps button')[i].setAttribute('aria-pressed', true);
  document.querySelectorAll('#lpIssues button')[i].setAttribute('aria-pressed', true);
  $('lpCmp').dataset.bug = LP_BUGS[i][0];
  $('lpType').textContent = LP_BUGS[i][1];
  $('lpText').textContent = LP_BUGS[i][2];
}
document.querySelectorAll('#lpProps button').forEach((btn, i) => btn.addEventListener('click', () => lpPick(i)));
document.querySelectorAll('#lpIssues button').forEach((btn, i) => btn.addEventListener('click', () => lpPick(i)));
$('lpBars').innerHTML = [['Spacing and layout', 8], ['Links and errors', 5], ['Popups and modals', 4], ['Text content', 4], ['Weight and line height', 3], ['Colours', 3], ['Font family', 2], ['Font size', 1]]
  .map(([n, c]) => `<div><span>${n}</span><u style="width:${(c / 8) * 100}%"></u><b>${c}</b></div>`).join('');

function renderLandingFacts() {
  if (!reportsList.length) return;
  const diffs = reportsList.reduce((n, r) => n + (r.summary.totalIssues || 0), 0);
  $('lpFacts').innerHTML = `On this machine: <b>${reportsList.length}</b> audits · <b>${diffs}</b> differences found · last audit <b>${day(reportsList[0].createdAt)}</b>`;
}

function showLanding(section) {
  $('shell').hidden = true;
  $('landing').hidden = false;
  document.title = 'LayoutPatrol · Design QA';
  if (section) requestAnimationFrame(() => $(section).scrollIntoView());
  else window.scrollTo({ top: 0 });
}

// ---------- Routing ----------
async function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (!h || h === 'home') return showLanding();
  if (LP_SECTIONS.includes(h)) return showLanding(h);
  if (h.startsWith('report-')) {
    const id = h.slice(7);
    if (state.id === id && state.report) return showView('report');
    try { renderReport(id, await api(`/api/reports/${encodeURIComponent(id)}`)); } catch { location.hash = 'reports'; }
    return;
  }
  if (h === 'new') { showView('setup'); return wizGo(wiz.step); }
  if (h === 'reports') return showView('reports');
  if (h === 'run' && runStarted) return showView('run');
  if (h !== 'dashboard') history.replaceState(null, '', '#dashboard');
  renderDashboard();
  showView('dashboard');
}
addEventListener('hashchange', route);

route();
wizGo(1);
loadFigmaStatus();
loadRecent();

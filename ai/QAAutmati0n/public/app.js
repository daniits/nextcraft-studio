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
  <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6d5efc"/><stop offset=".5" stop-color="#a855f7"/><stop offset="1" stop-color="#e5487d"/></linearGradient>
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

function showView(name) {
  for (const v of ['setup', 'run', 'report']) $(`view-${v}`).hidden = v !== name;
  $('newAudit').hidden = name === 'setup';
  window.scrollTo({ top: 0 });
}

function showError(msg) {
  $('formError').textContent = msg;
  $('formError').hidden = !msg;
}

$('newAudit').addEventListener('click', () => {
  $('recent').value = '';
  showView('setup');
});
$('backToSetup').addEventListener('click', () => showView('setup'));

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
}

async function loadFigmaStatus() {
  renderFigma(await api('/api/figma/status'));
  const flag = new URLSearchParams(location.search).get('figma');
  if (flag === 'error') showError('Figma connection was cancelled or failed. Try again.');
  if (flag) history.replaceState(null, '', '/');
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
  if (!figmaConnected) return showError('Connect Figma first.');
  if (!f.figmaUrl.value.trim()) return showError('Add the Figma design link.');
  if (!f.testUrl.value.trim()) return showError('Add the testing link of your website.');
  // The selector boxes take CSS selectors only. Credentials that ended up there (usually via browser autofill)
  // are cleared rather than blocking the run.
  const cleared = SELECTOR_KEYS.filter(k => {
    const v = f[k].value.trim();
    return v && (v === f.email.value.trim() || v === f.password.value || (/@/.test(v) && !/[[\]]/.test(v)));
  });
  cleared.forEach(k => { f[k].value = ''; });
  if (f.flow.value === 'steps' && !readSteps().length) return showError('Add at least one step, or pick another way to move through the app.');
  const checks = [...form.querySelectorAll('input[name="checks"]:checked')].map(b => b.value);
  if (!checks.length) return showError('Pick at least one thing to check under “What to check”.');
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
  $('reportMeta').textContent = `${m.testUrl} · Figma “${m.figmaFile}” · ${m.viewportWidth}px · ${new Date(report.createdAt).toLocaleString()}`;
  const dir = `/reports/${encodeURIComponent(id)}/`;
  $('downloadPdf').hidden = !report.files?.pdf;
  $('downloadHtml').hidden = !report.files?.html;
  if (report.files?.pdf) $('downloadPdf').href = dir + report.files.pdf;
  if (report.files?.html) $('downloadHtml').href = dir + report.files.html;
  $('downloadJson').href = `/api/reports/${encodeURIComponent(id)}`;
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
  const colors = ['#6d5efc', '#a855f7', '#e5487d', '#f6b73c', '#22c55e', '#3b82f6'];
  $('confetti').innerHTML = Array.from({ length: 90 }, () =>
    `<i style="left:${Math.random() * 100}%;background:${colors[Math.floor(Math.random() * colors.length)]};animation-duration:${2 + Math.random() * 2}s;animation-delay:${Math.random() * 0.6}s;transform:rotate(${Math.random() * 360}deg)"></i>`).join('');
  setTimeout(() => { $('confetti').innerHTML = ''; }, 5000);
}

// ---------- Past reports ----------
async function loadRecent() {
  const list = await api('/api/reports').catch(() => []);
  $('recent').innerHTML = `<option value="">${list.length ? 'Past reports' : 'No past reports'}</option>${list.map(r =>
    `<option value="${esc(r.id)}">${new Date(r.createdAt).toLocaleString()} · ${esc(r.figmaFile)} · ${r.summary.score != null ? `${r.summary.score}% · ` : ''}${r.summary.totalIssues} issues</option>`).join('')}`;
}

$('recent').addEventListener('change', async e => {
  if (!e.target.value) return;
  renderReport(e.target.value, await api(`/api/reports/${encodeURIComponent(e.target.value)}`));
});

loadFigmaStatus();
loadRecent();

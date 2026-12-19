// Playwright agent: logs in, walks the survey step by step and captures the computed styles on every screen.
const path = require('path');
const { chromium, devices } = require('playwright');
const { crawlEverything } = require('./crawler');
const { findModal } = require('./modal');

const EMAIL_SEL = [
  'input[type="email"]', 'input[autocomplete="username"]', 'input[name*="email" i]', 'input[id*="email" i]',
  'input[placeholder*="email" i]', 'input[name*="user" i]', 'input[id*="user" i]', 'input[name*="login" i]',
].join(', ');
const PASSWORD_SEL = 'input[type="password"]';
const LOGIN_BUTTON = /^\s*(log\s?in|sign\s?in|continue|next|submit|proceed)\s*[→›>]?\s*$/i;
const NEXT_BUTTON = /^\s*(next|continue|start|begin|proceed|get started|let'?s go|go|aage|agla)\b/i;
const SUBMIT_BUTTON = /^\s*(submit|finish|done|complete|send)\b/i;

async function settle(page) {
  await page.waitForLoadState('domcontentloaded').catch(() => {});
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  await page.evaluate(() => document.fonts?.ready.then(() => true)).catch(() => {});
  await page.waitForTimeout(600);
}

const firstVisible = async locator => {
  const all = locator.filter({ visible: true });
  return (await all.count()) ? all.first() : null;
};

// A custom selector is used when it matches something; otherwise auto-detection takes over, so a wrong
// selector (e.g. "#email" copied from the placeholder) slows the run down a little instead of stopping it.
async function customTarget(page, opts, key, what, log, wait = 3000) {
  const sel = opts.selectors[key];
  if (!sel) return null;
  const hit = page.locator(sel).filter({ visible: true }).first();
  if (await hit.waitFor({ timeout: wait }).then(() => true, () => false)) return hit;
  opts.warned ||= new Set();
  if (!opts.warned.has(key)) {
    opts.warned.add(key);
    log(`Custom ${what} selector "${sel}" matches nothing on this page, so auto-detect is used instead. Clear it under Advanced settings.`, 'warn');
  }
  return null;
}

// Prefer a button that says "Continue"/"Sign in"/"Log in", first in the same form as the field just filled:
// pages often mark every button (Google, Phone, Support…) as submit. Returns the clicked button's text.
async function clickLoginButton(page, opts, log, near) {
  const form = near ? near.locator('xpath=ancestor::form[1]') : null;
  const inForm = form && (await form.count()) ? form : null;
  const btn = (await customTarget(page, opts, 'loginButton', 'login button', log, 1500))
    || (inForm && (await firstVisible(inForm.getByRole('button', { name: LOGIN_BUTTON }))))
    || (await firstVisible(page.getByRole('button', { name: LOGIN_BUTTON })))
    || (inForm && (await firstVisible(inForm.locator('button[type="submit"], input[type="submit"]'))))
    || (await firstVisible(page.locator('input[type="submit"]')))
    || (await firstVisible(page.locator('form button[type="submit"]')));
  if (!btn) return null;
  const name = ((await btn.innerText().catch(() => '')) || (await btn.getAttribute('value').catch(() => '')) || 'submit').trim();
  await btn.click({ timeout: 10000 });
  return name;
}

// A password input that is really on screen: some two-step pages keep an off-screen one for password managers.
async function onScreen(locator) {
  const box = await locator.boundingBox().catch(() => null);
  return Boolean(box && box.width > 4 && box.height > 4 && box.x + box.width > 0 && box.y + box.height > 0) && (await locator.isEditable().catch(() => false));
}

async function findPasswordField(page, opts, log, wait) {
  const custom = await customTarget(page, opts, 'password', 'password field', log, Math.min(wait, 3000));
  if (custom) return { field: custom, sel: opts.selectors.password };
  const auto = page.locator(PASSWORD_SEL).filter({ visible: true }).first();
  if (!(await auto.waitFor({ timeout: wait }).then(() => true, () => false))) return null;
  return (await onScreen(auto)) ? { field: auto, sel: PASSWORD_SEL } : null;
}

// React/Vue inputs sometimes ignore a programmatic fill; type the keys when the value did not stick.
async function typeInto(field, value) {
  await field.click({ timeout: 5000 }).catch(() => {});
  await field.fill(value);
  if ((await field.inputValue().catch(() => value)) !== value) {
    await field.fill('');
    await field.pressSequentially(value, { delay: 25 });
  }
}

const OTP_TEXT = /one[\s-]?time (code|password)|verification code|enter the (\d+[\s-]digit )?code|code we sent|\botp\b|verify your identity/i;
const looksLikeOtp = page => page.evaluate(otp => {
  const boxes = [...document.querySelectorAll('input')].filter(i => i.checkVisibility() && (i.maxLength === 1 || i.autocomplete === 'one-time-code'));
  return boxes.length >= 4 || boxes.some(i => i.autocomplete === 'one-time-code') || new RegExp(otp, 'i').test(document.body.innerText.slice(0, 3000));
}, OTP_TEXT.source).catch(() => false);

// A short visible error message (not a wrapper such as an "ErrorBoundary" div around the whole app).
const errorShown = page => page.evaluate(() => {
  const els = document.querySelectorAll('[role="alert"], [aria-live="assertive"], .error, .alert-danger, [class*="error" i], [class*="invalid" i]');
  for (const el of els) {
    if (['INPUT', 'FORM', 'LABEL'].includes(el.tagName) || el.querySelector('input, button') || !el.checkVisibility()) continue;
    const text = el.innerText.replace(/\s+/g, ' ').trim();
    if (text && text.length <= 200) return text.slice(0, 150);
  }
  return '';
}).catch(() => '');

// After "Continue": wait for the password screen, and stop early on an OTP screen or an error message.
async function waitForPasswordStep(page, opts, log, timeout) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const found = await findPasswordField(page, opts, log, 700);
    if (found) return { found };
    if (await looksLikeOtp(page)) return { otp: true };
    const error = await errorShown(page);
    if (error) return { error };
  }
  return {};
}

// Login fields often have no name/id (e.g. React's ":r0:" ids), so try several signals in order of confidence.
async function findEmailField(page, opts, log) {
  const custom = await customTarget(page, opts, 'email', 'email field', log);
  if (custom) return custom;
  const strategies = [
    ['email attributes', page.locator(EMAIL_SEL)],
    ['its label', page.getByLabel(/e-?mail|user\s?name|user\s?id|login/i)],
    ['an "@" placeholder', page.locator('input[placeholder*="@"]')],
    ['the first text field', page.locator('input[type="text"], input:not([type])')],
  ];
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    for (const [how, locator] of strategies) {
      const field = await firstVisible(locator);
      if (field) {
        log(`Found the email field by ${how}`);
        return field;
      }
    }
    await page.waitForTimeout(500);
  }
  return null;
}

// Login. "two-step" (the default) is: email → Continue → password → Sign in.
// "auto" fills both at once when the password field is already on screen; "one-step" expects that.
async function login(page, opts, log) {
  log.stage?.('login');
  const mode = opts.loginFlow || 'two-step';
  log(mode === 'one-step' ? 'Logging in (email and password on one page)…' : 'Logging in: email → Continue → password');

  const email = await findEmailField(page, opts, log);
  if (!email) throw new Error('Login email field not found. Set a custom "Email field" selector under Advanced.');
  await typeInto(email, opts.email);
  log(`Step 1: typed the email ${opts.email.replace(/^(.).*(@.*)$/, '$1***$2')}`);

  // Even in two-step mode, a password field already on screen next to the email means a one-page login.
  let found = await findPasswordField(page, opts, log, { 'two-step': 300, auto: 1000, 'one-step': 5000 }[mode] ?? 1000);
  if (found && mode === 'two-step') log('The password field is already on this page, so filling both now');
  if (!found && mode === 'one-step') throw new Error('No password field next to the email. If the password comes on the next screen, set "Login steps" to "Email → Continue → Password".');

  if (!found) {
    const clicked = await clickLoginButton(page, opts, log, email);
    if (clicked) log(`Step 2: clicked "${clicked}" to get to the password screen`);
    else {
      log('Step 2: no Continue button found, pressing Enter in the email field');
      await email.press('Enter').catch(() => {});
    }
    let next = await waitForPasswordStep(page, opts, log, 8000);
    if (!next.found && !next.otp && !next.error && clicked) {
      log('The password screen has not appeared yet, pressing Enter in the email field as well…', 'warn');
      await email.press('Enter').catch(() => {});
      next = await waitForPasswordStep(page, opts, log, 15000);
    }
    if (next.otp) {
      throw new Error('After the email, the app asked for a one-time code (OTP) instead of a password, so the agent cannot sign in by itself. Use an account that signs in with a password, or use "Page to open after login" with a session that is already signed in.');
    }
    if (next.error) throw new Error(`After the email the app said: "${next.error}". Check the login email.`);
    if (!next.found) {
      throw new Error('No password field appeared after entering the email and clicking Continue. If the password field is unusual, set a custom "Password field" selector under Advanced.');
    }
    found = next.found;
  }

  const pass = found.field;
  const passSel = found.sel;
  await typeInto(pass, opts.password);
  const before = page.url();
  const clicked = await clickLoginButton(page, opts, log, pass);
  if (!clicked) await pass.press('Enter');
  log(`Step 3: typed the password and ${clicked ? `clicked "${clicked}"` : 'pressed Enter'}`);
  await Promise.race([
    page.waitForURL(u => u.toString() !== before, { timeout: 20000 }),
    page.locator(passSel).first().waitFor({ state: 'hidden', timeout: 20000 }),
  ]).catch(() => {});
  await settle(page);

  // Still on the login page: the password field is there, or the app went back to the email screen with an error.
  const error = await errorShown(page);
  const loginFieldShown = await firstVisible(page.locator(passSel)) || (error && await firstVisible(page.locator(`${EMAIL_SEL}, input[placeholder*="@"]`)));
  if (loginFieldShown) throw new Error(`Login failed after the password: ${error || 'still on the login page'}`);
  if (await looksLikeOtp(page)) {
    throw new Error('The password was accepted, but the app now asks for a one-time code (2-step verification). Use a test account without 2-step verification.');
  }
  log(`Logged in. Now on ${page.url()}`, 'success');
}

// Collects every visible text element with its computed styles, plus the boxes of its ancestors.
function captureInPage() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const toRgba = css => {
    if (!css || css === 'transparent') return null;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return a === 0 ? null : { r, g, b, a: +(a / 255).toFixed(2) };
  };
  const px = v => (v === 'normal' || v === '' ? null : parseFloat(v));
  const sx = window.scrollX;
  const sy = window.scrollY;
  const boxOf = r => ({ x: r.left + sx, y: r.top + sy, w: r.width, h: r.height });
  const isVisible = el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    && el.getBoundingClientRect().width > 0;

  const containerIds = new Map();
  const containers = [];
  const containerId = el => {
    if (containerIds.has(el)) return containerIds.get(el);
    const cs = getComputedStyle(el);
    const id = containers.length;
    containerIds.set(el, id);
    containers.push({
      id,
      tag: el.tagName.toLowerCase(),
      role: el.getAttribute('role'),
      display: cs.display,
      rowGap: px(cs.rowGap),
      columnGap: px(cs.columnGap),
      radius: parseFloat(cs.borderTopLeftRadius) || 0,
      background: toRgba(cs.backgroundColor),
      box: boxOf(el.getBoundingClientRect()),
    });
    return id;
  };
  const chainOf = el => {
    const ids = [];
    for (let a = el; a && a !== document.documentElement; a = a.parentElement) ids.push(containerId(a));
    return ids;
  };
  const selectorOf = el => {
    if (el.id) return `#${el.id}`;
    const cls = [...el.classList].filter(c => !/^\d/.test(c)).slice(0, 2).map(c => `.${c}`).join('');
    return el.tagName.toLowerCase() + cls;
  };

  // Text box built from line boxes, so it lines up with Figma's text layer bounds.
  const range = document.createRange();
  const textBox = (el, lineHeight) => {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const node of el.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE || !node.nodeValue.trim()) continue;
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        if (!r.width) continue;
        const h = lineHeight || r.height;
        const cy = r.top + r.height / 2;
        x1 = Math.min(x1, r.left); x2 = Math.max(x2, r.right);
        y1 = Math.min(y1, cy - h / 2); y2 = Math.max(y2, cy + h / 2);
      }
    }
    return x1 === Infinity ? boxOf(el.getBoundingClientRect()) : { x: x1 + sx, y: y1 + sy, w: x2 - x1, h: y2 - y1 };
  };

  document.querySelectorAll('[data-qa-id]').forEach(e => e.removeAttribute('data-qa-id'));
  const modal = document.querySelector('[data-qa-modal]'); // tagged by markModalInPage just before
  const texts = [];
  const record = (el, text, cs, box, kind) => {
    const id = texts.length;
    el.setAttribute('data-qa-id', id);
    texts.push({
      id, kind, text,
      tag: el.tagName.toLowerCase(),
      selector: selectorOf(el),
      fontFamily: cs.fontFamily,
      fontSize: px(cs.fontSize),
      fontWeight: Number(cs.fontWeight) || cs.fontWeight,
      lineHeight: px(cs.lineHeight),
      letterSpacing: px(cs.letterSpacing) ?? 0,
      color: toRgba(cs.color),
      box,
      chain: chainOf(el),
      inModal: Boolean(modal && modal.contains(el)),
    });
  };

  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'OPTION']);
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const el = walker.currentNode.parentElement;
    if (!walker.currentNode.nodeValue.trim() || !el || seen.has(el) || SKIP.has(el.tagName)) continue;
    seen.add(el);
    if (!isVisible(el)) continue;
    // A label wrapping a <select> would otherwise swallow every option's text.
    const text = (el.querySelector('select, textarea')
      ? [...el.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.nodeValue).join(' ')
      : el.innerText).trim();
    if (!text || text.length > 500) continue;
    const cs = getComputedStyle(el);
    record(el, text, cs, textBox(el, px(cs.lineHeight)), 'text');
  }

  for (const el of document.querySelectorAll('input, textarea, select')) {
    if (!isVisible(el)) continue;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const content = {
      x: r.left + sx + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth),
      y: r.top + sy + parseFloat(cs.paddingTop) + parseFloat(cs.borderTopWidth),
      w: r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
      h: r.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom),
    };
    if (el.tagName === 'SELECT') {
      const label = el.selectedOptions[0]?.text.trim();
      if (label) record(el, label, cs, content, 'select');
    } else if (['submit', 'button'].includes(el.type) && el.value) {
      record(el, el.value, cs, content, 'button');
    } else if (!el.value && el.placeholder) {
      record(el, el.placeholder, getComputedStyle(el, '::placeholder'), content, 'placeholder');
    }
  }

  return {
    url: location.href,
    title: document.title,
    texts,
    containers,
    pageSize: { w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight },
  };
}

// The font Chrome actually painted with, which catches a declared font that never loaded.
async function addRenderedFonts(page, snap) {
  let cdp;
  try {
    cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '[data-qa-id]' });
    await Promise.all(nodeIds.map(async nodeId => {
      const { attributes } = await cdp.send('DOM.getAttributes', { nodeId });
      const id = Number(attributes[attributes.indexOf('data-qa-id') + 1]);
      const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
      const main = fonts.sort((a, b) => b.glyphCount - a.glyphCount)[0];
      if (main && snap.texts[id]) snap.texts[id].renderedFont = main.familyName;
    }));
  } catch {
    // Rendered-font detection is a bonus; the declared font is still compared.
  } finally {
    await cdp?.detach().catch(() => {});
  }
}

// Picks an answer for every unanswered question on the screen and marks the targets for Playwright.
function planAnswersInPage(testEmail) {
  document.querySelectorAll('[data-qa-act]').forEach(e => e.removeAttribute('data-qa-act'));
  const actions = [];
  const shown = el => el.checkVisibility({ visibilityProperty: true });
  const usable = el => !el.disabled && !el.readOnly;
  const mark = (el, action) => {
    el.setAttribute('data-qa-act', actions.length);
    actions.push({ n: actions.length, ...action });
  };
  const labelFor = input => input.labels?.[0] || input.closest('label');

  const groups = new Map();
  for (const input of document.querySelectorAll('input[type="radio"], input[type="checkbox"]')) {
    if (!usable(input) || !(shown(input) || (labelFor(input) && shown(labelFor(input))))) continue;
    const key = `${input.type}:${input.name || Math.random()}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(input);
  }
  for (const inputs of groups.values()) {
    if (inputs.some(i => i.checked)) continue;
    const first = inputs[0];
    const box = first.getBoundingClientRect();
    if (shown(first) && box.width > 2 && box.height > 2) mark(first, { kind: 'check', what: first.type });
    else if (labelFor(first)) mark(labelFor(first), { kind: 'click', what: first.type });
  }

  const roleGroups = new Map();
  for (const el of document.querySelectorAll('[role="radio"], [role="checkbox"], [role="option"]')) {
    if (!shown(el) || el.getAttribute('aria-disabled') === 'true') continue;
    const group = el.closest('[role="radiogroup"], [role="listbox"], [role="group"]') || el.parentElement;
    if (!roleGroups.has(group)) roleGroups.set(group, []);
    roleGroups.get(group).push(el);
  }
  for (const items of roleGroups.values()) {
    const picked = items.some(el => el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-selected') === 'true');
    if (!picked) mark(items[0], { kind: 'click', what: items[0].getAttribute('role') });
  }

  const sample = { email: testEmail || 'qa.agent@example.com', number: '5', tel: '5551234567', url: 'https://example.com', date: '2025-01-15' };
  const fields = 'textarea, input:not([type]), input[type="text"], input[type="email"], input[type="number"], input[type="tel"], input[type="url"], input[type="search"], input[type="date"]';
  for (const input of document.querySelectorAll(fields)) {
    if (!shown(input) || !usable(input) || input.value) continue;
    const value = sample[input.type] || (input.tagName === 'TEXTAREA' ? 'Automated QA answer for this question.' : 'QA answer');
    mark(input, { kind: 'fill', value, what: input.type || 'text' });
  }

  for (const select of document.querySelectorAll('select')) {
    if (!shown(select) || select.disabled || select.selectedIndex > 0) continue;
    const option = [...select.options].find((o, i) => i > 0 && !o.disabled && o.value !== '');
    if (option) mark(select, { kind: 'select', value: option.value, what: 'select' });
  }
  return actions;
}

function findNextButtonInPage({ next, submit }) {
  document.querySelectorAll('[data-qa-next]').forEach(e => e.removeAttribute('data-qa-next'));
  const nextRe = new RegExp(next, 'i');
  const submitRe = new RegExp(submit, 'i');
  const candidates = [...document.querySelectorAll('button, [role="button"], input[type="submit"], input[type="button"], a')]
    .filter(el => el.checkVisibility({ visibilityProperty: true }) && !el.disabled && el.getAttribute('aria-disabled') !== 'true')
    .map(el => ({ el, text: (el.innerText || el.value || el.getAttribute('aria-label') || '').trim() }));
  const pick = candidates.find(c => nextRe.test(c.text)) || candidates.find(c => submitRe.test(c.text));
  if (!pick) return null;
  pick.el.setAttribute('data-qa-next', '');
  return { text: pick.text, isSubmit: !nextRe.test(pick.text) };
}

async function answerQuestions(page, log, testEmail) {
  const actions = await page.evaluate(planAnswersInPage, testEmail);
  for (const a of actions) {
    const target = page.locator(`[data-qa-act="${a.n}"]`);
    try {
      if (a.kind === 'check') await target.check({ force: true, timeout: 3000 });
      else if (a.kind === 'click') await target.click({ timeout: 3000 });
      else if (a.kind === 'fill') await target.fill(a.value, { timeout: 3000 });
      else if (a.kind === 'select') await target.selectOption(a.value, { timeout: 3000 });
    } catch {
      await target.click({ force: true, timeout: 2000 }).catch(() => {});
    }
  }
  if (actions.length) {
    const counts = actions.reduce((m, a) => ({ ...m, [a.what]: (m[a.what] || 0) + 1 }), {});
    log(`Answered ${actions.length} question(s): ${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(', ')}`);
  }
}

const pageFingerprint = page => page.evaluate(() => `${location.href}|${document.body.innerText.slice(0, 4000)}`);

async function goToNextStep(page, opts, log) {
  let button;
  const custom = await customTarget(page, opts, 'next', 'Next button', log, 1500);
  if (custom) {
    button = { locator: custom, text: (await custom.innerText().catch(() => '')).trim() || opts.selectors.next, isSubmit: false };
  } else {
    const found = await page.evaluate(findNextButtonInPage, { next: NEXT_BUTTON.source, submit: SUBMIT_BUTTON.source });
    button = found && { ...found, locator: page.locator('[data-qa-next]') };
  }
  if (!button) {
    log('No Next / Continue / Submit button on this screen, so the survey walk ends here.');
    return false;
  }
  if (button.isSubmit && opts.stopBeforeSubmit) {
    log(`Reached the final "${button.text}" button. Not clicking it (enable "Click final Submit" under Advanced to include the thank-you screen).`);
    return false;
  }
  const before = await pageFingerprint(page);
  log(`Clicking "${button.text}"`);
  await button.locator.click({ timeout: 10000 });
  await settle(page);
  if ((await pageFingerprint(page)) === before) {
    log('The screen did not change after clicking. A required question may be unanswered, so the walk stops here.', 'warn');
    return false;
  }
  return true;
}

// Never follow links that end the session or change data while exploring.
const UNSAFE_LINK = /log\s?-?out|sign\s?-?out|delete|remove|unsubscribe|deactivate|cancel\s+(account|subscription)/i;

async function findClickTarget(page, text) {
  const exact = new RegExp(`^\\s*${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');
  for (const role of ['button', 'link', 'tab', 'menuitem', 'option']) {
    const hit = await firstVisible(page.getByRole(role, { name: exact }));
    if (hit) return hit;
  }
  return (await firstVisible(page.getByText(text, { exact: true }))) || firstVisible(page.getByText(text));
}

// "My steps": open a URL or click something by its text, capturing the screen after each step.
async function runSteps(page, opts, log, captureScreen) {
  for (const [n, step] of opts.steps.entries()) {
    if (opts.capturedCount() >= opts.maxSteps) {
      log(`Stopped at ${opts.maxSteps} screens (Max screens setting).`, 'warn');
      return;
    }
    if (step.type === 'open') {
      const url = new URL(step.value, page.url()).href;
      log(`Step ${n + 1}: opening ${url}`);
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    } else {
      log(`Step ${n + 1}: clicking "${step.value}"`);
      const target = await findClickTarget(page, step.value);
      if (!target) throw new Error(`Step ${n + 1}: nothing visible to click with the text "${step.value}"`);
      await target.click({ timeout: 10000 });
    }
    await settle(page);
    await captureScreen(step.type === 'open' ? `Open ${step.value}` : `Click “${step.value}”`);
  }
}

// "Explore links": breadth-first visit of same-site links, skipping logout and destructive ones.
async function exploreLinks(page, opts, log, captureScreen) {
  const key = u => { const x = new URL(u); return x.origin + x.pathname.replace(/\/$/, '') + x.search; };
  const origin = new URL(page.url()).origin;
  const seen = new Set([key(page.url())]);
  const queue = [];
  const collect = async () => {
    const links = await page.evaluate(() => [...document.querySelectorAll('a[href]')]
      .filter(a => a.checkVisibility())
      .map(a => ({ href: a.href, text: (a.innerText || a.getAttribute('aria-label') || '').trim().slice(0, 40) })));
    for (const link of links) {
      if (!/^https?:/.test(link.href) || new URL(link.href).origin !== origin) continue;
      if (UNSAFE_LINK.test(link.href) || UNSAFE_LINK.test(link.text)) continue;
      const k = key(link.href);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push(link);
    }
  };
  await collect();
  log(`Found ${queue.length} link(s) to explore`);
  while (queue.length && opts.capturedCount() < opts.maxSteps) {
    const link = queue.shift();
    log(`Opening ${link.text ? `"${link.text}"` : link.href}`);
    try {
      await page.goto(link.href, { waitUntil: 'domcontentloaded', timeout: 45000 });
    } catch (err) {
      log(`Could not open ${link.href}: ${err.message.split('\n')[0]}`, 'warn');
      continue;
    }
    await settle(page);
    if (await firstVisible(page.locator(PASSWORD_SEL))) {
      log(`${link.href} sent us back to a login page, so it was skipped`, 'warn');
      continue;
    }
    await captureScreen(link.text || new URL(page.url()).pathname);
    await collect();
  }
  if (queue.length) log(`Stopped at ${opts.maxSteps} screens (Max screens setting). ${queue.length} more link(s) were not visited.`, 'warn');
}

// "Walk forward": answer what is on screen, press Next/Continue, repeat (surveys, onboarding, wizards).
async function walkForward(page, opts, log, captureScreen, alreadyCaptured) {
  if (!alreadyCaptured) await captureScreen();
  for (;;) {
    await answerQuestions(page, log, opts.testEmail);
    if (!(await goToNextStep(page, opts, log))) return;
    if (opts.capturedCount() >= opts.maxSteps) {
      log(`Stopped at ${opts.maxSteps} screens (Max screens setting).`, 'warn');
      return;
    }
    await captureScreen();
  }
}

// A bad custom selector (e.g. an email that browser autofill typed into the selector box) must not break the
// run: report it and fall back to auto-detection.
async function validSelectors(page, selectors, log) {
  const clean = {};
  for (const [key, sel] of Object.entries(selectors || {})) {
    if (!sel) continue;
    try {
      await page.locator(sel).count();
      clean[key] = sel;
    } catch {
      log(`Ignoring the custom "${key}" selector "${sel}" because it is not valid CSS. Using auto-detect instead.`, 'warn');
    }
  }
  return clean;
}

// Streams the browser as JPEG frames (a few per second) so the UI can show the agent working live.
async function startScreencast(page, onFrame) {
  const cdp = await page.context().newCDPSession(page);
  let last = 0;
  cdp.on('Page.screencastFrame', ({ data, sessionId }) => {
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    const now = Date.now();
    if (now - last < 250) return;
    last = now;
    onFrame(data);
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: 1000, maxHeight: 1600 });
  return () => cdp.send('Page.stopScreencast').catch(() => {}).finally(() => cdp.detach().catch(() => {}));
}

// Hang each click's outcome (and any problem it revealed) on the screen where the click happened.
function attachInteractions(steps, interactions) {
  for (const it of interactions) {
    const step = steps[it.from - 1];
    if (!step) continue;
    (step.interactions ||= []).push({ element: it.element, outcome: it.outcome, to: it.to, problems: it.problems.map(p => p.category) });
    for (const p of it.problems) (step.problems ||= []).push({ ...p, element: it.element, box: it.box });
  }
}

async function runAgent(opts, outDir, log) {
  const browser = await chromium.launch({ headless: opts.headless });
  const mobile = opts.device === 'mobile';
  const context = await browser.newContext({
    viewport: { width: opts.viewportWidth, height: opts.viewportHeight || (mobile ? 844 : 900) },
    deviceScaleFactor: 1, // 1:1 with the Figma export, so screenshots and pixel diffs line up
    ignoreHTTPSErrors: true,
    ...(mobile && { isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent }),
  });
  const page = await context.newPage();
  const steps = [];
  opts = { ...opts, capturedCount: () => steps.length, selectors: await validSelectors(page, opts.selectors, log) };
  const stopScreencast = log.frame ? await startScreencast(page, log.frame).catch(() => null) : null;

  const captureScreen = async label => {
    const index = steps.length + 1;
    const modal = await findModal(page);
    const snap = await page.evaluate(captureInPage);
    if (modal) snap.modal = modal;
    await addRenderedFonts(page, snap);
    const screenshot = `live-${index}.png`;
    await page.screenshot({ path: path.join(outDir, screenshot), fullPage: true });
    const step = { index, label, screenshot, ...snap };
    steps.push(step);
    log(`${label || `Screen ${index}`}: captured ${snap.texts.length} text elements on ${snap.url}${modal ? ` (popup open: "${modal.label}")` : ''}`);
    // A quick comparison right away, so the live view can show the matching Figma frame next to the browser.
    const preview = opts.onScreen ? opts.onScreen(step) : {};
    log.shot?.({ index, screenshot, texts: snap.texts.length, url: snap.url, title: label || snap.title, ...preview });
    return step;
  };

  try {
    log(`Opening ${opts.testUrl}`);
    await page.goto(opts.testUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await settle(page);

    const signsIn = Boolean(opts.email || opts.password);
    let onCapturedScreen = false;
    if (opts.checkLogin || !signsIn) {
      log.stage?.('login');
      const looksLikeLogin = await firstVisible(page.locator(PASSWORD_SEL)) || await firstVisible(page.getByLabel(/e-?mail|password/i));
      await captureScreen(looksLikeLogin ? 'Login screen' : 'Start page');
      onCapturedScreen = true;
    }
    if (signsIn) {
      await login(page, opts, log);
      onCapturedScreen = false;
    }
    if (opts.afterLoginUrl) {
      log(`Opening ${opts.afterLoginUrl}`);
      await page.goto(opts.afterLoginUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await settle(page);
      onCapturedScreen = false;
    }

    log.stage?.('screens');
    if (opts.flow === 'crawl') {
      const interactions = await crawlEverything(page, {
        opts, log, captureScreen,
        capturedCount: () => steps.length,
        startStep: onCapturedScreen ? steps[steps.length - 1] : null,
        answerQuestions,
        isLoginPage: async p => Boolean(await firstVisible(p.locator(PASSWORD_SEL))),
      });
      attachInteractions(steps, interactions);
    } else if (opts.flow === 'walk') {
      await walkForward(page, opts, log, captureScreen, onCapturedScreen);
    } else {
      if (!onCapturedScreen) await captureScreen(signsIn ? 'After login' : undefined);
      if (opts.flow === 'explore') await exploreLinks(page, opts, log, captureScreen);
      if (opts.flow === 'steps') await runSteps(page, opts, log, captureScreen);
    }
    return steps;
  } catch (err) {
    await page.screenshot({ path: path.join(outDir, 'error.png'), fullPage: true }).catch(() => {});
    // Keep what was already captured (e.g. the login screen) rather than losing the whole run.
    if (steps.length) {
      log(`Stopped early: ${err.message}. The report covers the ${steps.length} screen(s) captured before that.`, 'warn');
      steps.stoppedEarly = err.message;
      return steps;
    }
    err.screenshot = 'error.png';
    throw err;
  } finally {
    await stopScreencast?.();
    await browser.close();
  }
}

// login and validSelectors are also used by the setup wizard's "Try login" preview (server.js).
module.exports = { runAgent, login, validSelectors };

// "Click everything": visits each page of the app, clicks every safe button, tab and menu item on it, and captures
// each new page, dialog or panel that appears. Along the way it records what QA would otherwise find by hand:
// broken links, server errors, JavaScript errors and buttons that do nothing.

const { findModal, testModalClose } = require('./modal');

// Never clicked: anything that ends the session, deletes data or spends money.
const UNSAFE = /\b(delete|remove|log\s?-?out|sign\s?-?out|unsubscribe|deactivate|disable|revoke|archive|reset|pay|purchase|buy|checkout|place\s+order|cancel\s+(account|subscription|plan)|close\s+account|destroy|terminate)\b/i;

// Runs in the page: lists links and clickable elements, and tags each clickable so it can be found again after a reload.
function discoverInPage({ unsafe, allowSubmit }) {
  const re = new RegExp(unsafe, 'i');
  const sx = window.scrollX, sy = window.scrollY;
  const nameOf = el => (el.getAttribute('aria-label') || el.innerText || el.value || el.title || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const out = { links: [], clicks: [] };
  const seen = new Map();
  document.querySelectorAll('[data-qa-click]').forEach(e => e.removeAttribute('data-qa-click'));
  const selector = 'a[href], button, [role="button"], [role="tab"], [role="menuitem"], [role="link"], input[type="button"], input[type="submit"]';
  for (const el of document.querySelectorAll(selector)) {
    if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue;
    const name = nameOf(el);
    if (!name || re.test(name)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const box = { x: r.left + sx, y: r.top + sy, w: r.width, h: r.height };

    // Already-selected tabs and "you are here" menu items can't show anything new.
    if (el.getAttribute('aria-selected') === 'true' || (el.hasAttribute('aria-current') && el.getAttribute('aria-current') !== 'false')) continue;

    const href = el.tagName === 'A' ? el.href : '';
    if (href) {
      if (!/^(https?|javascript):/.test(href)) continue; // mailto:, tel:…
      const samePage = href.split('#')[0] === location.href.split('#')[0];
      if (samePage && !href.includes('#')) continue; // a link to the page we are on
      if (/^https?:/.test(href) && !samePage) {
        if (!re.test(href) && !el.hasAttribute('download')) out.links.push({ href, name, box, external: new URL(href).origin !== location.origin });
        continue;
      }
    }

    const isSubmit = el.type === 'submit' && Boolean(el.form);
    if (isSubmit && !allowSubmit) continue;
    const key = `${el.tagName}|${name}`;
    const nth = seen.get(key) || 0;
    seen.set(key, nth + 1);
    el.setAttribute('data-qa-click', out.clicks.length);
    out.clicks.push({ key, nth, name, box, isSubmit });
  }
  return out;
}

async function quickSettle(page) {
  await page.waitForLoadState('domcontentloaded').catch(() => {});
  await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(400);
}

// Every popup should close with Esc and with its own close button.
async function modalCloseProblems(page, opener, modal) {
  const result = await testModalClose(page);
  const box = modal.box;
  if (result.closedBy === 'Esc' || result.closedBy === 'gone') return [];
  if (result.closedBy === 'button') {
    return [{ category: 'Modal close', severity: 'low', actual: 'Esc does nothing', box, detail: `The popup “${modal.label}” (opened by “${opener}”) closes with its “${result.button}” button but not with the Esc key` }];
  }
  return [{
    category: 'Modal close', severity: 'medium', actual: 'cannot close', box,
    detail: result.button
      ? `The popup “${modal.label}” (opened by “${opener}”) did not close with Esc or with its “${result.button}” button`
      : `The popup “${modal.label}” (opened by “${opener}”) has no close button and does not close with Esc`,
  }];
}

async function crawlEverything(page, ctx) {
  const { opts, log, captureScreen, answerQuestions, isLoginPage } = ctx;
  const checkModals = !opts.checks?.length || opts.checks.includes('modal');
  ctx = { ...ctx };
  const origin = new URL(page.url()).origin;
  const pageKey = u => { const x = new URL(u); return x.origin + x.pathname.replace(/\/$/, '') + x.search; };
  const queue = [page.url()];
  const queued = new Set([pageKey(page.url())]);
  const sources = new Map(); // url -> where we found the link, for broken-link reports
  const seenStates = new Set();
  const navDone = new Set(); // buttons that navigate (menus, headers) are clicked once, not on every page
  const interactions = [];
  let clicks = 0;
  const quiet = () => {};
  const budgetLeft = () => ctx.capturedCount() < opts.maxSteps && clicks < opts.maxClicks;

  // Collect network failures, JS errors and new tabs that happen during one action.
  let bucket = null;
  const fresh = () => ({ http: [], js: [], requests: 0, popup: null });
  page.on('request', r => { if (bucket && ['xhr', 'fetch'].includes(r.resourceType())) bucket.requests++; });
  page.on('response', r => {
    if (!bucket || r.status() < 400) return;
    const req = r.request();
    if (!['xhr', 'fetch', 'document'].includes(req.resourceType()) || new URL(r.url()).origin !== origin) return;
    bucket.http.push({ status: r.status(), what: `${req.method()} ${new URL(r.url()).pathname}` });
  });
  page.on('pageerror', e => bucket?.js.push(e.message.split('\n')[0].slice(0, 160)));
  const onPopup = async p => {
    if (bucket) bucket.popup = p.url();
    await p.close().catch(() => {});
  };
  page.context().on('page', onPopup);

  const fingerprint = () => page.evaluate(() => `${location.href.split('#')[0]}|${document.body.innerText.replace(/\s+/g, ' ').slice(0, 6000)}`);
  const open = async url => {
    bucket = fresh();
    let status;
    try {
      status = (await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }))?.status() || 200;
    } catch (err) {
      status = err.message.split('\n')[0];
    }
    await quickSettle(page);
    const result = { status, ...bucket };
    bucket = null;
    return result;
  };
  const enqueue = (url, from) => {
    const k = pageKey(url);
    if (queued.has(k) || new URL(url).origin !== origin) return;
    queued.add(k);
    queue.push(url);
    sources.set(url, from);
  };

  try {
    while (queue.length && budgetLeft()) {
      const url = queue.shift();
      if (pageKey(url) !== pageKey(page.url())) {
        const visit = await open(url);
        if (typeof visit.status !== 'number' || visit.status >= 400) {
          const src = sources.get(url);
          if (src) {
            interactions.push({
              from: src.step, element: src.name, box: src.box, outcome: `Broken link: ${new URL(url).pathname} → ${visit.status}`,
              problems: [{ category: 'Broken link', severity: 'high', actual: String(visit.status), detail: `Link “${src.name}” goes to ${new URL(url).pathname}, which returns ${visit.status}` }],
            });
            log(`Broken link “${src.name}”: ${url} returned ${visit.status}`, 'warn');
          }
          continue;
        }
        if (await isLoginPage(page)) {
          log(`${url} sent us back to a login page, so it was skipped`, 'warn');
          continue;
        }
      }

      const baseFp = await fingerprint();
      if (seenStates.has(baseFp)) continue;
      seenStates.add(baseFp);
      // The start page may already be captured (e.g. the login screen when there is no login).
      const reuse = ctx.startStep && pageKey(ctx.startStep.url) === pageKey(page.url());
      const base = reuse ? ctx.startStep : await captureScreen(sources.get(url)?.name || (await page.title()) || new URL(page.url()).pathname);
      ctx.startStep = null;
      if (!budgetLeft()) break;

      const found = await page.evaluate(discoverInPage, { unsafe: UNSAFE.source, allowSubmit: opts.allowSubmit });
      for (const link of found.links) if (!link.external) enqueue(link.href, { step: base.index, name: link.name, box: link.box });
      const todo = found.clicks.filter(c => !navDone.has(c.key));
      if (todo.length) log(`${base.label}: ${todo.length} button(s) to try, ${found.links.length} link(s) found`);

      for (const item of todo) {
        if (!budgetLeft()) break;
        if ((await fingerprint()) !== baseFp) await open(url); // undo whatever the previous click opened
        if (opts.fillForms) await answerQuestions(page, quiet, opts.testEmail);
        const again = await page.evaluate(discoverInPage, { unsafe: UNSAFE.source, allowSubmit: opts.allowSubmit });
        const idx = again.clicks.findIndex(c => c.key === item.key && c.nth === item.nth);
        if (idx < 0) continue;

        clicks++;
        const beforeUrl = page.url();
        const beforeFp = await fingerprint();
        bucket = fresh();
        let clickError = null;
        try {
          await page.locator(`[data-qa-click="${idx}"]`).click({ timeout: 5000 });
        } catch (err) {
          clickError = err.message.split('\n')[0].slice(0, 100);
        }
        await quickSettle(page);
        const b = bucket;
        bucket = null;

        const record = { from: base.index, element: item.name, box: item.box, problems: [] };
        const afterUrl = page.url();
        if (clickError) {
          record.outcome = `Could not click: ${clickError}`;
        } else if (b.popup) {
          record.outcome = `Opened a new tab: ${b.popup}`;
          if (/^https?:/.test(b.popup)) enqueue(b.popup, { step: base.index, name: item.name, box: item.box });
        } else if (pageKey(afterUrl) !== pageKey(beforeUrl)) {
          record.outcome = `Opened ${new URL(afterUrl).pathname}`;
          navDone.add(item.key);
          enqueue(afterUrl, { step: base.index, name: item.name, box: item.box });
        } else {
          const afterFp = await fingerprint();
          if (afterFp !== beforeFp) {
            const modal = await findModal(page);
            if (!seenStates.has(afterFp) && ctx.capturedCount() < opts.maxSteps) {
              seenStates.add(afterFp);
              const shot = await captureScreen(modal ? `${base.label} → popup “${item.name}”` : `${base.label} → “${item.name}”`);
              record.to = shot.index;
            }
            if (modal) {
              log(`Popup opened by “${item.name}”: "${modal.label}"`);
              if (checkModals) record.problems.push(...(await modalCloseProblems(page, item.name, modal)));
            }
            const what = modal ? 'Opened a popup' : 'Showed new content';
            record.outcome = record.to ? `${what} (screen ${record.to})` : what;
          } else {
            record.outcome = 'Nothing visible happened';
            if (!b.requests && !b.http.length && !b.js.length) {
              record.problems.push({ category: 'No response', severity: 'low', actual: 'no change', detail: `Clicking “${item.name}” did not change anything on the page` });
            }
          }
        }
        for (const h of b.http) {
          const server = h.status >= 500;
          record.problems.push({
            category: server ? 'Server error' : 'Request failed', severity: server ? 'high' : 'medium', actual: String(h.status),
            detail: `Clicking “${item.name}” called ${h.what}, which failed with ${h.status}`,
          });
        }
        for (const message of b.js) {
          record.problems.push({ category: 'JavaScript error', severity: 'medium', actual: 'error', detail: `Clicking “${item.name}” threw: ${message}` });
        }
        interactions.push(record);
        const serious = record.problems.some(p => p.severity !== 'low');
        log(`Clicked “${item.name}”: ${record.outcome}${record.problems.length ? ` (${record.problems.map(p => p.category).join(', ')})` : ''}`, serious ? 'warn' : 'info');
      }
    }
  } finally {
    page.context().off('page', onPopup);
  }

  if (!budgetLeft()) log(`Stopped at the limit (${opts.maxSteps} screens / ${opts.maxClicks} clicks). Raise it under Advanced settings to go further.`, 'warn');
  log(`Clicked ${clicks} element(s) across ${ctx.capturedCount()} screen(s)`, 'success');
  return interactions;
}

module.exports = { crawlEverything };

// Popups (modals / dialogs): find the one that is open, tag its box for the capture, and test that it closes.

// Runs in the page. Tags the open popup's visible box with data-qa-modal and returns what it found, or null.
function markModalInPage() {
  document.querySelectorAll('[data-qa-modal]').forEach(e => e.removeAttribute('data-qa-modal'));
  const vw = window.innerWidth, vh = window.innerHeight;
  const shown = el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const rect = el => el.getBoundingClientRect();
  const area = r => r.width * r.height;
  const fullScreen = r => r.width >= vw * 0.95 && r.height >= vh * 0.9;
  const alphaOf = css => { const m = /rgba?\([^)]*?,\s*[^,]+,\s*[^,]+(?:,\s*([\d.]+))?\)/.exec(css); return m ? (m[1] == null ? 1 : Number(m[1])) : 0; };

  // Libraries often put role="dialog" on a full-screen wrapper or backdrop; the popup card is its biggest smaller child.
  const cardOf = el => {
    for (let i = 0; i < 6 && fullScreen(rect(el)); i++) {
      const kids = [...el.children].filter(k => shown(k) && area(rect(k)) > 0);
      if (!kids.length) break;
      el = kids.reduce((a, b) => (area(rect(b)) > area(rect(a)) ? b : a));
    }
    return el;
  };
  const usable = el => {
    const r = rect(el);
    return r.width >= 120 && r.height >= 60 && !fullScreen(r) && (el.innerText || '').trim();
  };

  let how = 'role';
  let found = [...document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"]')]
    .filter(shown).map(cardOf).filter(usable);

  if (!found.length) {
    // Custom popups without ARIA: a fixed layer with a dimmed backdrop, or a fixed centred card with a shadow.
    how = 'layout';
    for (const el of document.body.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      if (cs.position !== 'fixed' || !shown(el)) continue;
      const r = rect(el);
      let card = null;
      if (fullScreen(r)) {
        const a = alphaOf(cs.backgroundColor);
        if ((a > 0.05 && a < 0.95) || cs.backdropFilter !== 'none') card = cardOf(el);
      } else if (cs.boxShadow !== 'none' && Number(cs.zIndex) >= 1) {
        card = el;
      }
      if (!card || !usable(card)) continue;
      const c = rect(card);
      if (Math.abs(c.left + c.width / 2 - vw / 2) > vw * 0.12) continue; // chat widgets, toasts in a corner
      found.push(card);
    }
  }
  if (!found.length) return null;

  // The popup on top: the last one in the page (portals are appended to <body>).
  const el = found[found.length - 1];
  el.setAttribute('data-qa-modal', '');
  const r = rect(el);
  const cs = getComputedStyle(el);
  const heading = el.querySelector('h1, h2, h3, h4, [role="heading"], [class*="title" i]');
  const label = (el.getAttribute('aria-label') || heading?.innerText || el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return {
    how,
    label,
    tag: el.tagName.toLowerCase(),
    radius: parseFloat(cs.borderTopLeftRadius) || 0,
    box: { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height },
  };
}

// Runs in the page: tags the popup's close control (X, Close, Cancel, Got it…) with data-qa-close.
function markCloseButtonInPage() {
  const modal = document.querySelector('[data-qa-modal]');
  if (!modal) return null;
  const CLOSE = /^(close|dismiss|cancel|not now|no,? thanks|got it|ok(ay)?|done|×|✕|✖|x)$/i;
  const nameOf = el => (el.getAttribute('aria-label') || el.title || el.innerText || el.value || '').replace(/\s+/g, ' ').trim();
  const all = [...modal.querySelectorAll('button, [role="button"], a, input[type="button"]')].filter(el => el.checkVisibility());
  const hit = all.find(el => CLOSE.test(nameOf(el)))
    || all.find(el => /close|dismiss/i.test(`${el.className} ${el.getAttribute('aria-label') || ''} ${el.dataset.dismiss || el.dataset.bsDismiss || ''}`));
  if (!hit) return null;
  hit.setAttribute('data-qa-close', '');
  return nameOf(hit) || 'close icon';
}

const findModal = page => page.evaluate(markModalInPage).catch(() => null);

// Esc first (what users expect), then the popup's own close button. Returns how it closed, or null.
async function testModalClose(page) {
  const before = await findModal(page);
  if (!before) return { closedBy: 'gone' };
  const stillOpen = async () => {
    await page.waitForTimeout(500);
    const now = await findModal(page);
    return Boolean(now && now.label === before.label);
  };
  await page.keyboard.press('Escape').catch(() => {});
  if (!(await stillOpen())) return { closedBy: 'Esc' };
  await findModal(page);
  const button = await page.evaluate(markCloseButtonInPage).catch(() => null);
  if (button) {
    await page.locator('[data-qa-close]').first().click({ timeout: 3000 }).catch(() => {});
    if (!(await stillOpen())) return { closedBy: 'button', button, escFailed: true };
  }
  return { closedBy: null, button, escFailed: true };
}

module.exports = { markModalInPage, findModal, testModalClose };

// Matches Figma text layers to live elements and lists every style, spacing and content difference.
const TOL = { fontSize: 0.5, lineHeight: 1, letterSpacing: 0.2, spacing: 2, inset: 2, size: 2, color: 10, radius: 1, align: 4 };
const MIN_TEXT_SIMILARITY = 0.6;
const MIN_FRAME_COVERAGE = 0.25;

// What the user can switch on or off ("What to check" in the setup form). Every issue category belongs to one.
const CHECK_GROUPS = {
  fontSize: ['Font size'],
  fontFamily: ['Font family', 'Font not loaded'],
  modal: ['Modal width', 'Modal height', 'Modal corner radius', 'Modal close'],
  fontStyle: ['Font weight', 'Line height', 'Letter spacing'],
  color: ['Text color', 'Button color', 'Background'],
  layout: ['Spacing', 'Gap', 'Alignment', 'Padding (top)', 'Padding (left)', 'Width', 'Height', 'Corner radius'],
  content: ['Text content', 'Text case', 'Missing on live', 'Not in Figma'],
  behaviour: ['Broken link', 'Server error', 'Request failed', 'JavaScript error', 'No response'],
};
const ALL_CHECKS = Object.keys(CHECK_GROUPS);
const GROUP_OF = Object.fromEntries(Object.entries(CHECK_GROUPS).flatMap(([g, cats]) => cats.map(c => [c, g])));
const normalizeChecks = checks => {
  const list = (Array.isArray(checks) ? checks : []).filter(c => ALL_CHECKS.includes(c));
  return list.length ? list : ALL_CHECKS;
};
// Counts checks only for the groups that are switched on, so the score reflects what was tested.
const makeTally = checks => {
  const on = new Set(checks);
  return { checks: 0, on: g => on.has(g), count(g, n = 1) { if (on.has(g)) this.checks += n; } };
};

const norm = s => (s || '').toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
const r1 = n => Math.round(n * 10) / 10;
const pxStr = n => (n == null ? 'normal' : `${r1(n)}px`);
const snippet = s => (s.length > 40 ? `${s.slice(0, 40)}…` : s).replace(/\s+/g, ' ');

function bigrams(s) {
  const m = new Map();
  for (let i = 0; i < s.length - 1; i++) {
    const g = s.slice(i, i + 2);
    m.set(g, (m.get(g) || 0) + 1);
  }
  return m;
}

function similarity(a, b) {
  if (a.n === b.n) return 1;
  if (a.n.length < 2 || b.n.length < 2) return 0;
  let shared = 0;
  for (const [g, n] of a.grams) shared += Math.min(n, b.grams.get(g) || 0);
  return (2 * shared) / (a.n.length + b.n.length - 2);
}

const prep = items => items.map(t => ({ ...t, n: norm(t.text), grams: bigrams(norm(t.text)) }));

const hex = c => (c ? `#${[c.r, c.g, c.b].map(v => v.toString(16).padStart(2, '0')).join('')}${c.a < 1 ? ` @ ${Math.round(c.a * 100)}%` : ''}` : 'none');
const colorsDiffer = (a, b) => Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b)) > TOL.color || Math.abs(a.a - b.a) > 0.1;
const nearWhite = c => c.r > 245 && c.g > 245 && c.b > 245;

const familyKey = s => norm(s).replace(/["']/g, '').replace(/[\s_-]+/g, '');
const firstFamily = stack => (stack || '').split(',')[0].replace(/["']/g, '').trim();
const sameFamily = (a, b) => {
  const x = familyKey(a), y = familyKey(b);
  return Boolean(x && y) && (x.startsWith(y) || y.startsWith(x));
};

// Mobile mock-ups carry an OS status bar ("9:41") that never exists in the web page.
const isStatusBar = t => t.box.y < 60 && /^\d{1,2}:\d{2}$/.test(t.text.trim());

function matchTexts(frame, step, figmaTexts, liveTexts) {
  const pairs = [];
  for (const f of figmaTexts) {
    for (const l of liveTexts) {
      const sim = similarity(f, l);
      if (sim < MIN_TEXT_SIMILARITY) continue;
      const dx = Math.abs(f.box.x / frame.width - l.box.x / step.pageSize.w);
      const dy = Math.abs(f.box.y / frame.height - l.box.y / step.pageSize.h);
      pairs.push({ f, l, sim, score: sim - 0.25 * (dx + dy) });
    }
  }
  pairs.sort((a, b) => b.score - a.score);
  const usedF = new Set(), usedL = new Set(), matches = [];
  for (const p of pairs) {
    if (usedF.has(p.f.id) || usedL.has(p.l.id)) continue;
    usedF.add(p.f.id);
    usedL.add(p.l.id);
    matches.push(p);
  }
  return matches;
}

// Second pass for reworded text: an unmatched Figma layer and an unmatched live element sitting
// where the nearest matched neighbour predicts, with a similar font size, are the same element.
function matchByPosition(figma, live, matches) {
  if (!matches.length) return [];
  const usedF = new Set(matches.map(m => m.f.id));
  const usedL = new Set(matches.map(m => m.l.id));
  const extra = [];
  for (const f of figma) {
    if (usedF.has(f.id)) continue;
    const anchor = matches.reduce((a, m) => (Math.abs(m.f.box.y - f.box.y) < Math.abs(a.f.box.y - f.box.y) ? m : a));
    const px = f.box.x + (anchor.l.box.x - anchor.f.box.x);
    const py = f.box.y + (anchor.l.box.y - anchor.f.box.y);
    let best = null, bestDist = Infinity;
    for (const l of live) {
      if (usedL.has(l.id) || Math.abs(l.fontSize - f.fontSize) > 2) continue;
      const dx = Math.abs(l.box.x - px), dy = Math.abs(l.box.y - py);
      if (dx <= 40 && dy <= 12 && dx + dy < bestDist) { best = l; bestDist = dx + dy; }
    }
    if (!best) continue;
    usedF.add(f.id);
    usedL.add(best.id);
    extra.push({ f, l: best, sim: similarity(f, best), byPosition: true });
  }
  return extra;
}

function pickFrame(frames, step, viewportWidth) {
  const live = prep(step.texts);
  let best = null;
  for (const frame of frames) {
    const figma = prep(frame.texts.filter(t => !isStatusBar(t)));
    if (!figma.length) continue;
    const matches = matchTexts(frame, step, figma, live);
    const strong = matches.filter(m => m.sim >= 0.85).length;
    const coverage = strong / figma.length;
    let score = (2 * strong) / (figma.length + live.length);
    if (Math.abs(frame.width - viewportWidth) > 50) score *= 0.5;
    if (!best || score > best.score) best = { frame, figma, live, matches, coverage, score };
  }
  return best;
}

function textIssues({ f, l }, tally) {
  const issues = [];
  if (f.fontFamily) tally.count('fontFamily');
  if (f.fontSize && l.fontSize) tally.count('fontSize');
  tally.count('fontStyle', [f.fontWeight, f.lineHeight != null, true].filter(Boolean).length);
  if (f.color && l.color) tally.count('color');
  tally.count('content');
  const add = (severity, category, expected, actual, note) => { if (tally.on(GROUP_OF[category])) issues.push({ severity, category, expected, actual, note }); };

  // What the user sees is the rendered font; the declared one explains why it differs.
  const declared = firstFamily(l.fontFamily);
  const rendered = l.renderedFont;
  if (f.fontFamily && !(rendered ? sameFamily(f.fontFamily, rendered) : sameFamily(f.fontFamily, declared))) {
    if (sameFamily(f.fontFamily, declared)) {
      add('high', 'Font not loaded', f.fontFamily, `${rendered} (fallback)`, `CSS asks for "${declared}" but the browser painted ${rendered}. The web font file is missing or failed to load.`);
    } else {
      add('high', 'Font family', f.fontFamily, rendered && !sameFamily(rendered, declared) ? `${declared} (renders as ${rendered})` : declared);
    }
  }
  if (f.fontSize && l.fontSize && Math.abs(f.fontSize - l.fontSize) > TOL.fontSize) add('high', 'Font size', pxStr(f.fontSize), pxStr(l.fontSize));
  if (f.fontWeight && Number(l.fontWeight) !== f.fontWeight) add('medium', 'Font weight', String(f.fontWeight), String(l.fontWeight));
  if (f.lineHeight != null && (l.lineHeight == null || Math.abs(f.lineHeight - l.lineHeight) > TOL.lineHeight)) {
    add('medium', 'Line height', pxStr(f.lineHeight), pxStr(l.lineHeight));
  }
  if (Math.abs((f.letterSpacing || 0) - (l.letterSpacing || 0)) > TOL.letterSpacing) add('low', 'Letter spacing', pxStr(f.letterSpacing), pxStr(l.letterSpacing));
  if (f.color && l.color && colorsDiffer(f.color, l.color)) add('medium', 'Text color', hex(f.color), hex(l.color));

  const figmaText = f.text.replace(/\s+/g, ' ').trim();
  const liveText = l.text.replace(/\s+/g, ' ').trim();
  if (f.n !== l.n) add('high', 'Text content', figmaText, liveText);
  else if (figmaText !== liveText) add('low', 'Text case', figmaText, liveText);

  if (issues.length && f.mixedStyles) {
    for (const i of issues) i.note = [i.note, 'This Figma layer mixes several styles; only its base style is compared.'].filter(Boolean).join(' ');
  }
  return issues;
}

// Vertical gap between each text and the nearest matched text below it, in Figma vs live.
function spacingIssues(matches, tally) {
  const issues = [];
  const fixedHeight = t => t.autoResize === 'NONE' || t.autoResize === 'TRUNCATE';
  for (const a of matches) {
    if (fixedHeight(a.f)) continue;
    const aBottom = a.f.box.y + a.f.box.h;
    let below = null;
    for (const b of matches) {
      if (b === a || fixedHeight(b.f) || b.f.box.y < aBottom - 1) continue;
      const overlap = Math.min(a.f.box.x + a.f.box.w, b.f.box.x + b.f.box.w) - Math.max(a.f.box.x, b.f.box.x);
      if (overlap <= 0) continue;
      if (!below || b.f.box.y < below.f.box.y) below = b;
    }
    if (!below) continue;
    tally.count('layout');
    const figmaGap = below.f.box.y - aBottom;
    const liveGap = below.l.box.y - (a.l.box.y + a.l.box.h);
    if (Math.abs(figmaGap - liveGap) > TOL.spacing) {
      issues.push({
        severity: 'medium',
        category: 'Spacing',
        element: `"${snippet(a.f.text)}" → "${snippet(below.f.text)}"`,
        expected: pxStr(figmaGap),
        actual: pxStr(liveGap),
        note: 'Vertical gap between these two elements.',
        figmaBox: { x: a.f.box.x, y: aBottom, w: a.f.box.w, h: Math.max(figmaGap, 2) },
        liveBox: { x: a.l.box.x, y: a.l.box.y + a.l.box.h, w: a.l.box.w, h: Math.max(liveGap, 2) },
      });
    }
  }
  return issues;
}

// Horizontal position of each element. A shift of the whole screen (e.g. a centred layout at another width) is
// measured as the median offset and ignored, so only elements that moved on their own are reported.
const anchorX = (box, align) => (align === 'CENTER' ? box.x + box.w / 2 : align === 'RIGHT' ? box.x + box.w : box.x);

function alignmentIssues(matches, tally) {
  if (matches.length < 3) return { issues: [], shift: 0 };
  const offsets = matches.map(m => {
    const align = m.f.autoResize === 'WIDTH_AND_HEIGHT' || !['CENTER', 'RIGHT'].includes(m.f.align) ? 'LEFT' : m.f.align;
    return { m, align, d: anchorX(m.l.box, align) - anchorX(m.f.box, align) };
  });
  const sorted = offsets.map(o => o.d).sort((a, b) => a - b);
  const shift = sorted[Math.floor(sorted.length / 2)];
  const issues = [];
  for (const { m, align, d } of offsets) {
    tally.count('layout');
    if (Math.abs(d - shift) <= TOL.align) continue;
    const edge = { LEFT: 'left edge', CENTER: 'centre', RIGHT: 'right edge' }[align];
    issues.push({
      severity: 'medium', category: 'Alignment', element: `"${snippet(m.f.text)}"`, layer: m.f.name, selector: m.l.selector,
      expected: pxStr(anchorX(m.f.box, align)), actual: pxStr(anchorX(m.l.box, align) - shift),
      note: `Compares the ${edge} with the rest of the screen.`, figmaBox: m.f.box, liveBox: m.l.box,
    });
  }
  return { issues, shift };
}

// Finds the live element that plays the role of each Figma container (card, button, input…)
// and compares its size, inner offset, gap, corner radius and background.
function containerIssues(frame, matches, step, tally, shift = 0) {
  const issues = [];
  const used = new Set();
  const byId = new Map(step.containers.map(c => [c.id, c]));

  for (const box of [...frame.boxes].reverse()) {
    if (box.box.w < 1 || box.box.h < 1) continue;
    if (box.box.w >= frame.width - 1 && box.box.h >= frame.height - 1) continue;
    const inside = matches.filter(m => m.f.ancestors.includes(box.id));
    if (!inside.length) continue;

    const chains = inside.map(m => m.l.chain);
    const lcaIndex = chains[0].findIndex(id => chains.every(c => c.includes(id)));
    if (lcaIndex < 0) continue;
    let live = null, bestScore = Infinity;
    for (const id of chains[0].slice(lcaIndex, lcaIndex + 6)) {
      const c = byId.get(id);
      const dw = Math.abs(c.box.w - box.box.w) / box.box.w;
      const dh = Math.abs(c.box.h - box.box.h) / box.box.h;
      if (dw <= 0.25 && dh <= 0.25 && dw + dh < bestScore) { live = c; bestScore = dw + dh; }
    }
    if (!live || used.has(live.id)) continue;
    used.add(live.id);
    tally.count('layout', 5); // height, width, top inset, radius, position
    const dx = live.box.x - box.box.x - shift;
    if (Math.abs(dx) > TOL.align && Math.abs(live.box.w - box.box.w) <= TOL.size * 2) {
      issues.push({ severity: 'medium', category: 'Alignment', element: `${box.name} (${live.tag})`, expected: pxStr(box.box.x), actual: pxStr(live.box.x - shift), note: 'Left edge compared with the rest of the screen.', figmaBox: box.box, liveBox: live.box });
    }

    const element = `${box.name} (${live.tag})`;
    const add = (severity, category, expected, actual, note) =>
      issues.push({ severity, category, element, expected, actual, note, figmaBox: box.box, liveBox: live.box });

    if (Math.abs(live.box.h - box.box.h) > TOL.size) add('medium', 'Height', pxStr(box.box.h), pxStr(live.box.h));
    if (Math.abs(live.box.w - box.box.w) > TOL.size) add('medium', 'Width', pxStr(box.box.w), pxStr(live.box.w));

    const top = inside.reduce((t, m) => (m.f.box.y < t.f.box.y ? m : t));
    const figmaTop = top.f.box.y - box.box.y, liveTop = top.l.box.y - live.box.y;
    if (Math.abs(figmaTop - liveTop) > TOL.inset) add('medium', 'Padding (top)', pxStr(figmaTop), pxStr(liveTop), `Offset of "${snippet(top.f.text)}" from the top edge.`);

    const leftAligned = inside.filter(m => m.f.align === 'LEFT' || m.f.autoResize === 'WIDTH_AND_HEIGHT');
    if (leftAligned.length) {
      tally.count('layout');
      const left = leftAligned.reduce((t, m) => (m.f.box.x < t.f.box.x ? m : t));
      const figmaLeft = left.f.box.x - box.box.x, liveLeft = left.l.box.x - live.box.x;
      if (Math.abs(figmaLeft - liveLeft) > TOL.inset) add('medium', 'Padding (left)', pxStr(figmaLeft), pxStr(liveLeft), `Offset of "${snippet(left.f.text)}" from the left edge.`);
    }

    if (box.layout && !box.spaceBetween && /flex|grid/.test(live.display)) {
      const liveGap = box.layout === 'VERTICAL' ? live.rowGap : live.columnGap;
      if (liveGap != null) tally.count('layout');
      if (liveGap != null && Math.abs(liveGap - box.gap) > TOL.spacing) add('medium', 'Gap', pxStr(box.gap), pxStr(liveGap), `Auto-layout ${box.layout.toLowerCase()} gap.`);
    }
    if (Math.abs(box.radius - live.radius) > TOL.radius) add('low', 'Corner radius', pxStr(box.radius), pxStr(live.radius));
    if (box.background && !(live.background == null && nearWhite(box.background))) {
      tally.count('color');
      const isButton = /button|btn|cta/i.test(box.name) || ['button', 'a', 'input'].includes(live.tag) || live.role === 'button';
      if (!live.background || colorsDiffer(box.background, live.background)) add('medium', isButton ? 'Button color' : 'Background', hex(box.background), hex(live.background));
    }
  }
  return issues;
}

// The Figma box that plays the popup: the outermost container holding all its texts that is not the whole
// screen, or the frame itself when the frame is just the popup.
function figmaModalBox(frame, modalMatches, viewportWidth) {
  if (!modalMatches.length) return null;
  const lists = modalMatches.map(m => m.f.ancestors || []);
  const common = lists[0].filter(id => lists.every(l => l.includes(id)));
  const byId = new Map(frame.boxes.map(b => [b.id, b]));
  const wholeScreen = b => b.box.w >= frame.width * 0.95 && b.box.h >= frame.height * 0.9;
  const hit = common.map(id => byId.get(id)).find(b => b && !wholeScreen(b));
  if (hit) return hit;
  if (frame.width < viewportWidth * 0.9) return { name: frame.name, radius: frame.radius ?? null, box: { x: 0, y: 0, w: frame.width, h: frame.height } };
  return null;
}

function modalIssues(frame, step, modalMatches, viewportWidth, tally) {
  const figma = figmaModalBox(frame, modalMatches, viewportWidth);
  if (!figma) return [];
  const live = step.modal;
  const issues = [];
  const element = `Popup “${snippet(live.label || figma.name)}”`;
  const add = (category, expected, actual, severity = 'medium') => issues.push({ severity, category, element, layer: figma.name, expected, actual, figmaBox: figma.box, liveBox: live.box });
  tally.count('modal', figma.radius == null ? 2 : 3);
  if (Math.abs(live.box.w - figma.box.w) > TOL.size) add('Modal width', pxStr(figma.box.w), pxStr(live.box.w));
  if (Math.abs(live.box.h - figma.box.h) > TOL.size * 2) add('Modal height', pxStr(figma.box.h), pxStr(live.box.h));
  if (figma.radius != null && Math.abs(live.radius - figma.radius) > TOL.radius) add('Modal corner radius', pxStr(figma.radius), pxStr(live.radius), 'low');
  return issues;
}

function compareDesign(step, frames, viewportWidth, checks) {
  const result = { index: step.index, label: step.label, url: step.url, title: step.title, screenshot: step.screenshot, pageSize: step.pageSize, frame: null, issues: [] };
  const tally = makeTally(checks);
  // With a popup open, its texts are what is new on this screen; the page behind it was checked on its own screen.
  const modalOpen = Boolean(step.modal && step.texts.some(t => t.inModal));
  const popupFirst = modalOpen && pickFrame(frames, { ...step, texts: step.texts.filter(t => t.inModal) }, viewportWidth);
  const best = popupFirst && popupFirst.coverage >= MIN_FRAME_COVERAGE ? popupFirst : pickFrame(frames, step, viewportWidth);
  if (modalOpen) result.modal = { label: step.modal.label, box: step.modal.box };
  // A link to one single frame means "compare with this one", even when its texts differ a lot (other data, other user).
  const forced = frames.length === 1 && best;
  if (!best || (best.coverage < MIN_FRAME_COVERAGE && !forced)) {
    const what = modalOpen ? `the popup “${step.modal.label}”` : 'this screen';
    const closest = best && best.coverage > 0 ? ` The closest is “${best.frame.name}”, but only ${Math.round(best.coverage * 100)}% of its texts are on the page.` : '';
    if (best) result.closest = { name: best.frame.name, image: best.frame.image, coverage: r1(best.coverage * 100) };
    result.note = `No Figma frame matches ${what}.${closest} Check that the Figma link points to the design of this page, or link that one frame directly.`;
    return result;
  }
  if (forced && best.coverage < MIN_FRAME_COVERAGE) {
    result.note = `Only ${Math.round(best.coverage * 100)}% of the texts in “${best.frame.name}” were found on this page, so it may be a different screen. Only the texts that match are compared.`;
  }
  const { frame, figma, live } = best;
  const allMatches = [...best.matches, ...matchByPosition(figma, live, best.matches)];
  const matches = modalOpen ? allMatches.filter(m => m.l.inModal) : allMatches;
  result.frame = { id: frame.id, name: frame.name, image: frame.image, width: frame.width, height: frame.height, coverage: r1(best.coverage * 100) };
  tally.count('content', figma.length); // one presence check per Figma text

  for (const m of matches) {
    for (const issue of textIssues(m, tally)) {
      const where = m.l.inModal ? ' (in popup)' : '';
      result.issues.push({ ...issue, element: `"${snippet(m.f.text)}"${where}`, layer: m.f.name, selector: m.l.selector, figmaBox: m.f.box, liveBox: m.l.box });
    }
  }
  if (tally.on('layout') || tally.on('color')) {
    const aligned = alignmentIssues(matches, tally);
    const layout = [...spacingIssues(matches, tally), ...aligned.issues, ...containerIssues(frame, matches, step, tally, aligned.shift)];
    result.issues.push(...layout.filter(i => tally.on(GROUP_OF[i.category])));
  }
  if (modalOpen && tally.on('modal')) result.issues.push(...modalIssues(frame, step, matches, viewportWidth, tally));

  if (tally.on('content')) {
    const matchedF = new Set(allMatches.map(m => m.f.id));
    const modalBox = modalOpen && figmaModalBox(frame, matches, viewportWidth)?.box;
    const inside = (b, o) => b.x >= o.x - 2 && b.y >= o.y - 2 && b.x + b.w <= o.x + o.w + 2 && b.y + b.h <= o.y + o.h + 2;
    for (const f of figma) {
      if (matchedF.has(f.id) || (modalBox && !inside(f.box, modalBox))) continue;
      result.issues.push({ severity: 'high', category: 'Missing on live', element: `"${snippet(f.text)}"`, layer: f.name, expected: f.text, actual: 'not found', figmaBox: f.box });
    }
    const matchedL = new Set(allMatches.map(m => m.l.id));
    for (const l of live) {
      if (matchedL.has(l.id) || (modalOpen && !l.inModal)) continue;
      result.issues.push({ severity: 'info', category: 'Not in Figma', element: `"${snippet(l.text)}"`, selector: l.selector, expected: 'not in design', actual: l.text, liveBox: l.box });
    }
  }
  const failed = result.issues.filter(i => i.severity !== 'info').length;
  result.stats = { figmaTexts: figma.length, liveTexts: live.length, matched: matches.length, checks: tally.checks, failed };
  result.score = scoreOf(tally.checks, failed);
  for (const issue of result.issues) issue.message = describe(issue);
  return result;
}

const BEHAVIOUR_EXPECTED = { 'Broken link': 'page loads', 'Server error': 'request succeeds', 'Request failed': 'request succeeds', 'JavaScript error': 'no errors', 'No response': 'something happens', 'Modal close': 'closes with Esc and its close button' };

function compareStep(step, frames, viewportWidth, checks) {
  checks = normalizeChecks(checks);
  const result = compareDesign(step, frames, viewportWidth, checks);
  result.interactions = step.interactions || [];
  for (const p of step.problems || []) {
    if (!checks.includes(GROUP_OF[p.category] || 'behaviour')) continue;
    result.issues.push({
      severity: p.severity, category: p.category, element: `“${p.element}”`, kind: 'behaviour',
      expected: BEHAVIOUR_EXPECTED[p.category] || 'works', actual: p.actual, message: p.detail, liveBox: p.box,
    });
  }
  return result;
}

// One plain sentence per issue, for the report and the annotated screenshots.
function describe(i) {
  const e = parseFloat(i.expected), a = parseFloat(i.actual);
  const delta = (noun, more, less) => {
    const d = Math.round((a - e) * 10) / 10;
    return `${noun} is ${Math.abs(d)}px ${d > 0 ? more : less} than Figma (${i.actual} vs ${i.expected})`;
  };
  switch (i.category) {
    case 'Font size': return `Font size is ${i.actual}, Figma has ${i.expected}`;
    case 'Font family': return `Font is ${i.actual}, Figma uses ${i.expected}`;
    case 'Font not loaded': return `${i.expected} is not loading, the browser shows ${i.actual.replace(' (fallback)', '')} instead`;
    case 'Font weight': return `Font weight is ${i.actual}, Figma has ${i.expected}`;
    case 'Line height': return `Line height is ${i.actual}, Figma has ${i.expected}`;
    case 'Letter spacing': return `Letter spacing is ${i.actual}, Figma has ${i.expected}`;
    case 'Text color': return `Text color is ${i.actual}, Figma has ${i.expected}`;
    case 'Button color': return `Button color is ${i.actual}, Figma has ${i.expected}`;
    case 'Background': return `Background is ${i.actual}, Figma has ${i.expected}`;
    case 'Spacing': return Number.isNaN(e + a) ? `Gap is ${i.actual}, Figma has ${i.expected}` : delta('Gap', 'bigger', 'smaller');
    case 'Gap': return delta('Gap between items', 'bigger', 'smaller');
    case 'Padding (top)': return delta('Top padding', 'bigger', 'smaller');
    case 'Padding (left)': return delta('Left padding', 'bigger', 'smaller');
    case 'Height': return delta('Height', 'taller', 'shorter');
    case 'Width': return delta('Width', 'wider', 'narrower');
    case 'Corner radius': return `Corner radius is ${i.actual}, Figma has ${i.expected}`;
    case 'Modal width': return `Popup is ${delta('', 'wider', 'narrower').replace(/^ is /, '')}`;
    case 'Modal height': return `Popup is ${delta('', 'taller', 'shorter').replace(/^ is /, '')}`;
    case 'Modal corner radius': return `Popup corner radius is ${i.actual}, Figma has ${i.expected}`;
    case 'Alignment': { const d = Math.round((a - e) * 10) / 10; return `Sits ${Math.abs(d)}px further ${d > 0 ? 'right' : 'left'} than in Figma`; }
    case 'Text content': return `Text says "${i.actual}", Figma says "${i.expected}"`;
    case 'Text case': return `Capitalisation differs: "${i.actual}" vs "${i.expected}" in Figma`;
    case 'Missing on live': return `"${i.expected}" is in Figma but not on the page`;
    case 'Not in Figma': return `"${i.actual}" is on the page but not in Figma`;
    default: return `${i.category}: ${i.actual}, Figma has ${i.expected}`;
  }
}

const SEVERITIES = ['high', 'medium', 'low', 'info'];
// Share of checks that passed, as a whole percentage.
const scoreOf = (checks, failed) => (checks ? Math.max(0, Math.round((100 * (checks - failed)) / checks)) : null);

function buildReport(design, steps, meta) {
  meta = { ...meta, checks: normalizeChecks(meta.checks) };
  const results = steps.map(s => compareStep(s, design.frames, meta.viewportWidth, meta.checks));
  const all = results.flatMap(r => r.issues);
  const count = key => all.reduce((m, i) => ({ ...m, [i[key]]: (m[i[key]] || 0) + 1 }), {});
  return {
    createdAt: new Date().toISOString(),
    meta: { ...meta, figmaFile: design.name, frames: design.frames.map(f => ({ name: f.name, image: f.image, width: f.width, height: f.height })) },
    summary: {
      steps: results.length,
      totalIssues: all.filter(i => i.severity !== 'info').length,
      bySeverity: Object.fromEntries(SEVERITIES.map(s => [s, all.filter(i => i.severity === s).length])),
      byCategory: count('category'),
      matched: results.reduce((n, r) => n + (r.stats?.matched || 0), 0),
      checks: results.reduce((n, r) => n + (r.stats?.checks || 0), 0),
      clicks: results.reduce((n, r) => n + r.interactions.length, 0),
      score: scoreOf(results.reduce((n, r) => n + (r.stats?.checks || 0), 0), results.reduce((n, r) => n + (r.stats?.failed || 0), 0)),
    },
    steps: results,
  };
}

module.exports = { buildReport, compareStep, ALL_CHECKS, normalizeChecks };

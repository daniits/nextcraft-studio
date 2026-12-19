// Turns a report into shareable files: annotated screenshots (PNG), a self-contained HTML report, a PDF and an Excel workbook.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { writeWorkbook } = require('./excel');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SEV_COLOR = { high: '#e5383b', medium: '#e08a0b', low: '#3b7cf0' };
const SEV_LABEL = { high: 'High', medium: 'Medium', low: 'Low' };

const dataUri = (outDir, file) => (file && fs.existsSync(path.join(outDir, file))
  ? `data:image/png;base64,${fs.readFileSync(path.join(outDir, file)).toString('base64')}` : null);

// Issues worth numbering on a screenshot ("Not in Figma" is informational only).
const numbered = step => step.issues.filter(i => i.severity !== 'info');

function overlay(src, issues, boxKey, w, h) {
  const pct = (v, t) => `${(v / t) * 100}%`;
  const perBox = new Map(); // several issues on one element: put their badges side by side
  const marks = issues.map((issue, n) => {
    const b = issue[boxKey];
    if (!b || !w || !h) return '';
    const key = [b.x, b.y, b.w, b.h].map(Math.round).join(',');
    const k = perBox.get(key) || 0;
    perBox.set(key, k + 1);
    return `<div class="mark" style="--c:${SEV_COLOR[issue.severity]};left:${pct(b.x, w)};top:${pct(b.y, h)};width:${pct(Math.max(b.w, 3), w)};height:${pct(Math.max(b.h, 3), h)}${k ? ';border-color:transparent;background:none' : ''}"><span style="margin-left:${k * 24}px">${n + 1}</span></div>`;
  }).join('');
  return `<div class="shot"><img src="${src}" alt="">${marks}</div>`;
}

const BASE_CSS = `
  * { box-sizing: border-box; }
  body { margin: 0; font: 13px/1.5 Inter, "Segoe UI", system-ui, -apple-system, Roboto, sans-serif; color: #16161d; background: #fff; }
  .shot { position: relative; border: 1px solid #e6e6ec; border-radius: 6px; overflow: hidden; background: #f4f4f7; }
  .shot img { display: block; width: 100%; height: auto; }
  .mark { position: absolute; border: 2px solid var(--c); background: color-mix(in srgb, var(--c) 12%, transparent); border-radius: 3px; }
  .mark span { position: absolute; left: -2px; top: -2px; transform: translate(-50%, -50%); min-width: 20px; height: 20px; padding: 0 5px; border-radius: 99px;
    background: var(--c); color: #fff; font: 700 11px/20px Inter, "Segoe UI", sans-serif; text-align: center; box-shadow: 0 1px 4px rgb(0 0 0 / .3); }
  .sev { display: inline-block; padding: 1px 8px; border-radius: 99px; font-size: 11px; font-weight: 700; color: #fff; background: var(--c); }
  .num { display: inline-grid; place-items: center; min-width: 20px; height: 20px; border-radius: 99px; background: var(--c); color: #fff; font-weight: 700; font-size: 11px; }
  .mono { font-family: "JetBrains Mono", Consolas, monospace; font-size: 11.5px; }
`;

// One PNG per screen: the screenshot with numbered boxes, and the list of what each number means below it.
function annotatedHtml(step, outDir) {
  const issues = numbered(step);
  const legend = issues.map((i, n) => `<li style="--c:${SEV_COLOR[i.severity]}"><span class="num">${n + 1}</span><div><b>${esc(i.category)}</b> · ${esc(i.element)}<br><span class="msg">${esc(i.message)}</span></div></li>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}
    body { width: ${step.pageSize.w}px; padding: 0; }
    header { padding: 16px 20px; border-bottom: 1px solid #e6e6ec; display: flex; justify-content: space-between; gap: 16px; align-items: baseline; }
    header h1 { font-size: 18px; margin: 0; }
    header p { margin: 0; color: #6e6e7c; }
    .wrap { padding: 20px; }
    .shot { border-radius: 0; }
    ol { list-style: none; margin: 0; padding: 20px; display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 10px 24px; border-top: 1px solid #e6e6ec; }
    li { display: flex; gap: 10px; align-items: flex-start; font-size: 13px; }
    .msg { color: #444; }
  </style></head><body>
    <header><h1>${step.index}. ${esc(step.label || step.title || 'Screen')}</h1><p>${issues.length} issue(s)${step.score != null ? ` · ${step.score}% design match` : ''}</p></header>
    <div class="wrap">${overlay(dataUri(outDir, step.screenshot), issues, 'liveBox', step.pageSize.w, step.pageSize.h)}</div>
    ${issues.length ? `<ol>${legend}</ol>` : '<p style="padding:0 20px 20px;color:#16a34a;font-weight:600">No differences found on this screen.</p>'}
  </body></html>`;
}

function reportHtml(report, outDir) {
  const s = report.summary;
  const m = report.meta;
  const screens = report.steps.map(step => {
    const issues = numbered(step);
    const f = step.frame;
    const rows = issues.map((i, n) => `<tr>
      <td><span class="num" style="--c:${SEV_COLOR[i.severity]}">${n + 1}</span></td>
      <td><span class="sev" style="--c:${SEV_COLOR[i.severity]}">${SEV_LABEL[i.severity]}</span></td>
      <td><b>${esc(i.category)}</b><br><span class="muted">${esc(i.element)}</span></td>
      <td>${esc(i.message)}${i.selector ? `<br><span class="mono muted">${esc(i.selector)}</span>` : ''}</td>
      <td class="mono ok">${esc(i.expected)}</td>
      <td class="mono bad">${esc(i.actual)}</td>
    </tr>`).join('');
    const extra = step.issues.length - issues.length;
    return `<section class="screen">
      <div class="screen-head">
        <div><h2>${step.index}. ${esc(step.label || step.title || 'Screen')}</h2><p class="muted">${esc(step.url)}${f ? ` · Figma frame “${esc(f.name)}”` : ''}</p></div>
        <div class="chips">
          ${step.score != null ? `<span class="chip">${step.score}% design match</span>` : ''}
          ${step.visual ? `<span class="chip">${step.visual.match}% visual match</span>` : ''}
          <span class="chip ${issues.length ? 'warn' : 'good'}">${issues.length ? `${issues.length} issue(s)` : 'No issues'}</span>
        </div>
      </div>
      ${step.note ? `<p class="note">${esc(step.note)}</p>` : ''}
      <div class="pair">
        <figure><figcaption>Figma design</figcaption>${f?.image ? overlay(dataUri(outDir, f.image), issues, 'figmaBox', f.width, f.height) : '<div class="missing">No matching Figma frame</div>'}</figure>
        <figure><figcaption>Live website</figcaption>${overlay(dataUri(outDir, step.screenshot), issues, 'liveBox', step.pageSize.w, step.pageSize.h)}</figure>
      </div>
      ${rows ? `<table><thead><tr><th>#</th><th>Severity</th><th>Check</th><th>What is wrong</th><th>Figma</th><th>Live</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="good-msg">This screen matches the design.</p>'}
      ${extra ? `<p class="muted small">${extra} element(s) on the page are not in the Figma frame (not counted as issues).</p>` : ''}
      ${step.interactions?.length ? `<h3 class="sub-h">Clicks tested (${step.interactions.length})</h3><table class="clicks"><thead><tr><th>Clicked</th><th>Result</th><th>Problem</th></tr></thead><tbody>${step.interactions.map(it =>
        `<tr><td>“${esc(it.element)}”</td><td>${esc(it.outcome)}</td><td class="${it.problems.length ? 'bad' : 'ok'}">${it.problems.length ? esc(it.problems.join(', ')) : 'OK'}</td></tr>`).join('')}</tbody></table>` : ''}
    </section>`;
  }).join('');

  const overview = report.steps.map(step => `<tr><td>${step.index}</td><td>${esc(step.label || step.title || 'Screen')}</td>
    <td>${step.score ?? '—'}${step.score != null ? '%' : ''}</td><td>${step.visual ? `${step.visual.match}%` : '—'}</td>
    <td>${numbered(step).length}</td></tr>`).join('');

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Design QA report · ${esc(m.figmaFile)}</title><style>${BASE_CSS}
    body { padding: 32px; max-width: 1280px; margin: 0 auto; }
    h1 { font-size: 26px; margin: 0 0 4px; letter-spacing: -0.02em; }
    h2 { font-size: 18px; margin: 0; }
    .muted { color: #6e6e7c; } .small { font-size: 12px; }
    .ok { color: #16a34a; } .bad { color: #e5383b; }
    .top { display: flex; justify-content: space-between; gap: 24px; align-items: flex-start; padding-bottom: 24px; border-bottom: 3px solid; border-image: linear-gradient(90deg, #6d5efc, #e5487d) 1; }
    .score { text-align: right; }
    .score b { display: block; font-size: 44px; line-height: 1; letter-spacing: -0.04em; background: linear-gradient(135deg, #6d5efc, #e5487d); -webkit-background-clip: text; color: transparent; }
    .stats { display: flex; gap: 10px; margin: 20px 0; flex-wrap: wrap; }
    .stat { border: 1px solid #e6e6ec; border-radius: 10px; padding: 10px 16px; min-width: 120px; }
    .stat b { display: block; font-size: 22px; }
    .stat span { color: #6e6e7c; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; margin-top: 14px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #ececf1; vertical-align: top; }
    th { font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: #6e6e7c; background: #f7f7f9; }
    .screen { margin-top: 36px; break-before: page; }
    .screen-head { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; margin-bottom: 14px; }
    .chips { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
    .chip { padding: 3px 10px; border-radius: 99px; background: #f0eeff; color: #5b4cf0; font-weight: 600; font-size: 12px; white-space: nowrap; }
    .chip.warn { background: #fdeeee; color: #e5383b; } .chip.good { background: #ecfbf1; color: #16a34a; }
    .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; align-items: start; }
    figure { margin: 0; } figcaption { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: #6e6e7c; margin-bottom: 6px; }
    .missing { padding: 40px; text-align: center; color: #a3a3b0; border: 1px dashed #d4d4dd; border-radius: 6px; }
    .note { background: #fff6e6; color: #a15c00; padding: 8px 12px; border-radius: 8px; }
    .good-msg { color: #16a34a; font-weight: 600; }
    .sub-h { font-size: 13px; margin: 20px 0 0; text-transform: uppercase; letter-spacing: .05em; color: #6e6e7c; }
    tr { break-inside: avoid; }
    @media print { body { padding: 0; } }
  </style></head><body>
    <div class="top">
      <div>
        <h1>Design QA report</h1>
        <p class="muted">${esc(m.testUrl)}<br>Figma file “${esc(m.figmaFile)}” · ${m.viewportWidth}px wide · ${new Date(report.createdAt).toLocaleString()}</p>
        ${m.warning ? `<p class="note">The agent stopped early: ${esc(m.warning)}</p>` : ''}
      </div>
      <div class="score"><b>${s.score ?? '—'}${s.score != null ? '%' : ''}</b><span class="muted">design match</span></div>
    </div>
    <div class="stats">
      <div class="stat"><b>${s.totalIssues}</b><span>Issues</span></div>
      <div class="stat"><b style="color:${SEV_COLOR.high}">${s.bySeverity.high}</b><span>High</span></div>
      <div class="stat"><b style="color:${SEV_COLOR.medium}">${s.bySeverity.medium}</b><span>Medium</span></div>
      <div class="stat"><b style="color:${SEV_COLOR.low}">${s.bySeverity.low}</b><span>Low</span></div>
      <div class="stat"><b>${s.steps}</b><span>Screens</span></div>
      ${s.clicks ? `<div class="stat"><b>${s.clicks}</b><span>Clicks tested</span></div>` : ''}
      ${s.visualMatch != null ? `<div class="stat"><b>${s.visualMatch}%</b><span>Visual match</span></div>` : ''}
    </div>
    <table><thead><tr><th>#</th><th>Screen</th><th>Design match</th><th>Visual match</th><th>Issues</th></tr></thead><tbody>${overview}</tbody></table>
    ${screens}
  </body></html>`;
}

async function exportReport(report, outDir, log) {
  const files = { annotated: {} };
  const html = reportHtml(report, outDir);
  fs.writeFileSync(path.join(outDir, 'report.html'), html);
  files.html = 'report.html';

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ deviceScaleFactor: 1 });
    for (const step of report.steps) {
      await page.setViewportSize({ width: step.pageSize.w, height: 800 });
      await page.setContent(annotatedHtml(step, outDir), { waitUntil: 'load' });
      const file = `annotated-${step.index}.png`;
      await page.screenshot({ path: path.join(outDir, file), fullPage: true });
      files.annotated[step.index] = file;
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.setContent(html, { waitUntil: 'load' });
    await page.pdf({ path: path.join(outDir, 'report.pdf'), format: 'A4', landscape: true, printBackground: true, margin: { top: '12mm', bottom: '12mm', left: '10mm', right: '10mm' } });
    files.pdf = 'report.pdf';
  } catch (err) {
    log(`Could not create the PDF or annotated screenshots: ${err.message}`, 'warn');
  } finally {
    await browser.close();
  }
  try {
    await writeWorkbook(report, path.join(outDir, 'report.xlsx'));
    files.xlsx = 'report.xlsx';
  } catch (err) {
    log(`Could not create the Excel file: ${err.message}`, 'warn');
  }
  report.files = files;
  return files;
}

module.exports = { exportReport };

// One audit run: Figma design -> browser agent -> comparison -> pixel diff -> shareable report files.
const fs = require('fs/promises');
const path = require('path');
const { loadDesign } = require('./figma');
const { runAgent } = require('./agent');
const { buildReport, compareStep } = require('./compare');
const { addVisualDiffs } = require('./visual');
const { exportReport } = require('./export');

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

async function runAudit(input, figmaAuth, outDir, log) {
  await fs.mkdir(outDir, { recursive: true });

  log.stage?.('figma');
  log('Reading the design from Figma…');
  const design = await loadDesign(input.figmaUrl, figmaAuth, outDir, log);
  log(`Figma file "${design.name}": ${design.frames.length} frame(s): ${design.frames.map(f => f.name).join(', ')}`, 'success');

  // Mobile view: a phone-sized browser with touch and a mobile user agent. "auto" follows the Figma design's width.
  const phoneFrame = design.frames.find(f => f.width < 600);
  const pageFrame = design.frames.find(f => f.width >= 600) || design.frames[0];
  const device = input.device === 'mobile' || input.device === 'desktop' ? input.device : (design.frames[0].width < 600 ? 'mobile' : 'desktop');
  const viewportWidth = input.viewportWidth
    || (device === 'mobile' ? clamp(Math.round(phoneFrame?.width || 390), 320, 600) : clamp(Math.round(pageFrame.width), 320, 2560));
  if (device === 'mobile' && !phoneFrame) log('Mobile view, but the Figma link has no phone-sized frame (under 600px wide). Link the mobile designs to compare them.', 'warn');
  log(device === 'mobile'
    ? `Starting the browser as a phone, ${viewportWidth}px wide with touch and a mobile user agent${phoneFrame && !input.viewportWidth ? ' (same as the Figma frame)' : ''}`
    : `Starting the browser at ${viewportWidth}px wide${input.viewportWidth ? '' : ' (same as the Figma frame)'}`);
  // Live preview: which Figma frame each captured screen matches, and its first few issues.
  const onScreen = step => {
    const r = compareStep(step, design.frames, viewportWidth, input.checks);
    const issues = r.issues.filter(i => i.severity !== 'info');
    return { figmaImage: r.frame?.image || r.closest?.image, frameName: r.frame?.name, closest: r.closest, note: r.note, score: r.score, issues: issues.length, top: issues.slice(0, 3).map(i => i.message) };
  };
  const steps = await runAgent({ ...input, device, viewportWidth, onScreen }, outDir, log);

  log.stage?.('compare');
  log('Comparing every screen with Figma…');
  const report = buildReport(design, steps, {
    warning: steps.stoppedEarly, flow: input.flow, checks: input.checks, device, testUrl: input.testUrl, figmaUrl: input.figmaUrl, viewportWidth,
  });
  addVisualDiffs(report, outDir, log);

  log.stage?.('report');
  log('Building the PDF, HTML report and annotated screenshots…');
  await exportReport(report, outDir, log);
  await fs.writeFile(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  const { high, medium, low } = report.summary.bySeverity;
  log(`Done: ${report.summary.totalIssues} issue(s) (${high} high, ${medium} medium, ${low} low) across ${steps.length} screen(s)`, 'success');
  return report;
}

module.exports = { runAudit };

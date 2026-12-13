// Pixel comparison of a Figma frame export against the live screenshot.
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
const pixelmatch = require('pixelmatch');

function crop(img, w, h) {
  const out = new PNG({ width: w, height: h });
  PNG.bitblt(img, out, 0, 0, w, h, 0, 0);
  return out;
}

// Returns { match: % of identical pixels, diff: file name } or null when the images can't be lined up.
function visualDiff(outDir, figmaFile, liveFile, diffFile) {
  const figma = PNG.sync.read(fs.readFileSync(path.join(outDir, figmaFile)));
  const live = PNG.sync.read(fs.readFileSync(path.join(outDir, liveFile)));
  // Only compare when both are rendered at the same width; otherwise every pixel would differ.
  if (Math.abs(figma.width - live.width) > 2) return null;
  const w = Math.min(figma.width, live.width);
  const h = Math.min(figma.height, live.height);
  const diff = new PNG({ width: w, height: h });
  const changed = pixelmatch(crop(figma, w, h).data, crop(live, w, h).data, diff.data, w, h, {
    threshold: 0.1,
    alpha: 0.25,
    diffColor: [240, 69, 139],
  });
  fs.writeFileSync(path.join(outDir, diffFile), PNG.sync.write(diff));
  return { match: Math.round((1 - changed / (w * h)) * 1000) / 10, diff: diffFile };
}

function addVisualDiffs(report, outDir, log) {
  for (const step of report.steps) {
    if (!step.frame?.image) continue;
    try {
      step.visual = visualDiff(outDir, step.frame.image, step.screenshot, `diff-${step.index}.png`);
      if (!step.visual) log(`Screen ${step.index}: Figma frame and page have different widths, so the pixel comparison was skipped`, 'warn');
    } catch (err) {
      log(`Screen ${step.index}: pixel comparison failed (${err.message})`, 'warn');
    }
  }
  const scores = report.steps.map(s => s.visual?.match).filter(n => n != null);
  report.summary.visualMatch = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null;
}

module.exports = { addVisualDiffs };

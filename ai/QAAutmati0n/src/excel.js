// Turns a report into an Excel workbook: a summary sheet, every issue on its own row, and the clicks that were tested.
const ExcelJS = require('exceljs');

const SEVERITY = { high: 'High', medium: 'Medium', low: 'Low', info: 'Not in Figma' };
const SEV_FILL = { high: 'FFFFE1D9', medium: 'FFFFF1D9', low: 'FFEFEBFF', info: 'FFF1F0F7' };
const SEV_FONT = { high: 'FFB5300F', medium: 'FF8A4B05', low: 'FF3A14D6', info: 'FF6F7298' };
const BRAND = 'FF4B22EF';

const fill = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const pct = v => (v == null ? '' : v / 100);

function styleHeader(row) {
  row.height = 22;
  row.eachCell(cell => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = fill(BRAND);
    cell.alignment = { vertical: 'middle' };
  });
}

function summarySheet(wb, report) {
  const ws = wb.addWorksheet('Summary', { views: [{ showGridLines: false }] });
  const { meta, summary: s } = report;
  ws.columns = [{ width: 26 }, { width: 44 }, { width: 18 }, { width: 14 }, { width: 14 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }];

  ws.addRow(['LayoutPatrol design QA report']).font = { bold: true, size: 18, color: { argb: BRAND } };
  ws.addRow([]);
  const info = [
    ['Website', meta.testUrl],
    ['Figma file', meta.figmaFile],
    ['Figma link', meta.figmaUrl],
    ['Created', new Date(report.createdAt)],
    ['Viewport', meta.viewportWidth ? `${meta.viewportWidth}px${meta.device ? ` · ${meta.device}` : ''}` : ''],
    ['How the agent moved', meta.flow || ''],
    ['Checks', (meta.checks || []).join(', ')],
  ];
  if (meta.warning) info.push(['Stopped early', meta.warning]);
  for (const [k, v] of info) {
    const row = ws.addRow([k, v]);
    row.getCell(1).font = { bold: true };
    row.getCell(2).alignment = { wrapText: true, vertical: 'top' };
    if (v instanceof Date) row.getCell(2).numFmt = 'dd mmm yyyy hh:mm';
  }
  ws.addRow([]);

  const metrics = [
    ['Design match', pct(s.score), '0%'],
    ['Pixel match', pct(s.visualMatch), '0.0%'],
    ['Screens checked', s.steps],
    ['Differences', s.totalIssues],
    ['High', s.bySeverity?.high || 0],
    ['Medium', s.bySeverity?.medium || 0],
    ['Low', s.bySeverity?.low || 0],
    ['Elements matched', s.matched],
    ['Checks run', s.checks],
    ['Clicks tested', s.clicks || 0],
  ];
  styleHeader(ws.addRow(['Result', 'Value']));
  for (const [k, v, fmt] of metrics) {
    const row = ws.addRow([k, v ?? '']);
    row.getCell(2).alignment = { horizontal: 'left' };
    if (fmt) row.getCell(2).numFmt = fmt;
  }
  ws.addRow([]);

  styleHeader(ws.addRow(['Screen', 'URL', 'Figma frame', 'Design match', 'Pixel match', 'Issues', 'High', 'Medium', 'Low']));
  for (const step of report.steps) {
    const counted = step.issues.filter(i => i.severity !== 'info');
    const n = sev => step.issues.filter(i => i.severity === sev).length;
    const row = ws.addRow([`${step.index}. ${step.label || step.title || 'Untitled'}`, step.url, step.frame?.name || 'No matching frame',
      pct(step.score), pct(step.visual?.match), counted.length, n('high'), n('medium'), n('low')]);
    row.getCell(4).numFmt = '0%';
    row.getCell(5).numFmt = '0.0%';
  }

  const cats = Object.entries(s.byCategory || {}).sort((a, b) => b[1] - a[1]);
  if (cats.length) {
    ws.addRow([]);
    styleHeader(ws.addRow(['Category', 'Differences']));
    for (const [cat, n] of cats) ws.addRow([cat, n]).getCell(2).alignment = { horizontal: 'left' };
  }
}

function issuesSheet(wb, report) {
  const ws = wb.addWorksheet('Issues', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = [
    { header: '#', key: 'n', width: 6 },
    { header: 'Screen', key: 'screen', width: 30 },
    { header: 'Severity', key: 'severity', width: 13 },
    { header: 'Category', key: 'category', width: 18 },
    { header: 'Element', key: 'element', width: 32 },
    { header: 'Figma (expected)', key: 'expected', width: 22 },
    { header: 'Live (actual)', key: 'actual', width: 22 },
    { header: 'Message', key: 'message', width: 50 },
    { header: 'CSS selector', key: 'selector', width: 36 },
    { header: 'Figma layer', key: 'layer', width: 20 },
    { header: 'Page URL', key: 'url', width: 40 },
  ];
  styleHeader(ws.getRow(1));
  let n = 0;
  for (const step of report.steps) {
    for (const issue of step.issues) {
      const row = ws.addRow({
        n: ++n,
        screen: `${step.index}. ${step.label || step.title || 'Untitled'}`,
        severity: SEVERITY[issue.severity] || issue.severity,
        category: issue.category,
        element: issue.element,
        expected: issue.expected ?? '',
        actual: issue.actual ?? '',
        message: issue.message || '',
        selector: issue.selector || '',
        layer: issue.layer || '',
        url: step.url,
      });
      row.alignment = { vertical: 'top', wrapText: true };
      const sev = row.getCell('severity');
      sev.fill = fill(SEV_FILL[issue.severity] || SEV_FILL.info);
      sev.font = { bold: true, color: { argb: SEV_FONT[issue.severity] || SEV_FONT.info } };
    }
  }
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columns.length } };
  if (!n) ws.addRow({ n: '', screen: 'No differences found.' });
}

function clicksSheet(wb, report) {
  const rows = report.steps.flatMap(step => (step.interactions || []).map(it => [
    `${step.index}. ${step.label || step.title || 'Untitled'}`, it.element, it.outcome, (it.problems || []).join(', ') || 'None',
  ]));
  if (!rows.length) return;
  const ws = wb.addWorksheet('Clicks', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = [{ header: 'Screen', width: 30 }, { header: 'Clicked', width: 34 }, { header: 'What happened', width: 44 }, { header: 'Problems', width: 30 }];
  styleHeader(ws.getRow(1));
  for (const r of rows) {
    const row = ws.addRow(r);
    row.alignment = { vertical: 'top', wrapText: true };
    if (r[3] !== 'None') row.getCell(4).font = { bold: true, color: { argb: SEV_FONT.high } };
  }
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 4 } };
}

function buildWorkbook(report) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'LayoutPatrol';
  wb.created = new Date(report.createdAt || Date.now());
  summarySheet(wb, report);
  issuesSheet(wb, report);
  clicksSheet(wb, report);
  return wb;
}

async function writeWorkbook(report, file) {
  await buildWorkbook(report).xlsx.writeFile(file);
}

module.exports = { buildWorkbook, writeWorkbook };

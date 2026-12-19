// Figma REST API: read the design (text styles, auto-layout, fills) and export frame images.
const fs = require('fs/promises');
const path = require('path');

const API = 'https://api.figma.com/v1';
const MAX_FRAMES = 40;
const SCREEN_TYPES = new Set(['FRAME', 'COMPONENT', 'COMPONENT_SET', 'INSTANCE', 'GROUP']);
const CONTAINER_TYPES = new Set(['FRAME', 'COMPONENT', 'INSTANCE']);

function parseFigmaUrl(link) {
  let u;
  try { u = new URL(link); } catch { throw new Error('Figma link is not a valid URL'); }
  if (!/(^|\.)figma\.com$/.test(u.hostname)) throw new Error('Figma link must be a figma.com URL');
  const m = u.pathname.match(/\/(?:file|design|proto)\/([A-Za-z0-9]+)(?:\/branch\/([A-Za-z0-9]+))?/);
  if (!m) throw new Error('Could not find the file key in the Figma link');
  const nodeParam = u.searchParams.get('node-id');
  return { fileKey: m[2] || m[1], nodeId: nodeParam ? nodeParam.replace(/-/g, ':') : null };
}

function authHeaders(auth) {
  return auth.type === 'oauth' ? { Authorization: `Bearer ${auth.token}` } : { 'X-Figma-Token': auth.token };
}

async function figmaGet(apiPath, auth) {
  const res = await fetch(API + apiPath, { headers: authHeaders(auth) });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const hint = {
      401: ' (token invalid or expired)',
      403: ' (no access to this file, or the token lacks the file_content:read scope)',
      404: ' (file or node not found)',
      429: ' (Figma rate limit, wait a minute and retry)',
    }[res.status] || '';
    throw new Error(`Figma API ${res.status}${hint}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

const getMe = auth => figmaGet('/me', auth);

// A page or section holds several screens; anything else is treated as one screen.
function screensUnder(node) {
  if (node.type === 'CANVAS' || node.type === 'SECTION') {
    return (node.children || [])
      .filter(c => c.visible !== false)
      .flatMap(c => (c.type === 'SECTION' ? screensUnder(c) : SCREEN_TYPES.has(c.type) ? [c] : []));
  }
  return [node];
}

function solidColor(fills, opacity = 1) {
  const fill = (fills || []).find(f => f.type === 'SOLID' && f.visible !== false);
  if (!fill) return null;
  const c = fill.color;
  const to255 = v => Math.round(v * 255);
  return { r: to255(c.r), g: to255(c.g), b: to255(c.b), a: +((c.a ?? 1) * (fill.opacity ?? 1) * opacity).toFixed(2) };
}

const covers = (a, b) => a && b && Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1
  && Math.abs(a.width - b.width) <= 2 && Math.abs(a.height - b.height) <= 2;

function applyCase(text, textCase) {
  if (textCase === 'UPPER') return text.toUpperCase();
  if (textCase === 'LOWER') return text.toLowerCase();
  if (textCase === 'TITLE') return text.replace(/\b\w/g, ch => ch.toUpperCase());
  return text;
}

function extractFrameSpec(frame) {
  const origin = frame.absoluteBoundingBox || { x: 0, y: 0, width: 0, height: 0 };
  const rel = b => b && { x: b.x - origin.x, y: b.y - origin.y, w: b.width, h: b.height };
  const texts = [];
  const boxes = [];

  (function walk(node, ancestors) {
    if (node.visible === false) return;
    if (node.type === 'TEXT') {
      const s = node.style || {};
      texts.push({
        id: node.id,
        name: node.name,
        text: applyCase(node.characters || '', s.textCase),
        fontFamily: s.fontFamily,
        fontSize: s.fontSize,
        fontWeight: s.fontWeight,
        lineHeight: s.lineHeightUnit === 'INTRINSIC_%' ? null : s.lineHeightPx,
        letterSpacing: s.letterSpacing || 0,
        align: s.textAlignHorizontal,
        autoResize: s.textAutoResize || 'NONE',
        color: solidColor(node.fills, node.opacity ?? 1),
        mixedStyles: (node.characterStyleOverrides || []).some(Boolean),
        box: rel(node.absoluteBoundingBox),
        ancestors,
      });
      return;
    }
    let next = ancestors;
    const autoLayout = node.layoutMode && node.layoutMode !== 'NONE';
    // Buttons drawn without auto-layout are often a group: a filled rectangle with a text on top.
    const backdrop = node.type === 'GROUP' && (node.children || []).find(c =>
      c.type === 'RECTANGLE' && c.visible !== false && solidColor(c.fills) && covers(c.absoluteBoundingBox, node.absoluteBoundingBox));
    if (node !== frame && (backdrop || (CONTAINER_TYPES.has(node.type) && (autoLayout || solidColor(node.fills) || node.cornerRadius)))) {
      boxes.push({
        id: node.id,
        name: node.name,
        layout: autoLayout ? node.layoutMode : null,
        spaceBetween: node.primaryAxisAlignItems === 'SPACE_BETWEEN',
        gap: node.itemSpacing || 0,
        radius: (backdrop || node).cornerRadius || 0,
        background: solidColor((backdrop || node).fills),
        box: rel(node.absoluteBoundingBox),
      });
      next = [...ancestors, node.id];
    }
    for (const child of node.children || []) walk(child, next);
  })(frame, []);

  return { id: frame.id, name: frame.name, width: origin.width, height: origin.height, radius: frame.cornerRadius || 0, texts, boxes };
}

async function downloadImages(fileKey, frames, auth, outDir, log) {
  try {
    const ids = frames.map(f => f.id).join(',');
    const res = await figmaGet(`/images/${fileKey}?ids=${encodeURIComponent(ids)}&format=png&scale=1&use_absolute_bounds=true`, auth);
    await Promise.all(frames.map(async (frame, i) => {
      const url = res.images?.[frame.id];
      if (!url) return;
      const img = await fetch(url);
      if (!img.ok) return;
      const file = `figma-${i + 1}.png`;
      await fs.writeFile(path.join(outDir, file), Buffer.from(await img.arrayBuffer()));
      frame.image = file;
    }));
  } catch (err) {
    log(`Could not export Figma frame images: ${err.message}`, 'warn');
  }
}

async function loadDesign(link, auth, outDir, log) {
  const { fileKey, nodeId } = parseFigmaUrl(link);
  let targetId = nodeId;
  if (!targetId) {
    const file = await figmaGet(`/files/${fileKey}?depth=1`, auth);
    const firstPage = file.document.children[0];
    targetId = firstPage.id;
    log(`No node-id in the Figma link, so using the first page "${firstPage.name}". Tip: link straight to the survey frame or section.`, 'warn');
  }
  const data = await figmaGet(`/files/${fileKey}/nodes?ids=${encodeURIComponent(targetId)}`, auth);
  const root = data.nodes?.[targetId]?.document;
  if (!root) throw new Error(`Node ${targetId} was not found in the Figma file`);

  let screens = screensUnder(root);
  if (screens.length > MAX_FRAMES) {
    log(`${screens.length} frames found; only the first ${MAX_FRAMES} are used`, 'warn');
    screens = screens.slice(0, MAX_FRAMES);
  }
  const frames = screens.map(extractFrameSpec).filter(f => f.texts.length);
  if (!frames.length) throw new Error('No text layers found in the selected Figma frames');
  await downloadImages(fileKey, frames, auth, outDir, log);
  return { fileKey, name: data.name, frames };
}

// Quick look at the screens a link points to, for the setup wizard: names, sizes and small PNG previews.
async function previewDesign(link, auth) {
  const { fileKey, nodeId } = parseFigmaUrl(link);
  let targetId = nodeId;
  let note = '';
  if (!targetId) {
    const file = await figmaGet(`/files/${fileKey}?depth=1`, auth);
    const firstPage = file.document.children[0];
    targetId = firstPage.id;
    note = `The link has no node-id, so the first page "${firstPage.name}" is shown.`;
  }
  const data = await figmaGet(`/files/${fileKey}/nodes?ids=${encodeURIComponent(targetId)}&depth=3`, auth);
  const root = data.nodes?.[targetId]?.document;
  if (!root) throw new Error(`Node ${targetId} was not found in the Figma file`);
  const all = screensUnder(root);
  const screens = all.slice(0, MAX_FRAMES);
  const widest = Math.max(0, ...screens.map(s => s.absoluteBoundingBox?.width || 0));
  let images = {};
  if (screens.length) {
    const ids = encodeURIComponent(screens.map(s => s.id).join(','));
    images = (await figmaGet(`/images/${fileKey}?ids=${ids}&format=png&scale=${widest > 1000 ? 0.5 : 1}`, auth)).images || {};
  }
  return {
    name: data.name,
    note,
    total: all.length,
    frames: screens.map(s => ({
      id: s.id,
      name: s.name,
      width: Math.round(s.absoluteBoundingBox?.width || 0),
      height: Math.round(s.absoluteBoundingBox?.height || 0),
      image: images[s.id] || null,
    })),
  };
}

module.exports = { parseFigmaUrl, getMe, loadDesign, extractFrameSpec, previewDesign };

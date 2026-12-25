const HN = globalThis.HN;
const Marks = globalThis.HNMarks;
const $ = (id) => document.getElementById(id);
const imageCanvas = $('image');
const imageContext = imageCanvas.getContext('2d', { willReadFrequently: true });
const overlayCanvas = $('overlay');
const overlayContext = overlayCanvas.getContext('2d');
const canvasWrap = $('canvasWrap');
let activeTab;
let tool = 'crop';
let pointerStart = null;
let path = [];
let pointerDown = false;

// 原图一直保留；裁剪和每个标记都只是记录，画面每次按记录重画。
// 所以任何一个标记都能单独删掉，撤销/重做也只是在记录之间来回切换。
const base = document.createElement('canvas');
let doc = { crop: { x: 0, y: 0, w: 0, h: 0 }, marks: [] };
let history = [];
let historyIndex = -1;
const MAX_HISTORY = 100;

function say(key, ...args) {
  $('status').textContent = key ? HN.t(key, ...args) : '';
}

function setTool(name) {
  tool = name;
  document.querySelectorAll('[data-tool]').forEach((button) => button.classList.toggle('active', button.dataset.tool === name));
  overlayCanvas.style.cursor = name === 'text' ? 'text' : name === 'eraser' ? 'pointer' : 'crosshair';
  $('hint').hidden = false;
  $('hint').textContent = HN.t(name === 'eraser' ? 'shotEraserHint' : 'screenshotSelectHint');
  clearOverlay();
}

function snapshot() {
  return JSON.stringify(doc);
}

function commit() {
  history = history.slice(0, historyIndex + 1);
  history.push(snapshot());
  if (history.length > MAX_HISTORY) history.shift();
  historyIndex = history.length - 1;
  render();
}

function restore(index) {
  historyIndex = index;
  doc = JSON.parse(history[index]);
  render();
}

function undo() {
  if (historyIndex > 0) restore(historyIndex - 1);
}

function redo() {
  if (historyIndex < history.length - 1) restore(historyIndex + 1);
}

function updateButtons() {
  $('undo').disabled = historyIndex <= 0;
  $('redo').disabled = historyIndex >= history.length - 1;
}

function layoutCanvas() {
  canvasWrap.style.aspectRatio = `${imageCanvas.width} / ${imageCanvas.height}`;
  overlayCanvas.width = imageCanvas.width;
  overlayCanvas.height = imageCanvas.height;
}

function displayScale() {
  const width = overlayCanvas.getBoundingClientRect().width || imageCanvas.width;
  return Math.max(1, imageCanvas.width / width);
}

// 屏幕上的点 → 原图坐标
function basePoint(event) {
  const bounds = overlayCanvas.getBoundingClientRect();
  const x = Math.max(0, Math.min(imageCanvas.width, ((event.clientX - bounds.left) * imageCanvas.width) / bounds.width));
  const y = Math.max(0, Math.min(imageCanvas.height, ((event.clientY - bounds.top) * imageCanvas.height) / bounds.height));
  return { x: x + doc.crop.x, y: y + doc.crop.y };
}

function clearOverlay() {
  overlayContext.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
}

function currentStyle() {
  return { color: $('color').value, width: Number($('brushSize').value) * displayScale() };
}

function applyStyle(ctx, m) {
  ctx.strokeStyle = m.color;
  ctx.fillStyle = m.color;
  ctx.lineWidth = m.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

function drawMark(ctx, m) {
  ctx.save();
  ctx.translate(-doc.crop.x, -doc.crop.y);
  applyStyle(ctx, m);
  if (m.type === 'brush') {
    ctx.beginPath();
    ctx.moveTo(m.points[0].x, m.points[0].y);
    if (m.points.length === 1) ctx.lineTo(m.points[0].x + 0.1, m.points[0].y);
    m.points.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.stroke();
  } else if (m.type === 'text') {
    ctx.font = `${m.size}px sans-serif`;
    ctx.textBaseline = 'top';
    String(m.text)
      .split('\n')
      .forEach((line, index) => ctx.fillText(line, m.x, m.y + index * m.size * 1.25));
  } else if (m.type === 'mosaic') {
    ctx.restore();
    drawMosaic(ctx, m);
    return;
  } else {
    const { from, to } = m;
    const width = to.x - from.x;
    const height = to.y - from.y;
    ctx.beginPath();
    if (m.type === 'rectangle') ctx.rect(from.x, from.y, width, height);
    if (m.type === 'ellipse') ctx.ellipse(from.x + width / 2, from.y + height / 2, Math.abs(width / 2), Math.abs(height / 2), 0, 0, Math.PI * 2);
    if (m.type === 'arrow') {
      const angle = Math.atan2(height, width);
      const head = Math.max(12, m.width * 3);
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.lineTo(to.x - head * Math.cos(angle - Math.PI / 6), to.y - head * Math.sin(angle - Math.PI / 6));
      ctx.moveTo(to.x, to.y);
      ctx.lineTo(to.x - head * Math.cos(angle + Math.PI / 6), to.y - head * Math.sin(angle + Math.PI / 6));
    }
    ctx.stroke();
  }
  ctx.restore();
}

// 马赛克按当前画面（已经画上的内容）现算，删掉它画面就恢复
function drawMosaic(ctx, m) {
  const b = Marks.bounds(m);
  const left = Math.max(0, Math.round(b.x - doc.crop.x));
  const top = Math.max(0, Math.round(b.y - doc.crop.y));
  const right = Math.min(imageCanvas.width, Math.round(b.x + b.w - doc.crop.x));
  const bottom = Math.min(imageCanvas.height, Math.round(b.y + b.h - doc.crop.y));
  const width = right - left;
  const height = bottom - top;
  if (width < 1 || height < 1) return;
  const block = Math.max(4, Math.round(m.block || 8));
  const small = document.createElement('canvas');
  small.width = Math.max(1, Math.ceil(width / block));
  small.height = Math.max(1, Math.ceil(height / block));
  small.getContext('2d').drawImage(imageCanvas, left, top, width, height, 0, 0, small.width, small.height);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, small.width, small.height, left, top, width, height);
  ctx.restore();
}

function render() {
  const { x, y, w, h } = doc.crop;
  if (imageCanvas.width !== w || imageCanvas.height !== h) {
    imageCanvas.width = w;
    imageCanvas.height = h;
    layoutCanvas();
  }
  imageContext.clearRect(0, 0, w, h);
  imageContext.drawImage(base, x, y, w, h, 0, 0, w, h);
  doc.marks.forEach((m) => drawMark(imageContext, m));
  clearOverlay();
  updateButtons();
}

function setBase(source) {
  base.width = source.width;
  base.height = source.height;
  base.getContext('2d').drawImage(source, 0, 0);
  doc = { crop: { x: 0, y: 0, w: base.width, h: base.height }, marks: [] };
  history = [];
  historyIndex = -1;
  imageCanvas.width = 0;
  commit();
  $('capturePanel').hidden = true;
  $('editorPanel').hidden = false;
  setTool('crop');
}

async function loadDataUrl(dataUrl) {
  const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
  setBase(bitmap);
  bitmap.close();
}

function cropTo(from, to) {
  const left = Math.round(Math.min(from.x, to.x));
  const top = Math.round(Math.min(from.y, to.y));
  const width = Math.round(Math.abs(to.x - from.x));
  const height = Math.round(Math.abs(to.y - from.y));
  if (width < 8 || height < 8) return;
  doc.crop = { x: left, y: top, w: width, h: height };
  commit();
  setTool('arrow');
}

async function captureVisible() {
  const dataUrl = await chrome.tabs.captureVisibleTab(activeTab.windowId, { format: 'png' });
  await loadDataUrl(dataUrl);
}

function positions(size, viewport) {
  if (size <= viewport) return [0];
  const step = Math.max(1, Math.floor(viewport * 0.86));
  const result = [];
  for (let offset = 0; offset < size - viewport; offset += step) result.push(offset);
  const last = size - viewport;
  if (result[result.length - 1] !== last) result.push(last);
  return result;
}

async function captureFullPage() {
  const metrics = await chrome.tabs.sendMessage(activeTab.id, { type: 'screenshotMetrics' }, { frameId: 0 });
  if (!metrics) throw new Error(HN.t('screenshotUnavailable'));
  const startX = metrics.x;
  const startY = metrics.y;
  const xPositions = positions(metrics.documentWidth, metrics.viewportWidth);
  const yPositions = positions(metrics.documentHeight, metrics.viewportHeight);
  const imageScale = Math.min(4, Math.max(1, window.devicePixelRatio || 1));
  const rawWidth = Math.round(metrics.documentWidth * imageScale);
  const rawHeight = Math.round(metrics.documentHeight * imageScale);
  const scale = Math.min(1, 16000 / Math.max(rawWidth, rawHeight), Math.sqrt(24000000 / (rawWidth * rawHeight)));
  const page = document.createElement('canvas');
  page.width = Math.max(1, Math.floor(rawWidth * scale));
  page.height = Math.max(1, Math.floor(rawHeight * scale));
  const pageContext = page.getContext('2d');

  await chrome.tabs.sendMessage(activeTab.id, { type: 'screenshotStart' }, { frameId: 0 });
  try {
    for (const y of yPositions) {
      for (const x of xPositions) {
        await chrome.tabs.sendMessage(activeTab.id, { type: 'screenshotScroll', x, y }, { frameId: 0 });
        const dataUrl = await chrome.tabs.captureVisibleTab(activeTab.windowId, { format: 'png' });
        const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
        const actualScale = bitmap.width / metrics.viewportWidth;
        pageContext.drawImage(
          bitmap,
          Math.round(x * actualScale * scale),
          Math.round(y * actualScale * scale),
          Math.round(bitmap.width * scale),
          Math.round(bitmap.height * scale)
        );
        bitmap.close();
        say('screenshotCaptureLoading');
      }
    }
  } finally {
    await chrome.tabs.sendMessage(activeTab.id, { type: 'screenshotRestore', x: startX, y: startY }, { frameId: 0 }).catch(() => {});
  }
  setBase(page);
}

async function startAreaShot() {
  const result = await chrome.runtime.sendMessage({ type: 'shotStart' }).catch(() => null);
  if (!result || !result.ok) say(result && result.error ? result.error : 'screenshotUnavailable');
  else say('');
}

async function takePending() {
  if (!activeTab) return false;
  const res = await chrome.runtime.sendMessage({ type: 'shotTake', tabId: activeTab.id }).catch(() => null);
  if (!res || !res.dataUrl) return false;
  await loadDataUrl(res.dataUrl);
  say('');
  return true;
}

function addText(point) {
  const text = window.prompt(HN.t('screenshotTextPrompt'));
  if (!text) return;
  const size = Math.max(16, displayScale() * 18);
  imageContext.save();
  imageContext.font = `${size}px sans-serif`;
  const w = Math.max(...text.split('\n').map((line) => imageContext.measureText(line).width));
  imageContext.restore();
  doc.marks.push({ type: 'text', x: point.x, y: point.y, text, size, w, color: $('color').value, width: 0 });
  commit();
}

function draftMark(point) {
  const style = currentStyle();
  if (tool === 'brush') return { type: 'brush', points: path.slice(), ...style };
  if (tool === 'mosaic') return { type: 'mosaic', from: pointerStart, to: point, block: Math.max(8, Math.round(displayScale() * 7)), color: style.color, width: 0 };
  return { type: tool, from: pointerStart, to: point, ...style };
}

function outlineMark(m) {
  const b = Marks.bounds(m);
  const pad = 6 * displayScale() + (m.width || 0) / 2;
  overlayContext.save();
  overlayContext.translate(-doc.crop.x, -doc.crop.y);
  overlayContext.setLineDash([6 * displayScale(), 4 * displayScale()]);
  overlayContext.strokeStyle = '#2f6fed';
  overlayContext.lineWidth = 2 * displayScale();
  overlayContext.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
  overlayContext.restore();
}

function hoverEraser(event) {
  clearOverlay();
  const i = Marks.hitTest(doc.marks, basePoint(event), 6 * displayScale());
  if (i >= 0) outlineMark(doc.marks[i]);
}

function startDrag(event) {
  if (imageCanvas.width === 0 || event.button > 0) return;
  const point = basePoint(event);
  if (tool === 'text') return addText(point);
  if (tool === 'eraser') {
    const i = Marks.hitTest(doc.marks, point, 6 * displayScale());
    if (i >= 0) {
      doc.marks.splice(i, 1);
      commit();
    }
    return;
  }
  pointerDown = true;
  overlayCanvas.setPointerCapture(event.pointerId);
  pointerStart = point;
  path = [point];
}

function moveDrag(event) {
  if (!pointerDown) {
    if (tool === 'eraser') hoverEraser(event);
    return;
  }
  const point = basePoint(event);
  path.push(point);
  clearOverlay();
  if (tool === 'crop') {
    const r = { x: pointerStart.x - doc.crop.x, y: pointerStart.y - doc.crop.y, w: point.x - pointerStart.x, h: point.y - pointerStart.y };
    overlayContext.fillStyle = 'rgba(47,111,237,.18)';
    overlayContext.fillRect(r.x, r.y, r.w, r.h);
    overlayContext.strokeStyle = '#2f6fed';
    overlayContext.lineWidth = Math.max(2, displayScale());
    overlayContext.strokeRect(r.x, r.y, r.w, r.h);
  } else if (tool === 'mosaic') {
    overlayContext.save();
    overlayContext.translate(-doc.crop.x, -doc.crop.y);
    overlayContext.fillStyle = 'rgba(0,0,0,.18)';
    overlayContext.fillRect(pointerStart.x, pointerStart.y, point.x - pointerStart.x, point.y - pointerStart.y);
    overlayContext.restore();
  } else drawMark(overlayContext, draftMark(point));
}

function endDrag(event) {
  if (!pointerDown) return;
  const point = basePoint(event);
  pointerDown = false;
  clearOverlay();
  if (tool === 'crop') return cropTo(pointerStart, point);
  const m = draftMark(point);
  if (m.type !== 'brush') {
    const b = Marks.bounds(m);
    if (b.w < 3 && b.h < 3) return; // 只是点了一下，不算标记
  }
  doc.marks.push(m);
  commit();
}

document.querySelectorAll('[data-tool]').forEach((button) => button.addEventListener('click', () => setTool(button.dataset.tool)));
overlayCanvas.addEventListener('pointerdown', startDrag);
overlayCanvas.addEventListener('pointermove', moveDrag);
overlayCanvas.addEventListener('pointerup', endDrag);
overlayCanvas.addEventListener('pointercancel', endDrag);
overlayCanvas.addEventListener('pointerleave', () => {
  if (!pointerDown && tool === 'eraser') clearOverlay();
});
$('undo').addEventListener('click', undo);
$('redo').addEventListener('click', redo);
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || $('editorPanel').hidden) return;
  const key = e.key.toLowerCase();
  if (key === 'z' && !e.shiftKey) {
    e.preventDefault();
    undo();
  } else if ((key === 'z' && e.shiftKey) || key === 'y') {
    e.preventDefault();
    redo();
  }
});
$('captureArea').addEventListener('click', startAreaShot);
$('retake').addEventListener('click', startAreaShot);
$('captureVisible').addEventListener('click', () => captureVisible().catch((e) => say('screenshotCaptureError', e.message)));
$('captureFull').addEventListener('click', async () => {
  $('captureVisible').disabled = true;
  $('captureFull').disabled = true;
  say('screenshotCaptureLoading');
  try {
    await captureFullPage();
    say('');
  } catch (e) {
    say('screenshotCaptureError', e.message);
  } finally {
    $('captureVisible').disabled = false;
    $('captureFull').disabled = false;
  }
});
$('save').addEventListener('click', () => {
  render();
  imageCanvas.toBlob((blob) => {
    if (!blob) return say('screenshotCaptureError', 'image export failed');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `highlight-notes-${new Date().toISOString().slice(0, 10)}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
});
$('back').addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'closeScreenshotEditor', tabId: activeTab.id });
});
chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'shotReady' && activeTab && msg.tabId === activeTab.id) takePending();
});

(async function init() {
  const settings = await HN.store.settings();
  HN.setLang(settings.language || 'auto');
  HN.applyI18n(document);
  document.title = HN.t('screenshotTitle');
  [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab || !/^(https?|file):/.test(activeTab.url || '')) {
    $('captureArea').disabled = true;
    $('captureVisible').disabled = true;
    $('captureFull').disabled = true;
    say('screenshotUnavailable');
    return;
  }
  await takePending();
})();

globalThis.__hnEditor = { get doc() { return doc; }, get historyIndex() { return historyIndex; }, get historyLength() { return history.length; }, undo, redo, load: loadDataUrl };

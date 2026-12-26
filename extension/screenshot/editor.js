const HN = globalThis.HN;
const Marks = globalThis.HNMarks;
const Draw = globalThis.HNDraw;
const $ = (id) => document.getElementById(id);
const imageCanvas = $('image');
const imageContext = imageCanvas.getContext('2d', { willReadFrequently: true });
const overlayCanvas = $('overlay');
const overlayContext = overlayCanvas.getContext('2d');
const canvasWrap = $('canvasWrap');
let activeTab;
// 从侧边栏点开一条截图笔记时是 editor.html?note=<id>：「存为笔记」更新这条笔记，不再新建
let noteId = new URLSearchParams(location.search).get('note') || null;
const openedFromNote = !!noteId;
let source = null; // 截图来自哪一页：{ url, pageTitle, site, pos }
let tool = 'crop';
let pointerStart = null;
let path = [];
let pointerDown = false;
let selected = -1; // 选中的标记，可以拖动
let dragMode = null;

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
  selected = -1;
  document.querySelectorAll('[data-tool]').forEach((button) => button.classList.toggle('active', button.dataset.tool === name));
  overlayCanvas.style.cursor = name === 'text' ? 'text' : name === 'eraser' ? 'pointer' : 'crosshair';
  $('hint').hidden = false;
  $('hint').textContent = HN.t(name === 'eraser' ? 'shotEraserHint' : 'screenshotSelectHint');
  render();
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
  selected = -1;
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

function view() {
  return { ox: doc.crop.x, oy: doc.crop.y, s: 1 };
}

// 和网页上的截图框用同一套画法
function drawMark(ctx, m) {
  Draw.drawMark(ctx, m, view());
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
  if (selected >= 0 && doc.marks[selected]) Draw.decorate(overlayContext, doc.marks[selected], view(), displayScale());
  updateButtons();
}

function setBase(source, marks) {
  base.width = source.width;
  base.height = source.height;
  base.getContext('2d').drawImage(source, 0, 0);
  // 在网页上先画好的标记跟着带过来，照样能拖、能删
  const carried = Marks.clean(marks || []).map((m) => (m.type === 'text' && !m.w ? { ...m, w: Draw.measure(m.text, m.size) } : m));
  selected = -1;
  doc = { crop: { x: 0, y: 0, w: base.width, h: base.height }, marks: carried };
  history = [];
  historyIndex = -1;
  imageCanvas.width = 0;
  commit();
  $('capturePanel').hidden = true;
  $('editorPanel').hidden = false;
  setTool('crop');
}

async function loadDataUrl(dataUrl, marks) {
  const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
  setBase(bitmap, marks);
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
  await loadDataUrl(res.dataUrl, res.marks);
  source = res.source || null;
  setNoteId(null); // 新截的图存成新笔记
  say('');
  return true;
}

function addText(point) {
  const text = window.prompt(HN.t('screenshotTextPrompt'));
  if (!text) return;
  const size = Math.max(16, displayScale() * 18);
  doc.marks.push({ type: 'text', x: point.x, y: point.y, text, size, w: Draw.measure(text, size), color: $('color').value, width: 0 });
  selected = doc.marks.length - 1;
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
  if (tool !== 'crop' && tool !== 'eraser') {
    const tol = 6 * displayScale();
    const sel = doc.marks[selected];
    const id = sel ? Marks.handleAt(sel, point, tol + 3 * displayScale()) : null;
    const i = id ? selected : Marks.hitTest(doc.marks, point, tol);
    if (i >= 0) {
      // 点中画好的标记：拖动它；点中箭头两端或方框四角：改形状
      selected = i;
      const m = doc.marks[i];
      dragMode = id ? { kind: 'handle', id, start: point, anchor: Marks.anchorFor(m, id), moved: false } : { kind: 'move', start: point, orig: JSON.parse(JSON.stringify(m)), moved: false };
      pointerDown = true;
      overlayCanvas.setPointerCapture(event.pointerId);
      render();
      return;
    }
    if (selected >= 0) {
      selected = -1;
      render();
    }
  }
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

function applyDrag(point) {
  const m = doc.marks[selected];
  if (dragMode.kind === 'move') {
    const dx = point.x - dragMode.start.x;
    const dy = point.y - dragMode.start.y;
    if (Math.abs(dx) + Math.abs(dy) > 2 * displayScale()) dragMode.moved = true;
    if (dragMode.moved) doc.marks[selected] = Marks.move(JSON.parse(JSON.stringify(dragMode.orig)), dx, dy);
  } else {
    if (Math.abs(point.x - dragMode.start.x) + Math.abs(point.y - dragMode.start.y) > 2 * displayScale()) dragMode.moved = true;
    if (dragMode.moved) Marks.setHandle(m, dragMode.id, point, dragMode.anchor);
  }
}

function moveDrag(event) {
  if (!pointerDown) {
    if (tool === 'eraser') return hoverEraser(event);
    if (tool !== 'crop') {
      const p = basePoint(event);
      const sel = doc.marks[selected];
      const onHandle = sel && Marks.handleAt(sel, p, 9 * displayScale());
      overlayCanvas.style.cursor = onHandle ? 'grab' : Marks.hitTest(doc.marks, p, 6 * displayScale()) >= 0 ? 'move' : tool === 'text' ? 'text' : 'crosshair';
    }
    return;
  }
  const point = basePoint(event);
  if (dragMode) {
    applyDrag(point);
    render();
    return;
  }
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
  if (dragMode) {
    applyDrag(point);
    const moved = dragMode.moved;
    dragMode = null;
    if (moved) commit();
    else render();
    return;
  }
  clearOverlay();
  if (tool === 'crop') return cropTo(pointerStart, point);
  const m = draftMark(point);
  if (m.type !== 'brush') {
    const b = Marks.bounds(m);
    if (b.w < 3 && b.h < 3) return; // 只是点了一下，不算标记
  }
  doc.marks.push(m);
  selected = doc.marks.length - 1; // 刚画好的直接选中，马上可以拖
  commit();
}

function deleteSelected() {
  if (selected < 0) return;
  doc.marks.splice(selected, 1);
  selected = -1;
  commit();
}

// 选中标记后换颜色、粗细，直接改这个标记
$('color').addEventListener('input', () => {
  const m = doc.marks[selected];
  if (!m || m.color === $('color').value) return;
  m.color = $('color').value;
  commit();
});
$('brushSize').addEventListener('change', () => {
  const m = doc.marks[selected];
  if (!m || m.type === 'text' || m.type === 'mosaic') return;
  m.width = Number($('brushSize').value) * displayScale();
  commit();
});
overlayCanvas.addEventListener('dblclick', (event) => {
  const i = Marks.hitTest(doc.marks, basePoint(event), 6 * displayScale());
  if (i < 0 || doc.marks[i].type !== 'text') return;
  const m = doc.marks[i];
  const text = window.prompt(HN.t('screenshotTextPrompt'), m.text);
  if (text == null || text === m.text) return;
  if (!text) doc.marks.splice(i, 1);
  else {
    m.text = text;
    m.w = Draw.measure(text, m.size);
  }
  selected = -1;
  commit();
});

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
  if ($('editorPanel').hidden) return;
  const inField = e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'color';
  if (!inField && (e.key === 'Delete' || e.key === 'Backspace') && selected >= 0) {
    e.preventDefault();
    return deleteSelected();
  }
  if (e.key === 'Escape' && selected >= 0) {
    selected = -1;
    return render();
  }
  if (!(e.ctrlKey || e.metaKey)) return;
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
function setNoteId(id) {
  noteId = id;
  try {
    window.history.replaceState(null, '', id ? '?note=' + encodeURIComponent(id) : location.pathname);
  } catch (_) {}
}

function tabSource() {
  if (source && source.url) return source;
  const url = activeTab && activeTab.url ? HN.normalizeUrl(activeTab.url) : '';
  return { url, pageTitle: (activeTab && activeTab.title) || url, site: HN.siteOf(url), pos: 0 };
}

async function saveNote() {
  render();
  try {
    const { note, created } = await HN.shots.save(imageCanvas, Object.assign({}, tabSource(), noteId ? { id: noteId } : {}));
    setNoteId(note.id);
    say(created ? 'shotNoteSaved' : 'shotNoteUpdated');
  } catch (e) {
    say('shotNoteFailed', (e && e.message) || String(e));
  }
}

function copyImage() {
  render();
  if (!navigator.clipboard || !navigator.clipboard.write || typeof ClipboardItem !== 'function') return say('shotCopyImageFailed');
  const blob = new Promise((resolve) => imageCanvas.toBlob((b) => resolve(b), 'image/png'));
  navigator.clipboard
    .write([new ClipboardItem({ 'image/png': blob })])
    .then(() => say('shotImageCopied'))
    .catch(() => say('shotCopyImageFailed'));
}

// 打开一条已存的截图笔记：原图当底图，可以继续标注、复制或保存
async function openNote(id) {
  const dataUrl = await HN.shots.get(id);
  if (!dataUrl) {
    setNoteId(null);
    say('shotMissing');
    return false;
  }
  await loadDataUrl(dataUrl, []);
  say('shotEditing');
  return true;
}

$('saveNote').addEventListener('click', saveNote);
$('copyImg').addEventListener('click', copyImage);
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
  // 截完图打开的编辑页要把这个标签页的侧边栏换回笔记列表；从笔记点开的直接回去
  if (!openedFromNote && activeTab) await chrome.runtime.sendMessage({ type: 'closeScreenshotEditor', tabId: activeTab.id }).catch(() => null);
  location.href = '../sidepanel/sidepanel.html';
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
  if (noteId && (await openNote(noteId))) return;
  if (!activeTab || !/^(https?|file):/.test(activeTab.url || '')) {
    $('captureArea').disabled = true;
    $('captureVisible').disabled = true;
    $('captureFull').disabled = true;
    say('screenshotUnavailable');
    return;
  }
  await takePending();
})();

globalThis.__hnEditor = { get selected() { return selected; }, get doc() { return doc; }, get historyIndex() { return historyIndex; }, get historyLength() { return history.length; }, undo, redo, load: loadDataUrl, saveNote, openNote, get noteId() { return noteId; } };

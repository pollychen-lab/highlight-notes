const HN = globalThis.HN;
const $ = (id) => document.getElementById(id);
const imageCanvas = $('image');
const imageContext = imageCanvas.getContext('2d', { willReadFrequently: true });
const overlayCanvas = $('overlay');
const overlayContext = overlayCanvas.getContext('2d');
const stage = $('stage');
const canvasWrap = $('canvasWrap');
let activeTab;
let tool = 'crop';
let pointerStart = null;
let path = [];
let pointerDown = false;

function say(key, ...args) {
  $('status').textContent = HN.t(key, ...args);
}

function setTool(name) {
  tool = name;
  document.querySelectorAll('[data-tool]').forEach((button) => button.classList.toggle('active', button.dataset.tool === name));
  overlayCanvas.style.cursor = name === 'text' ? 'text' : name === 'crop' ? 'crosshair' : 'crosshair';
}

function layoutCanvas() {
  canvasWrap.style.aspectRatio = `${imageCanvas.width} / ${imageCanvas.height}`;
  overlayCanvas.width = imageCanvas.width;
  overlayCanvas.height = imageCanvas.height;
}

function canvasPoint(event) {
  const bounds = overlayCanvas.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(imageCanvas.width, ((event.clientX - bounds.left) * imageCanvas.width) / bounds.width)),
    y: Math.max(0, Math.min(imageCanvas.height, ((event.clientY - bounds.top) * imageCanvas.height) / bounds.height)),
  };
}

function clearOverlay() {
  overlayContext.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
}

function strokeStyle(target = overlayContext) {
  target.strokeStyle = $('color').value;
  target.fillStyle = $('color').value;
  target.lineWidth = Number($('brushSize').value) * Math.max(1, imageCanvas.width / overlayCanvas.getBoundingClientRect().width);
  target.lineCap = 'round';
  target.lineJoin = 'round';
}

function drawShape(from, to, target = overlayContext) {
  const width = to.x - from.x;
  const height = to.y - from.y;
  target.beginPath();
  if (tool === 'rectangle') target.rect(from.x, from.y, width, height);
  if (tool === 'ellipse') target.ellipse(from.x + width / 2, from.y + height / 2, Math.abs(width / 2), Math.abs(height / 2), 0, 0, Math.PI * 2);
  if (tool === 'arrow') {
    const angle = Math.atan2(height, width);
    const head = Math.max(12, target.lineWidth * 3);
    target.moveTo(from.x, from.y);
    target.lineTo(to.x, to.y);
    target.lineTo(to.x - head * Math.cos(angle - Math.PI / 6), to.y - head * Math.sin(angle - Math.PI / 6));
    target.moveTo(to.x, to.y);
    target.lineTo(to.x - head * Math.cos(angle + Math.PI / 6), to.y - head * Math.sin(angle + Math.PI / 6));
  }
  target.stroke();
}

function crop(from, to) {
  const left = Math.round(Math.min(from.x, to.x));
  const top = Math.round(Math.min(from.y, to.y));
  const width = Math.round(Math.abs(to.x - from.x));
  const height = Math.round(Math.abs(to.y - from.y));
  if (width < 8 || height < 8) return;
  const pixels = imageContext.getImageData(left, top, width, height);
  imageCanvas.width = width;
  imageCanvas.height = height;
  imageContext.putImageData(pixels, 0, 0);
  layoutCanvas();
  setTool('arrow');
  $('hint').hidden = true;
}

function mosaic(from, to) {
  const left = Math.round(Math.min(from.x, to.x));
  const top = Math.round(Math.min(from.y, to.y));
  const width = Math.round(Math.abs(to.x - from.x));
  const height = Math.round(Math.abs(to.y - from.y));
  if (width < 8 || height < 8) return;
  const block = Math.max(8, Math.round(imageCanvas.width / overlayCanvas.getBoundingClientRect().width * 7));
  const source = imageContext.getImageData(left, top, width, height);
  const small = document.createElement('canvas');
  small.width = Math.max(1, Math.ceil(width / block));
  small.height = Math.max(1, Math.ceil(height / block));
  const smallContext = small.getContext('2d');
  const full = document.createElement('canvas');
  full.width = width;
  full.height = height;
  full.getContext('2d').putImageData(source, 0, 0);
  smallContext.drawImage(full, 0, 0, small.width, small.height);
  imageContext.imageSmoothingEnabled = false;
  imageContext.drawImage(small, left, top, width, height);
  imageContext.imageSmoothingEnabled = true;
}

async function captureImage(dataUrl) {
  const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
  imageCanvas.width = bitmap.width;
  imageCanvas.height = bitmap.height;
  imageContext.drawImage(bitmap, 0, 0);
  bitmap.close();
  layoutCanvas();
  $('capturePanel').hidden = true;
  $('editorPanel').hidden = false;
  $('hint').hidden = false;
  setTool('crop');
}

async function captureVisible() {
  const dataUrl = await chrome.tabs.captureVisibleTab(activeTab.windowId, { format: 'png' });
  await captureImage(dataUrl);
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
  imageCanvas.width = Math.max(1, Math.floor(rawWidth * scale));
  imageCanvas.height = Math.max(1, Math.floor(rawHeight * scale));
  imageContext.clearRect(0, 0, imageCanvas.width, imageCanvas.height);

  await chrome.tabs.sendMessage(activeTab.id, { type: 'screenshotStart' }, { frameId: 0 });
  try {
    for (const y of yPositions) {
      for (const x of xPositions) {
        await chrome.tabs.sendMessage(activeTab.id, { type: 'screenshotScroll', x, y }, { frameId: 0 });
        const dataUrl = await chrome.tabs.captureVisibleTab(activeTab.windowId, { format: 'png' });
        const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
        const actualScale = bitmap.width / metrics.viewportWidth;
        imageContext.drawImage(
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
  layoutCanvas();
  $('capturePanel').hidden = true;
  $('editorPanel').hidden = false;
  $('hint').hidden = false;
  setTool('crop');
}

function pointText(point) {
  const text = window.prompt(HN.t('screenshotTextPrompt'));
  if (!text) return;
  imageContext.save();
  imageContext.fillStyle = $('color').value;
  const fontSize = Math.max(16, imageCanvas.width / overlayCanvas.getBoundingClientRect().width * 18);
  imageContext.font = `${fontSize}px sans-serif`;
  imageContext.textBaseline = 'top';
  text.split('\n').forEach((line, index) => imageContext.fillText(line, point.x, point.y + index * fontSize * 1.25));
  imageContext.restore();
}

function startDrag(event) {
  if (imageCanvas.width === 0) return;
  pointerDown = true;
  overlayCanvas.setPointerCapture(event.pointerId);
  pointerStart = canvasPoint(event);
  path = [pointerStart];
  if (tool === 'text') {
    pointText(pointerStart);
    pointerDown = false;
    return;
  }
  clearOverlay();
  strokeStyle();
  if (tool === 'brush') {
    overlayContext.beginPath();
    overlayContext.moveTo(pointerStart.x, pointerStart.y);
  }
}

function moveDrag(event) {
  if (!pointerDown) return;
  const point = canvasPoint(event);
  path.push(point);
  clearOverlay();
  strokeStyle();
  if (tool === 'brush') {
    overlayContext.beginPath();
    overlayContext.moveTo(path[0].x, path[0].y);
    path.slice(1).forEach((p) => overlayContext.lineTo(p.x, p.y));
    overlayContext.stroke();
  } else if (tool === 'crop') {
    overlayContext.fillStyle = 'rgba(47,111,237,.18)';
    overlayContext.fillRect(pointerStart.x, pointerStart.y, point.x - pointerStart.x, point.y - pointerStart.y);
    overlayContext.strokeStyle = '#2f6fed';
    overlayContext.lineWidth = Math.max(2, imageCanvas.width / overlayCanvas.getBoundingClientRect().width);
    overlayContext.strokeRect(pointerStart.x, pointerStart.y, point.x - pointerStart.x, point.y - pointerStart.y);
  } else if (tool === 'mosaic') {
    overlayContext.fillStyle = 'rgba(0,0,0,.18)';
    overlayContext.fillRect(pointerStart.x, pointerStart.y, point.x - pointerStart.x, point.y - pointerStart.y);
    overlayContext.strokeStyle = $('color').value;
    overlayContext.strokeRect(pointerStart.x, pointerStart.y, point.x - pointerStart.x, point.y - pointerStart.y);
  } else drawShape(pointerStart, point);
}

function endDrag(event) {
  if (!pointerDown) return;
  const point = canvasPoint(event);
  pointerDown = false;
  clearOverlay();
  if (tool === 'crop') return crop(pointerStart, point);
  if (tool === 'mosaic') return mosaic(pointerStart, point);
  imageContext.save();
  strokeStyle(imageContext);
  if (tool === 'brush') {
    imageContext.beginPath();
    imageContext.moveTo(path[0].x, path[0].y);
    path.slice(1).forEach((p) => imageContext.lineTo(p.x, p.y));
    imageContext.stroke();
  } else drawShape(pointerStart, point, imageContext);
  imageContext.restore();
}

document.querySelectorAll('[data-tool]').forEach((button) => button.addEventListener('click', () => setTool(button.dataset.tool)));
overlayCanvas.addEventListener('pointerdown', startDrag);
overlayCanvas.addEventListener('pointermove', moveDrag);
overlayCanvas.addEventListener('pointerup', endDrag);
overlayCanvas.addEventListener('pointercancel', endDrag);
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

(async function init() {
  const settings = await HN.store.settings();
  HN.applyI18n(document);
  document.title = HN.t('screenshotTitle');
  [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab || !/^https?:/.test(activeTab.url || '')) {
    $('captureVisible').disabled = true;
    $('captureFull').disabled = true;
    say('screenshotUnavailable');
  }
  HN.setLang(settings.language || 'auto');
  HN.applyI18n(document);
})();

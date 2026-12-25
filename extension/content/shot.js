// 截图选区：先在网页上拖出区域，再选「截取」或「滚动截取」。
// 滚动截取时用户自己滚动页面，右侧预览实时拼接已截到的部分。
(function () {
  'use strict';
  if (window !== window.top || window.__hnShot) return;
  window.__hnShot = true;
  const HN = globalThis.HN;
  const T = (k, ...a) => (HN && HN.t ? HN.t(k, ...a) : k);
  const MAX_DEVICE_HEIGHT = 20000;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

  let ui = null; // 当前这一次截图的全部状态

  const CSS = `
  :host { all: initial; }
  .root { position: fixed; inset: 0; z-index: 2147483647; cursor: crosshair; font: 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif; }
  .root.scrolling { pointer-events: none; cursor: default; }
  .dim { position: absolute; inset: 0; background: rgba(15, 23, 42, .38); }
  .hint { position: absolute; left: 50%; top: 18px; transform: translateX(-50%); background: #111827; color: #fff; padding: 7px 12px; border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,.25); white-space: nowrap; pointer-events: none; }
  .sel { position: absolute; box-shadow: 0 0 0 99999px rgba(15, 23, 42, .38); outline: 2px solid #2f6fed; outline-offset: 1px; pointer-events: none; }
  .scrolling .sel { outline-style: dashed; }
  .size { position: absolute; transform: translateY(-100%); margin-top: -6px; background: #2f6fed; color: #fff; padding: 1px 6px; border-radius: 4px; font-size: 11px; pointer-events: none; white-space: nowrap; }
  .bar { position: absolute; display: flex; gap: 6px; align-items: center; background: #fff; color: #111827; padding: 6px; border-radius: 9px; box-shadow: 0 6px 22px rgba(0,0,0,.28); pointer-events: auto; cursor: default; white-space: nowrap; }
  .bar button { all: unset; padding: 6px 10px; border-radius: 6px; background: #f3f4f6; color: #111827; cursor: pointer; font: inherit; }
  .bar button:hover { background: #e5e7eb; }
  .bar button.primary { background: #2f6fed; color: #fff; }
  .bar button.primary:hover { background: #2559c9; }
  .bar .msg { color: #4b5563; padding: 0 4px; }
  .preview { position: absolute; width: 190px; max-height: 70vh; display: flex; flex-direction: column; background: #fff; border-radius: 9px; box-shadow: 0 6px 22px rgba(0,0,0,.28); overflow: hidden; pointer-events: auto; cursor: default; }
  .preview .title { padding: 6px 9px; color: #111827; font-weight: 600; border-bottom: 1px solid #e5e7eb; }
  .preview .scroll { overflow: auto; background: #e8eaed; }
  .preview .clip { overflow: hidden; width: 100%; }
  .preview canvas { display: block; width: 100%; height: auto; }
  .hidden { visibility: hidden !important; }
  `;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function start() {
    if (ui) return;
    const host = el('div');
    host.setAttribute('data-hn-shot', '');
    const shadow = host.attachShadow({ mode: 'open' });
    const style = el('style');
    style.textContent = CSS;
    const root = el('div', 'root');
    const dim = el('div', 'dim');
    const hint = el('div', 'hint', T('shotDragHint'));
    root.append(dim, hint);
    shadow.append(style, root);
    document.documentElement.appendChild(host);
    ui = { host, root, dim, hint, sel: null, size: null, bar: null, preview: null, rect: null, drag: null, mode: 'select' };
    root.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey, true);
  }

  function cleanup() {
    if (!ui) return;
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('scroll', onScroll, true);
    if (ui.scroll) document.documentElement.style.scrollBehavior = ui.scroll.savedBehavior;
    ui.host.remove();
    ui = null;
  }

  function onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cleanup();
    }
  }

  function clampRect(a, b) {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const x1 = Math.max(0, Math.min(W, Math.min(a.x, b.x)));
    const y1 = Math.max(0, Math.min(H, Math.min(a.y, b.y)));
    const x2 = Math.max(0, Math.min(W, Math.max(a.x, b.x)));
    const y2 = Math.max(0, Math.min(H, Math.max(a.y, b.y)));
    return { left: x1, top: y1, width: x2 - x1, height: y2 - y1 };
  }

  function drawSel() {
    const r = ui.rect;
    if (!ui.sel) {
      ui.sel = el('div', 'sel');
      ui.size = el('div', 'size');
      ui.root.append(ui.sel, ui.size);
    }
    ui.dim.hidden = true;
    Object.assign(ui.sel.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    Object.assign(ui.size.style, { left: r.left + 'px', top: Math.max(22, r.top) + 'px' });
    ui.size.textContent = `${Math.round(r.width)} × ${Math.round(r.height)}`;
  }

  function onDown(e) {
    if (!ui || ui.mode !== 'select' || e.button !== 0) return;
    if (ui.bar && ui.bar.contains(e.composedPath()[0])) return;
    e.preventDefault();
    if (ui.bar) {
      ui.bar.remove();
      ui.bar = null;
    }
    ui.hint.hidden = true;
    const p = { x: e.clientX, y: e.clientY };
    ui.drag = p;
    ui.rect = clampRect(p, p);
    ui.root.setPointerCapture(e.pointerId);
    const move = (ev) => {
      ui.rect = clampRect(ui.drag, { x: ev.clientX, y: ev.clientY });
      drawSel();
    };
    const up = (ev) => {
      ui.root.removeEventListener('pointermove', move);
      ui.root.removeEventListener('pointerup', up);
      ui.root.removeEventListener('pointercancel', up);
      if (!ui) return;
      ui.rect = clampRect(ui.drag, { x: ev.clientX, y: ev.clientY });
      ui.drag = null;
      if (ui.rect.width < 8 || ui.rect.height < 8) {
        if (ui.sel) {
          ui.sel.remove();
          ui.size.remove();
          ui.sel = ui.size = null;
        }
        ui.dim.hidden = false;
        ui.hint.hidden = false;
        return;
      }
      drawSel();
      showSelectBar();
    };
    ui.root.addEventListener('pointermove', move);
    ui.root.addEventListener('pointerup', up);
    ui.root.addEventListener('pointercancel', up);
  }

  function button(label, cls, fn) {
    const b = el('button', cls, label);
    b.type = 'button';
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      fn();
    });
    return b;
  }

  // 工具条放在选区下方；放不下就放上方；再放不下就放在选区里面的右下角
  function placeBar(bar) {
    const r = ui.rect;
    ui.root.appendChild(bar);
    const bw = bar.offsetWidth;
    const bh = bar.offsetHeight;
    const W = window.innerWidth;
    const H = window.innerHeight;
    let top = r.top + r.height + 8;
    if (top + bh > H - 4) top = r.top - bh - 8;
    if (top < 4) top = Math.max(4, r.top + r.height - bh - 8);
    const left = Math.max(4, Math.min(W - bw - 4, r.left + r.width - bw));
    Object.assign(bar.style, { left: left + 'px', top: top + 'px' });
  }

  function showSelectBar() {
    const bar = el('div', 'bar');
    bar.append(
      button(T('shotCancel'), '', cleanup),
      button(T('shotScroll'), '', startScroll),
      button(T('shotCapture'), 'primary', captureRegion)
    );
    ui.bar = bar;
    placeBar(bar);
  }

  function overlaps(node) {
    if (!node) return false;
    const a = node.getBoundingClientRect();
    const r = ui.rect;
    return !(a.right <= r.left || a.left >= r.left + r.width || a.bottom <= r.top || a.top >= r.top + r.height);
  }

  // 截图前把会挡住选区的界面临时藏起来；选区边框和暗色遮罩都在选区外面，不用藏
  async function grab() {
    const hide = [ui.bar, ui.preview, ui.size].filter((n) => n && overlaps(n));
    hide.forEach((n) => n.classList.add('hidden'));
    await frame();
    await frame();
    await sleep(30);
    let res;
    try {
      res = await chrome.runtime.sendMessage({ type: 'shotCaptureVisible' });
    } finally {
      hide.forEach((n) => n.classList.remove('hidden'));
    }
    if (!res || !res.dataUrl) throw new Error((res && res.error) || 'capture failed');
    const img = await loadImage(res.dataUrl);
    return { img, scale: img.width / window.innerWidth };
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('image decode failed'));
      img.src = src;
    });
  }

  function say(text) {
    if (ui && ui.msg) ui.msg.textContent = text;
  }

  async function captureRegion() {
    if (!ui || ui.busy) return;
    ui.busy = true;
    try {
      const { img, scale } = await grab();
      const r = ui.rect;
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(r.width * scale));
      c.height = Math.max(1, Math.round(r.height * scale));
      c.getContext('2d').drawImage(img, r.left * scale, r.top * scale, c.width, c.height, 0, 0, c.width, c.height);
      await finish(c);
    } catch (e) {
      ui && (ui.busy = false);
      alertError(e);
    }
  }

  function alertError(e) {
    const text = T('screenshotCaptureError', (e && e.message) || String(e));
    if (ui && ui.msg) say(text);
    else window.alert(text);
  }

  async function finish(canvas) {
    const dataUrl = canvas.toDataURL('image/png');
    cleanup();
    const res = await chrome.runtime.sendMessage({ type: 'shotDone', dataUrl }).catch(() => null);
    if (!res || !res.ok) window.alert(T('shotOpenEditorFail'));
  }

  // ---------------- 滚动截取 ----------------
  async function startScroll() {
    if (!ui || ui.busy) return;
    ui.mode = 'scroll';
    ui.root.classList.add('scrolling');
    ui.bar.remove();
    const bar = el('div', 'bar');
    ui.msg = el('span', 'msg', T('shotScrollHint'));
    bar.append(ui.msg, button(T('shotCancel'), '', cleanup), button(T('shotDone'), 'primary', finishScroll));
    ui.bar = bar;
    placeBar(bar);

    const preview = el('div', 'preview');
    const title = el('div', 'title', T('shotPreview'));
    const scroller = el('div', 'scroll');
    const clip = el('div', 'clip');
    const canvas = document.createElement('canvas');
    clip.appendChild(canvas);
    scroller.appendChild(clip);
    preview.append(title, scroller);
    ui.root.appendChild(preview);
    ui.preview = preview;
    placePreview();

    const r = ui.rect;
    ui.scroll = {
      savedBehavior: document.documentElement.style.scrollBehavior,
      canvas,
      clip,
      scroller,
      scale: 0,
      originDoc: window.scrollY + r.top, // 拼接图第 0 行对应的文档位置（CSS 像素）
      coveredBottom: window.scrollY + r.top, // 已截到的最下沿
      x: window.scrollX,
      pending: false,
      running: false,
      full: false,
    };
    document.documentElement.style.scrollBehavior = 'auto';
    window.addEventListener('scroll', onScroll, true);
    await pump(); // 先截当前这一屏
  }

  function placePreview() {
    const r = ui.rect;
    const p = ui.preview;
    const W = window.innerWidth;
    const pw = 190;
    let left;
    if (W - (r.left + r.width) >= pw + 16) left = r.left + r.width + 12;
    else if (r.left >= pw + 16) left = r.left - pw - 12;
    else left = W - pw - 10; // 放不下就盖在选区上，截图时会临时藏起来
    Object.assign(p.style, { left: left + 'px', top: Math.max(10, Math.min(r.top, window.innerHeight * 0.3 - 10)) + 'px' });
  }

  let scrollTimer = 0;
  function onScroll(e) {
    if (!ui || !ui.scroll) return;
    if (e.target !== document && e.target !== document.documentElement && e.target !== window) return;
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => pump(), 140);
  }

  // 把截到的这一屏里还没有的部分接到拼接图下面
  function ensureHeight(s, deviceHeight) {
    const c = s.canvas;
    if (deviceHeight <= c.height) return;
    const grown = document.createElement('canvas');
    grown.width = c.width;
    grown.height = Math.min(MAX_DEVICE_HEIGHT, Math.max(deviceHeight, c.height + Math.round(ui.rect.height * s.scale * 2)));
    if (c.height) grown.getContext('2d').drawImage(c, 0, 0);
    s.clip.replaceChild(grown, c);
    s.canvas = grown;
  }

  function addShot(img, scale, scrollY) {
    const s = ui.scroll;
    const r = ui.rect;
    if (!s.scale) {
      s.scale = scale;
      s.canvas.width = Math.max(1, Math.round(r.width * scale));
      s.canvas.height = 0;
    }
    const viewTop = scrollY + r.top;
    const viewBottom = viewTop + r.height;
    const from = Math.max(s.coveredBottom, viewTop);
    let to = viewBottom;
    if (to <= from) return;
    const maxDoc = s.originDoc + MAX_DEVICE_HEIGHT / s.scale;
    if (to > maxDoc) {
      to = maxDoc;
      s.full = true;
    }
    if (to <= from) return;
    const destTop = Math.round((from - s.originDoc) * s.scale);
    const destBottom = Math.round((to - s.originDoc) * s.scale);
    ensureHeight(s, destBottom);
    const sy = Math.round((r.top + (from - viewTop)) * scale);
    s.canvas.getContext('2d').drawImage(img, Math.round(r.left * scale), sy, s.canvas.width, destBottom - destTop, 0, destTop, s.canvas.width, destBottom - destTop);
    s.coveredBottom = to;
    // 画布按块预留了高度，预览只露出已经截到的部分
    s.clip.style.aspectRatio = `${s.canvas.width} / ${destBottom}`;
    s.clip.dataset.rows = String(destBottom);
    s.scroller.scrollTop = s.scroller.scrollHeight;
  }

  async function settle() {
    await frame();
    await frame();
    await sleep(120);
  }

  // 截图有频率限制，所以排队进行；滚得太快留下的空隙，会先自动滚回去补上
  async function pump() {
    const s = ui && ui.scroll;
    if (!s) return;
    if (s.running) {
      s.pending = true;
      return;
    }
    s.running = true;
    try {
      do {
        s.pending = false;
        if (s.full) break;
        const userY = window.scrollY;
        const r = ui.rect;
        let moved = false;
        while (ui && ui.scroll === s && !s.full && userY + r.top > s.coveredBottom + 0.5) {
          const fillY = Math.max(0, s.coveredBottom - r.top);
          window.scrollTo(s.x, fillY);
          moved = true;
          await settle();
          const realY = window.scrollY;
          const before = s.coveredBottom;
          const shot = await grab();
          addShot(shot.img, shot.scale, realY);
          if (s.coveredBottom <= before + 0.5) break; // 没有前进（页面不让滚到那里），别死循环
        }
        if (!ui || ui.scroll !== s) return;
        if (moved) {
          window.scrollTo(s.x, userY);
          await settle();
        }
        const y = window.scrollY;
        const shot = await grab();
        if (!ui || ui.scroll !== s) return;
        addShot(shot.img, shot.scale, y);
        const px = Math.round((s.coveredBottom - s.originDoc) * s.scale);
        say(s.full ? T('shotMaxReached') : T('shotScrollHint') + ` · ${Math.round(ui.rect.width * s.scale)}×${px}`);
      } while (s.pending && ui && ui.scroll === s);
    } catch (e) {
      alertError(e);
    } finally {
      s.running = false;
    }
  }

  async function finishScroll() {
    const s = ui && ui.scroll;
    if (!s) return;
    while (s.running) await sleep(50);
    if (!ui || ui.scroll !== s) return;
    const h = Math.round((s.coveredBottom - s.originDoc) * s.scale);
    if (h < 1) return cleanup();
    const out = document.createElement('canvas');
    out.width = s.canvas.width;
    out.height = h;
    out.getContext('2d').drawImage(s.canvas, 0, 0);
    await finish(out);
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.type !== 'shotSelect') return;
    start();
    sendResponse({ ok: true });
  });
})();

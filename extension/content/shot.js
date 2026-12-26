// 网页截图：先把当前屏幕定格，拖出选区后直接在选区上标注。
// 工具栏贴在选区下方；画好的标记都能点中拖动，箭头还能拖两端，随时可以撤销。
// 选「滚动截取」后页面恢复可滚动（整页或页面里单独滚动的框都行），
// 边滚边截，按前后两张的重叠内容对齐拼接并实时预览，完成后到侧边栏继续编辑。
(function () {
  'use strict';
  if (window !== window.top || window.__hnShot) return;
  window.__hnShot = true;
  const HN = globalThis.HN;
  const M = globalThis.HNMarks;
  const D = globalThis.HNDraw;
  const S = globalThis.HNStitch;
  const T = (k, ...a) => (HN && HN.t ? HN.t(k, ...a) : k);
  const MAX_DEVICE_HEIGHT = 20000;
  const MAX_HISTORY = 100;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
  const clone = (o) => JSON.parse(JSON.stringify(o));

  const COLORS = ['#1e9bf0', '#58c322', '#f5b400', '#333333', '#ffffff', '#f2464b'];
  const SIZES = { s: { w: 2, text: 14, block: 6 }, m: { w: 4, text: 18, block: 10 }, l: { w: 7, text: 28, block: 16 } };
  const TOOLS = [
    ['rectangle', 'screenshotRectangle'],
    ['ellipse', 'screenshotEllipse'],
    ['arrow', 'screenshotArrow'],
    ['brush', 'screenshotBrush'],
    ['mosaic', 'screenshotMosaic'],
    ['text', 'screenshotText'],
  ];
  const svg = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICON = {
    rectangle: svg('<rect x="4" y="5" width="16" height="14" rx="1.5"/>'),
    ellipse: svg('<circle cx="12" cy="12" r="8"/>'),
    arrow: svg('<path d="M5 19 18 6"/><path d="M10 5.5h8.5V14"/>'),
    brush: svg('<path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z"/><path d="M14 7l3 3"/>'),
    mosaic: svg('<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16"/>'),
    text: svg('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8.5 8.5h7M12 8.5v8"/>'),
    scroll: svg('<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M12 7.5v9M9.5 10l2.5-2.5 2.5 2.5M9.5 14l2.5 2.5 2.5-2.5"/>'),
    undo: svg('<path d="M9 13.5 4.5 9 9 4.5"/><path d="M4.5 9H14a5.5 5.5 0 0 1 0 11h-3"/>'),
    redo: svg('<path d="m15 13.5 4.5-4.5L15 4.5"/><path d="M19.5 9H10a5.5 5.5 0 0 0 0 11h3"/>'),
    download: svg('<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14"/>'),
    note: svg('<path d="M6 3.5h8.5l4 4v13H6z"/><path d="M14.5 3.5V7.5h4"/><path d="M9.5 14h6M12.5 11v6"/>'),
    trash: svg('<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>'),
    cancel: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
    confirm: svg('<path d="M5 12.5l4.5 4.5L19 7"/>'),
  };

  let ui = null; // 当前这一次截图的全部状态
  let starting = false;

  const CSS = `
  :host { all: initial; }
  .root { position: fixed; inset: 0; z-index: 2147483647; cursor: crosshair; font: 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif; user-select: none; -webkit-user-select: none; }
  .root.scrolling { pointer-events: none; cursor: default; }
  .frozen { position: absolute; left: 0; top: 0; pointer-events: none; }
  .dim { position: absolute; inset: 0; background: rgba(15, 23, 42, .38); pointer-events: none; }
  .hint { position: absolute; left: 50%; top: 18px; transform: translateX(-50%); background: #111827; color: #fff; padding: 7px 12px; border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,.25); white-space: nowrap; pointer-events: none; transition: opacity .3s; }
  .sel { position: absolute; box-shadow: 0 0 0 99999px rgba(15, 23, 42, .38); outline: 2px solid #22c55e; pointer-events: none; }
  .scrolling .sel { outline-style: dashed; }
  .paint { position: absolute; pointer-events: none; }
  .size { position: absolute; transform: translateY(-100%); margin-top: -6px; color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.7); font-size: 12px; pointer-events: none; white-space: nowrap; }
  .hd { position: absolute; width: 8px; height: 8px; margin: -5px 0 0 -5px; background: #fff; border: 1px solid #22c55e; border-radius: 2px; pointer-events: none; }
  .bar { position: absolute; display: flex; gap: 2px; align-items: center; background: #fff; color: #374151; padding: 5px 6px; border-radius: 10px; box-shadow: 0 6px 22px rgba(0,0,0,.28); pointer-events: auto; cursor: default; white-space: nowrap; }
  .bar button { all: unset; display: inline-flex; align-items: center; justify-content: center; min-width: 34px; height: 34px; border-radius: 7px; color: #374151; cursor: pointer; font: inherit; box-sizing: border-box; }
  .bar button.txt { padding: 0 10px; background: #f3f4f6; }
  .bar button:hover { background: #eef2f7; }
  .bar button.active { background: #e0ebff; color: #2f6fed; }
  .bar button:disabled { opacity: .35; cursor: default; background: none; }
  .bar button.no { color: #ef4444; }
  .bar button.yes { color: #16a34a; }
  .bar button.primary { background: #2f6fed; color: #fff; padding: 0 10px; }
  .bar .sep { width: 1px; height: 22px; background: #e5e7eb; margin: 0 5px; }
  .bar .msg { color: #4b5563; padding: 0 6px; }
  .bar button.dot span { display: block; border-radius: 50%; background: #9ca3af; }
  .bar button.dot.active span { background: #22c55e; }
  .bar button.dot.active { background: none; }
  .bar button.sw { min-width: 26px; height: 26px; margin: 0 2px; }
  .bar button.sw span { display: block; width: 20px; height: 20px; border-radius: 3px; box-shadow: inset 0 0 0 1px rgba(0,0,0,.15); }
  .bar button.sw.active { box-shadow: 0 0 0 2px #2f6fed; }
  .textbox { position: absolute; margin: 0; padding: 0; border: 0; outline: 1px dashed #2f6fed; background: transparent; resize: none; overflow: hidden; white-space: pre; line-height: 1.25; min-width: 40px; cursor: text; pointer-events: auto; }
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

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('image decode failed'));
      img.src = src;
    });
  }

  async function captureNow() {
    const res = await chrome.runtime.sendMessage({ type: 'shotCaptureVisible' });
    if (!res || !res.dataUrl) throw new Error((res && res.error) || 'capture failed');
    const img = await loadImage(res.dataUrl);
    return { img, scale: img.width / window.innerWidth };
  }

  // ---------------- 开始：定格当前屏幕 ----------------
  async function start() {
    if (ui || starting) return;
    starting = true;
    let shot;
    try {
      shot = await captureNow();
    } catch (e) {
      starting = false;
      window.alert(T('screenshotCaptureError', (e && e.message) || String(e)));
      return;
    }
    starting = false;
    if (ui) return;
    const host = el('div');
    host.setAttribute('data-hn-shot', '');
    const shadow = host.attachShadow({ mode: 'open' });
    const style = el('style');
    style.textContent = CSS;
    const root = el('div', 'root');
    const frozen = shot.img;
    frozen.className = 'frozen';
    frozen.style.width = window.innerWidth + 'px';
    frozen.style.height = window.innerHeight + 'px';
    const dim = el('div', 'dim');
    const hint = el('div', 'hint', T('shotDragHint'));
    root.append(frozen, dim, hint);
    shadow.append(style, root);
    document.documentElement.appendChild(host);
    ui = {
      host,
      shadow,
      root,
      frozen,
      img: shot.img,
      scale: shot.scale,
      dim,
      hint,
      mode: 'select',
      rect: null,
      sel: null,
      size: null,
      handles: [],
      paint: null,
      bar: null,
      bar2: null,
      preview: null,
      drag: null,
      tool: null,
      color: COLORS[5],
      sizeKey: 'm',
      marks: [],
      history: ['[]'],
      hIndex: 0,
      selected: -1,
      draft: null,
      text: null,
    };
    root.addEventListener('pointerdown', onDown);
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerup', onUp);
    root.addEventListener('pointercancel', onUp);
    root.addEventListener('dblclick', onDblClick);
    root.addEventListener('wheel', (e) => ui && ui.mode !== 'scroll' && e.preventDefault(), { passive: false });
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

  const pt = (e) => ({ x: e.clientX, y: e.clientY });
  const inside = (p, r) => r && p.x >= r.left && p.x <= r.left + r.width && p.y >= r.top && p.y <= r.top + r.height;
  const typing = (e) => ui && ui.text && e.composedPath && e.composedPath()[0] === ui.text.box;

  function onKey(e) {
    if (!ui) return;
    if (typing(e)) {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        cancelText();
      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        commitText();
      } else requestAnimationFrame(sizeTextBox);
      return;
    }
    const mod = e.ctrlKey || e.metaKey;
    const key = (e.key || '').toLowerCase();
    let handled = true;
    if (e.key === 'Escape') {
      if (ui.mode === 'edit' && ui.selected >= 0) select(-1);
      else if (ui.mode === 'edit' && ui.tool) setTool(ui.tool);
      else cleanup();
    } else if (ui.mode !== 'edit') handled = false;
    else if (mod && key === 'z' && !e.shiftKey) undo();
    else if (mod && ((key === 'z' && e.shiftKey) || key === 'y')) redo();
    else if ((e.key === 'Delete' || e.key === 'Backspace') && ui.selected >= 0) deleteSelected();
    else if (e.key === 'Enter') confirm();
    else handled = false;
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  // ---------------- 选区 ----------------
  function clampRect(a, b) {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const x1 = Math.max(0, Math.min(W, Math.min(a.x, b.x)));
    const y1 = Math.max(0, Math.min(H, Math.min(a.y, b.y)));
    const x2 = Math.max(0, Math.min(W, Math.max(a.x, b.x)));
    const y2 = Math.max(0, Math.min(H, Math.max(a.y, b.y)));
    return { left: x1, top: y1, width: x2 - x1, height: y2 - y1 };
  }

  const SEL_HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  function selHandlePoints(r) {
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const R = r.left + r.width;
    const B = r.top + r.height;
    return { nw: [r.left, r.top], n: [cx, r.top], ne: [R, r.top], e: [R, cy], se: [R, B], s: [cx, B], sw: [r.left, B], w: [r.left, cy] };
  }

  function drawSel() {
    const r = ui.rect;
    if (!ui.sel) {
      ui.sel = el('div', 'sel');
      ui.size = el('div', 'size');
      ui.root.append(ui.sel, ui.size);
      ui.handles = SEL_HANDLES.map((id) => {
        const h = el('div', 'hd');
        h.dataset.id = id;
        ui.root.appendChild(h);
        return h;
      });
    }
    ui.dim.hidden = true;
    Object.assign(ui.sel.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    Object.assign(ui.size.style, { left: r.left + 'px', top: Math.max(20, r.top) + 'px' });
    ui.size.textContent = `${Math.round(r.width * ui.scale)} x ${Math.round(r.height * ui.scale)}`;
    const pts = selHandlePoints(r);
    const show = ui.mode === 'edit' && !ui.tool;
    ui.handles.forEach((h) => {
      h.hidden = !show;
      const [x, y] = pts[h.dataset.id];
      Object.assign(h.style, { left: x + 'px', top: y + 'px' });
    });
  }

  function removeSel() {
    if (!ui.sel) return;
    ui.sel.remove();
    ui.size.remove();
    ui.handles.forEach((h) => h.remove());
    ui.sel = ui.size = null;
    ui.handles = [];
  }

  function selHandleAt(p) {
    const pts = selHandlePoints(ui.rect);
    for (const id of SEL_HANDLES) {
      const [x, y] = pts[id];
      if (Math.abs(p.x - x) <= 7 && Math.abs(p.y - y) <= 7) return id;
    }
    return null;
  }

  function newSelectionDrag(p0) {
    ui.hint.hidden = true;
    ui.mode = 'select';
    removeBars();
    if (ui.paint) {
      ui.paint.remove();
      ui.paint = null;
    }
    ui.rect = clampRect(p0, p0);
    return {
      move(p) {
        ui.rect = clampRect(p0, p);
        drawSel();
      },
      up(p) {
        ui.rect = clampRect(p0, p);
        if (ui.rect.width < 8 || ui.rect.height < 8) {
          removeSel();
          ui.rect = null;
          ui.dim.hidden = false;
          ui.hint.textContent = T('shotDragHint');
          ui.hint.hidden = false;
          return;
        }
        enterEdit();
      },
    };
  }

  function resizeSelDrag(id) {
    const r0 = { ...ui.rect };
    return {
      move(p) {
        let L = r0.left;
        let Tp = r0.top;
        let R = r0.left + r0.width;
        let B = r0.top + r0.height;
        if (id.includes('w')) L = p.x;
        if (id.includes('e')) R = p.x;
        if (id.includes('n')) Tp = p.y;
        if (id.includes('s')) B = p.y;
        const r = clampRect({ x: L, y: Tp }, { x: R, y: B });
        if (r.width < 8 || r.height < 8) return;
        ui.rect = r;
        relayout();
      },
      up() {},
    };
  }

  function moveSelDrag(p0) {
    const r0 = { ...ui.rect };
    return {
      move(p) {
        const left = Math.max(0, Math.min(window.innerWidth - r0.width, r0.left + p.x - p0.x));
        const top = Math.max(0, Math.min(window.innerHeight - r0.height, r0.top + p.y - p0.y));
        ui.rect = { left, top, width: r0.width, height: r0.height };
        relayout();
      },
      up() {},
    };
  }

  function enterEdit() {
    ui.mode = 'edit';
    if (!ui.paint) {
      ui.paint = el('canvas', 'paint');
      ui.root.insertBefore(ui.paint, ui.sel);
    }
    ui.hint.textContent = T('shotEditHint');
    ui.hint.hidden = false;
    ui.hint.style.opacity = '1';
    clearTimeout(ui.hintTimer);
    ui.hintTimer = setTimeout(() => ui && (ui.hint.style.opacity = '0'), 4500);
    relayout();
  }

  function relayout() {
    drawSel();
    paint();
    showBars();
  }

  // ---------------- 画面：定格图 + 标记 ----------------
  function view() {
    return { ox: ui.rect.left, oy: ui.rect.top, s: ui.scale };
  }

  function renderTo(canvas, decorate) {
    const r = ui.rect;
    const s = ui.scale;
    const w = Math.max(1, Math.round(r.width * s));
    const h = Math.max(1, Math.round(r.height * s));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(ui.img, Math.round(r.left * s), Math.round(r.top * s), w, h, 0, 0, w, h);
    const v = view();
    ui.marks.forEach((m, i) => {
      if (ui.text && ui.text.index === i) return; // 正在改的文字先不画
      D.drawMark(ctx, m, v);
    });
    if (decorate) {
      if (ui.draft) D.drawMark(ctx, ui.draft, v);
      if (ui.selected >= 0 && ui.marks[ui.selected]) D.decorate(ctx, ui.marks[ui.selected], v, s);
    }
    return canvas;
  }

  function paint() {
    if (!ui || !ui.paint || !ui.rect) return;
    const r = ui.rect;
    Object.assign(ui.paint.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    renderTo(ui.paint, true);
  }

  // ---------------- 记录和撤销 ----------------
  function commit() {
    ui.history = ui.history.slice(0, ui.hIndex + 1);
    ui.history.push(JSON.stringify(ui.marks));
    if (ui.history.length > MAX_HISTORY) ui.history.shift();
    ui.hIndex = ui.history.length - 1;
    paint();
    showBars();
  }

  function restore(i) {
    ui.hIndex = i;
    ui.marks = JSON.parse(ui.history[i]);
    ui.selected = -1;
    paint();
    showBars();
  }

  function undo() {
    if (!ui) return;
    if (ui.text) return cancelText();
    if (ui.hIndex > 0) restore(ui.hIndex - 1);
  }

  function redo() {
    if (ui && ui.hIndex < ui.history.length - 1) restore(ui.hIndex + 1);
  }

  function select(i) {
    if (ui.selected === i) return;
    ui.selected = i;
    if (i >= 0) ui.color = ui.marks[i].color;
    paint();
    showBars();
  }

  function deleteSelected() {
    if (ui.selected < 0) return;
    ui.marks.splice(ui.selected, 1);
    ui.selected = -1;
    commit();
  }

  // ---------------- 鼠标 ----------------
  function onDown(e) {
    if (!ui || e.button !== 0 || ui.mode === 'scroll') return;
    const path = e.composedPath ? e.composedPath() : [e.target];
    if (path.some((n) => (n && (n === ui.bar || n === ui.bar2)) || (ui.text && n === ui.text.box))) return;
    e.preventDefault();
    const p = pt(e);
    if (ui.text) {
      commitText();
      return;
    }
    const drag = ui.mode === 'select' ? newSelectionDrag(p) : editDrag(p);
    if (!drag) return;
    ui.drag = drag;
    if (ui.root.setPointerCapture && e.pointerId != null) {
      try {
        ui.root.setPointerCapture(e.pointerId);
      } catch (_) {
        /* 有些事件没有指针编号 */
      }
    }
  }

  function onMove(e) {
    if (!ui) return;
    const p = pt(e);
    if (ui.drag) ui.drag.move(p);
    else hover(p);
  }

  function onUp(e) {
    if (!ui || !ui.drag) return;
    const d = ui.drag;
    ui.drag = null;
    d.up(pt(e));
  }

  function editDrag(p) {
    const inSel = inside(p, ui.rect);
    if (ui.selected >= 0) {
      const id = M.handleAt(ui.marks[ui.selected], p, 8);
      if (id) return handleDrag(id, p);
    }
    const i = inSel ? M.hitTest(ui.marks, p, 6) : -1;
    if (i >= 0) {
      select(i);
      return moveMarkDrag(p);
    }
    select(-1);
    if (ui.tool) {
      if (!inSel) return null;
      if (ui.tool === 'text') {
        openText(p, -1);
        return null;
      }
      return drawDrag(p);
    }
    const h = selHandleAt(p);
    if (h) return resizeSelDrag(h);
    if (inSel) return moveSelDrag(p);
    if (!ui.marks.length) return newSelectionDrag(p);
    return null;
  }

  function moveMarkDrag(p0) {
    const i = ui.selected;
    const orig = clone(ui.marks[i]);
    let moved = false;
    return {
      move(p) {
        if (Math.abs(p.x - p0.x) + Math.abs(p.y - p0.y) > 2) moved = true;
        if (!moved) return;
        ui.marks[i] = M.move(clone(orig), p.x - p0.x, p.y - p0.y);
        paint();
      },
      up(p) {
        if (Math.abs(p.x - p0.x) + Math.abs(p.y - p0.y) > 2) {
          moved = true;
          ui.marks[i] = M.move(clone(orig), p.x - p0.x, p.y - p0.y);
        }
        if (moved) commit();
      },
    };
  }

  function handleDrag(id, p0) {
    const m = ui.marks[ui.selected];
    const anchor = M.anchorFor(m, id);
    let moved = false;
    const apply = (p) => {
      if (Math.abs(p.x - p0.x) + Math.abs(p.y - p0.y) > 2) moved = true;
      if (moved) M.setHandle(m, id, p, anchor);
    };
    return {
      move(p) {
        apply(p);
        paint();
      },
      up(p) {
        apply(p);
        if (moved) commit();
        else paint();
      },
    };
  }

  function newMark(p) {
    const z = SIZES[ui.sizeKey];
    const c = ui.color;
    if (ui.tool === 'brush') return { type: 'brush', points: [p], color: c, width: z.w };
    if (ui.tool === 'mosaic') return { type: 'mosaic', from: p, to: p, block: z.block, color: c, width: 0 };
    return { type: ui.tool, from: p, to: p, color: c, width: z.w };
  }

  function drawDrag(p0) {
    ui.draft = newMark(p0);
    const r = ui.rect;
    const clampP = (p) => ({ x: Math.max(r.left, Math.min(r.left + r.width, p.x)), y: Math.max(r.top, Math.min(r.top + r.height, p.y)) });
    return {
      move(p) {
        const q = ui.draft.type === 'mosaic' ? clampP(p) : p;
        if (ui.draft.type === 'brush') ui.draft.points.push(q);
        else ui.draft.to = q;
        paint();
      },
      up(p) {
        const m = ui.draft;
        ui.draft = null;
        if (m.type === 'brush') m.points.push(p);
        else m.to = m.type === 'mosaic' ? clampP(p) : p;
        if (m.type !== 'brush') {
          const b = M.bounds(m);
          if (b.w < 3 && b.h < 3) return paint(); // 只是点了一下，不算标记
        }
        ui.marks.push(m);
        ui.selected = ui.marks.length - 1; // 刚画好的直接选中，马上可以拖
        commit();
      },
    };
  }

  function onDblClick(e) {
    if (!ui || ui.mode !== 'edit') return;
    const p = pt(e);
    const i = inside(p, ui.rect) ? M.hitTest(ui.marks, p, 6) : -1;
    if (i >= 0 && ui.marks[i].type === 'text') {
      e.preventDefault();
      openText({ x: ui.marks[i].x, y: ui.marks[i].y }, i);
    }
  }

  const RESIZE = { n: 'ns', s: 'ns', e: 'ew', w: 'ew', nw: 'nwse', se: 'nwse', ne: 'nesw', sw: 'nesw' };
  function hover(p) {
    let c = 'crosshair';
    if (ui.mode === 'edit') {
      const inSel = inside(p, ui.rect);
      if (ui.selected >= 0 && M.handleAt(ui.marks[ui.selected], p, 8)) c = 'grab';
      else if (inSel && M.hitTest(ui.marks, p, 6) >= 0) c = 'move';
      else if (ui.tool) c = inSel ? (ui.tool === 'text' ? 'text' : 'crosshair') : 'default';
      else {
        const h = selHandleAt(p);
        if (h) c = RESIZE[h] + '-resize';
        else if (inSel) c = 'move';
        else c = ui.marks.length ? 'default' : 'crosshair';
      }
    }
    ui.root.style.cursor = c;
  }

  // ---------------- 文字 ----------------
  function openText(p, index) {
    const m = index >= 0 ? ui.marks[index] : null;
    const size = m ? m.size : SIZES[ui.sizeKey].text;
    const color = m ? m.color : ui.color;
    const box = el('textarea', 'textbox');
    box.spellcheck = false;
    box.value = m ? m.text : '';
    box.setAttribute('aria-label', T('screenshotTextPrompt'));
    box.style.font = D.font(size);
    Object.assign(box.style, { left: p.x + 'px', top: p.y + 'px', color, lineHeight: '1.25' });
    ui.text = { box, index, x: p.x, y: p.y, size, color };
    ui.selected = -1;
    ui.root.appendChild(box);
    sizeTextBox();
    paint();
    showBars();
    setTimeout(() => box.focus(), 0);
    box.addEventListener('blur', () => setTimeout(() => ui && ui.text && ui.text.box === box && commitText(), 0));
  }

  function sizeTextBox() {
    if (!ui || !ui.text) return;
    const t = ui.text;
    const lines = Math.max(1, t.box.value.split('\n').length);
    t.box.style.width = Math.ceil(D.measure(t.box.value || ' ', t.size) + t.size) + 'px';
    t.box.style.height = Math.ceil(lines * t.size * 1.25 + 2) + 'px';
  }

  function commitText() {
    const t = ui && ui.text;
    if (!t) return;
    ui.text = null;
    t.box.remove();
    const text = t.box.value.replace(/\s+$/, '');
    if (t.index >= 0) {
      const m = ui.marks[t.index];
      if (!text) {
        ui.marks.splice(t.index, 1);
        ui.selected = -1;
        return commit();
      }
      if (text === m.text && t.color === m.color) return paint();
      m.text = text;
      m.color = t.color;
      m.w = D.measure(text, m.size);
      return commit();
    }
    if (!text) return paint();
    ui.marks.push({ type: 'text', x: t.x, y: t.y, text, size: t.size, color: t.color, width: 0, w: D.measure(text, t.size) });
    ui.selected = ui.marks.length - 1;
    commit();
  }

  function cancelText() {
    const t = ui && ui.text;
    if (!t) return;
    ui.text = null;
    t.box.remove();
    paint();
  }

  // ---------------- 工具栏 ----------------
  function iconButton(act, icon, label, fn, cls) {
    const b = el('button', cls || '');
    b.type = 'button';
    b.dataset.act = act;
    b.innerHTML = ICON[icon] || '';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('mousedown', (e) => e.preventDefault()); // 正在输入文字时，点按钮不要先把输入框关掉
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      fn();
    });
    return b;
  }

  function textButton(act, label, fn, cls) {
    const b = iconButton(act, '', label, fn, cls || 'txt');
    b.textContent = label;
    return b;
  }

  const sep = () => el('span', 'sep');

  function setTool(name) {
    if (ui.text) commitText();
    ui.tool = ui.tool === name ? null : name;
    ui.selected = -1;
    drawSel();
    paint();
    showBars();
  }

  function setColor(c) {
    ui.color = c;
    if (ui.text) {
      ui.text.color = c;
      ui.text.box.style.color = c;
      return showBars();
    }
    const m = ui.marks[ui.selected];
    if (m) {
      m.color = c;
      commit();
    } else showBars();
  }

  function setSize(k) {
    ui.sizeKey = k;
    const z = SIZES[k];
    if (ui.text) {
      ui.text.size = z.text;
      ui.text.box.style.font = D.font(z.text);
      if (ui.text.index >= 0) {
        const m = ui.marks[ui.text.index];
        m.size = z.text;
      }
      sizeTextBox();
      return showBars();
    }
    const m = ui.marks[ui.selected];
    if (m) {
      if (m.type === 'text') {
        m.size = z.text;
        m.w = D.measure(m.text, m.size);
      } else if (m.type === 'mosaic') m.block = z.block;
      else m.width = z.w;
      commit();
    } else showBars();
  }

  function removeBars() {
    if (ui.bar) ui.bar.remove();
    if (ui.bar2) ui.bar2.remove();
    ui.bar = ui.bar2 = null;
  }

  function currentSizeKey() {
    const m = ui.text ? { type: 'text', size: ui.text.size } : ui.marks[ui.selected];
    if (!m) return ui.sizeKey;
    const prop = m.type === 'text' ? 'text' : m.type === 'mosaic' ? 'block' : 'w';
    const v = m.type === 'text' ? m.size : m.type === 'mosaic' ? m.block : m.width;
    return Object.keys(SIZES).find((k) => SIZES[k][prop] === v) || '';
  }

  function showBars() {
    if (!ui || ui.mode !== 'edit') return;
    removeBars();
    const bar = el('div', 'bar');
    TOOLS.forEach(([name, key]) => bar.appendChild(iconButton(name, name, T(key), () => setTool(name), ui.tool === name ? 'active' : '')));
    bar.append(sep(), iconButton('scroll', 'scroll', T('shotScroll'), startScroll), sep());
    const u = iconButton('undo', 'undo', T('shotUndo') + ' (Ctrl/⌘+Z)', undo);
    u.disabled = ui.hIndex <= 0 && !ui.text;
    const r = iconButton('redo', 'redo', T('shotRedo'), redo);
    r.disabled = ui.hIndex >= ui.history.length - 1;
    bar.append(u, r, iconButton('download', 'download', T('shotDownload'), download), iconButton('saveNote', 'note', T('shotSaveNote'), saveNote));
    bar.append(sep(), iconButton('cancel', 'cancel', T('shotCancel') + ' (Esc)', cleanup, 'no'), iconButton('confirm', 'confirm', T('shotConfirm'), confirm, 'yes'));
    ui.bar = bar;
    let bar2 = null;
    const m = ui.marks[ui.selected];
    const kind = ui.text ? 'text' : m ? m.type : ui.tool;
    if (kind) {
      bar2 = el('div', 'bar');
      [['s', 6], ['m', 9], ['l', 13]].forEach(([k, d]) => {
        const b = iconButton('size-' + k, '', T('shotSize_' + k), () => setSize(k), 'dot' + (currentSizeKey() === k ? ' active' : ''));
        const dot = el('span');
        dot.style.width = dot.style.height = d + 'px';
        b.appendChild(dot);
        bar2.appendChild(b);
      });
      if (kind !== 'mosaic') {
        bar2.appendChild(sep());
        COLORS.forEach((c) => {
          const b = iconButton('color-' + c, '', c, () => setColor(c), 'sw' + (ui.color === c ? ' active' : ''));
          const sw = el('span');
          sw.style.background = c;
          b.appendChild(sw);
          bar2.appendChild(b);
        });
      }
      if (m) bar2.append(sep(), iconButton('delete', 'trash', T('shotDeleteMark') + ' (Delete)', deleteSelected));
    }
    ui.bar2 = bar2;
    placeBars();
  }

  // 工具栏放在选区下方，第二排放在它下面；下面放不下就放上面；都放不下就放在选区里面
  function placeBars() {
    const r = ui.rect;
    const W = window.innerWidth;
    const H = window.innerHeight;
    [ui.bar, ui.bar2].filter(Boolean).forEach((b) => ui.root.appendChild(b));
    const h1 = ui.bar.offsetHeight || 44;
    const h2 = ui.bar2 ? ui.bar2.offsetHeight || 36 : 0;
    const gap = 6;
    const total = h1 + (h2 ? h2 + gap : 0);
    let top = r.top + r.height + 8;
    if (top + total > H - 4) top = r.top - total - 8;
    if (top < 4) top = Math.max(4, r.top + r.height - total - 8);
    const w1 = ui.bar.offsetWidth || 560;
    const left = Math.max(4, Math.min(W - w1 - 4, r.left + r.width - w1));
    Object.assign(ui.bar.style, { left: left + 'px', top: top + 'px' });
    if (ui.bar2) Object.assign(ui.bar2.style, { left: left + 'px', top: top + h1 + gap + 'px' });
  }

  // ---------------- 完成：复制 / 保存 ----------------
  function exportCanvas() {
    if (ui.text) commitText();
    return renderTo(document.createElement('canvas'), false);
  }

  function fileName() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `highlight-notes-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.png`;
  }

  function toBlob(canvas) {
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
  }

  function saveBlob(blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName();
    a.style.display = 'none';
    document.documentElement.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function download() {
    if (!ui) return;
    const blobP = toBlob(exportCanvas());
    cleanup();
    const blob = await blobP;
    if (blob) {
      saveBlob(blob);
      toast(T('shotSaved'));
    }
  }

  // 存为笔记：图片和这页的标题、链接、时间一起存进笔记，批注和标签之后在侧边栏加
  function pageSource(extra) {
    return Object.assign({ url: HN.normalizeUrl(location.href), pageTitle: document.title || location.href, site: HN.siteOf(location.href) }, extra);
  }

  async function saveNote() {
    if (!ui) return;
    const canvas = exportCanvas();
    const pos = Math.round(window.scrollY + (ui.rect ? ui.rect.top : 0));
    cleanup();
    try {
      await HN.shots.save(canvas, pageSource({ pos }));
      toast(T('shotNoteSaved'));
    } catch (e) {
      toast(T('shotNoteFailed', (e && e.message) || String(e)));
    }
  }

  // ✓：复制到剪贴板；网页不允许复制时改为保存成图片
  async function confirm() {
    if (!ui) return;
    const blobP = toBlob(exportCanvas());
    let copyP = null;
    try {
      if (navigator.clipboard && navigator.clipboard.write && window.ClipboardItem) copyP = navigator.clipboard.write([new ClipboardItem({ 'image/png': blobP })]);
    } catch (_) {
      copyP = null;
    }
    cleanup();
    let copied = false;
    if (copyP) {
      try {
        await copyP;
        copied = true;
      } catch (_) {
        copied = false;
      }
    }
    if (copied) return toast(T('shotCopied'));
    const blob = await blobP;
    if (blob) saveBlob(blob);
    toast(T('shotCopyFailed'));
  }

  function toast(text) {
    const host = el('div');
    host.setAttribute('data-hn-shot-toast', '');
    const sh = host.attachShadow({ mode: 'open' });
    const box = el('div', '', text);
    box.setAttribute('style', 'position:fixed;left:50%;top:20px;transform:translateX(-50%);z-index:2147483647;background:#111827;color:#fff;padding:8px 14px;border-radius:8px;font:13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.25);pointer-events:none');
    sh.appendChild(box);
    document.documentElement.appendChild(host);
    setTimeout(() => host.remove(), 2200);
  }

  // ---------------- 滚动截取 ----------------
  // 跟着哪个在滚：整个网页，或者选区里某个单独滚动的框（比如左边文章、右边目录各自滚）
  function isScrollable(n) {
    if (!n || n.nodeType !== 1 || n === document.documentElement || n === document.body) return false;
    if (n.scrollHeight <= n.clientHeight + 2) return false;
    const oy = getComputedStyle(n).overflowY;
    return oy === 'auto' || oy === 'scroll' || oy === 'overlay';
  }

  function findScroller() {
    const r = ui.rect;
    const xs = [0.5, 0.25, 0.75];
    const ys = [0.5, 0.25, 0.75];
    for (const fy of ys) {
      for (const fx of xs) {
        const x = r.left + r.width * fx;
        const y = r.top + r.height * fy;
        // 跳过截图自己的界面（预览图可能盖在选区上）
        const list = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [document.elementFromPoint && document.elementFromPoint(x, y)];
        let n = list.find((e) => e && e !== ui.host) || null;
        while (n && n !== document.documentElement) {
          if (isScrollable(n)) return n;
          n = n.parentElement;
        }
      }
    }
    return 'window';
  }

  function scrollerRect(t) {
    if (t === 'window') return { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
    const b = t.getBoundingClientRect();
    return { left: b.left + t.clientLeft, top: b.top + t.clientTop, right: b.left + t.clientLeft + t.clientWidth, bottom: b.top + t.clientTop + t.clientHeight };
  }

  const getPos = (t) => (t === 'window' ? window.scrollY : t.scrollTop);
  function setPos(t, y) {
    if (ui.scroll) ui.scroll.selfPos = y; // 我们自己滚的，触发的滚动事件不用再处理
    if (t === 'window') window.scrollTo(ui.scroll.x, y);
    else {
      // 有的网页给滚动框设了平滑滚动，这里要一下子到位
      const old = t.style.scrollBehavior;
      t.style.scrollBehavior = 'auto';
      t.scrollTop = y;
      t.style.scrollBehavior = old;
    }
  }

  function overlaps(node) {
    if (!node) return false;
    const a = node.getBoundingClientRect();
    const r = ui.rect;
    return !(a.right <= r.left || a.left >= r.left + r.width || a.bottom <= r.top || a.top >= r.top + r.height);
  }

  // 截图前把会挡住选区的界面临时藏起来；选区边框和暗色遮罩都在选区外面，不用藏
  async function grab() {
    const hide = [ui.bar, ui.preview, ui.size, ui.hint].filter((n) => n && !n.hidden && overlaps(n));
    hide.forEach((n) => n.classList.add('hidden'));
    await frame();
    await frame();
    await sleep(30);
    try {
      return await captureNow();
    } finally {
      hide.forEach((n) => n.classList.remove('hidden'));
    }
  }

  function say(text) {
    if (ui && ui.msg) ui.msg.textContent = text;
  }

  function alertError(e) {
    const text = T('screenshotCaptureError', (e && e.message) || String(e));
    if (ui && ui.msg) say(text);
    else window.alert(text);
  }

  async function sendToEditor(canvas, marks) {
    const dataUrl = canvas.toDataURL('image/png');
    const source = pageSource({ pos: Math.round(window.scrollY + (ui && ui.rect ? ui.rect.top : 0)) });
    cleanup();
    const res = await chrome.runtime.sendMessage({ type: 'shotDone', dataUrl, marks, source }).catch(() => null);
    if (!res || !res.ok) window.alert(T('shotOpenEditorFail'));
  }

  async function startScroll() {
    if (!ui || ui.busy) return;
    if (ui.text) commitText();
    ui.mode = 'scroll';
    ui.selected = -1;
    ui.root.classList.add('scrolling');
    ui.frozen.remove();
    if (ui.paint) ui.paint.remove();
    ui.paint = null;
    ui.handles.forEach((h) => (h.hidden = true));
    ui.hint.hidden = true;
    clearTimeout(ui.hintTimer);
    removeBars();
    const bar = el('div', 'bar');
    ui.msg = el('span', 'msg', T('shotScrollHint'));
    bar.append(ui.msg, textButton('cancel', T('shotCancel'), cleanup), textButton('done', T('shotDone'), finishScroll, 'primary'));
    ui.bar = bar;
    ui.root.appendChild(bar);
    placeScrollBar();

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

    const target = findScroller();
    ui.scroll = {
      savedBehavior: document.documentElement.style.scrollBehavior,
      target,
      canvas, // 拼接图（设备像素），高度按块预留
      clip,
      scroller,
      rows: 0, // 拼接图已用的行数
      prev: null, // 上一张（只含选区）
      footer: null, // 不动的底栏，最后接一次
      top: 0, // 不动的顶栏行数
      bottom: 0, // 不动的底栏行数
      x0: 0,
      x1: 0, // 跟着滚的那个框在选区里的左右范围（设备像素）
      fill: '#ffffff',
      x: window.scrollX,
      pending: false,
      running: false,
      full: false,
      finishing: false,
      prependedRows: 0,
      marks: clone(ui.marks), // 先画好的标记，带到编辑器里继续改
    };
    setGeometry();
    document.documentElement.style.scrollBehavior = 'auto';
    window.addEventListener('scroll', onScroll, true);
    await pump(); // 先截当前这一屏
  }

  // 根据跟随的框算出：选区里哪几列会变长、上下哪几行是框外面不会动的
  function setGeometry() {
    const s = ui.scroll;
    const r = ui.rect;
    const k = ui.scale;
    const b = scrollerRect(s.target);
    const W = Math.max(1, Math.round(r.width * k));
    const H = Math.max(1, Math.round(r.height * k));
    s.x0 = Math.max(0, Math.min(W, Math.round((b.left - r.left) * k)));
    s.x1 = Math.max(s.x0 + 1, Math.min(W, Math.round((b.right - r.left) * k)));
    s.geoTop = Math.max(0, Math.min(H, Math.round((b.top - r.top) * k)));
    s.geoBottom = Math.max(0, Math.min(H, Math.round((r.top + r.height - b.bottom) * k)));
    s.split = s.x0 > 24 * k || W - s.x1 > 24 * k; // 选区比滚动的框宽：另一边不会变长
    if (s.split) {
      ui.hint.textContent = T('shotSplitHint');
      ui.hint.hidden = false;
      ui.hint.style.opacity = '1';
    } else ui.hint.hidden = true;
  }

  function placeScrollBar() {
    const r = ui.rect;
    const bar = ui.bar;
    const bw = bar.offsetWidth;
    const bh = bar.offsetHeight;
    let top = r.top + r.height + 8;
    if (top + bh > window.innerHeight - 4) top = r.top - bh - 8;
    if (top < 4) top = Math.max(4, r.top + r.height - bh - 8);
    const left = Math.max(4, Math.min(window.innerWidth - bw - 4, r.left + r.width - bw));
    Object.assign(bar.style, { left: left + 'px', top: top + 'px' });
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
    const s = ui && ui.scroll;
    if (!s || s.finishing) return;
    const t = e.target === document || e.target === document.documentElement || e.target === window ? 'window' : e.target;
    if (t === s.target && s.selfPos != null && Math.abs(getPos(t) - s.selfPos) < 1) return;
    if (t !== s.target) {
      // 还没截到第二张之前，用户滚的是选区里另一个框：改跟它
      if (s.rows && s.moved) return;
      if (t !== 'window') {
        const b = t.getBoundingClientRect();
        const r = ui.rect;
        if (b.right <= r.left || b.left >= r.left + r.width || b.bottom <= r.top || b.top >= r.top + r.height) return;
      }
      s.target = t;
      setGeometry();
      s.retarget = true;
    }
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => pump(), 140);
  }

  function cropFrame(img, scale) {
    const r = ui.rect;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(r.width * scale));
    c.height = Math.max(1, Math.round(r.height * scale));
    c.getContext('2d').drawImage(img, Math.round(r.left * scale), Math.round(r.top * scale), c.width, c.height, 0, 0, c.width, c.height);
    return c;
  }

  function pixels(c) {
    try {
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx.getImageData) return null;
      const d = ctx.getImageData(0, 0, c.width, c.height);
      return d && d.data && d.data.length === c.width * c.height * 4 ? d.data : null;
    } catch (_) {
      return null;
    }
  }

  function ensureHeight(s, rows) {
    const c = s.canvas;
    if (rows <= c.height) return;
    const grown = document.createElement('canvas');
    grown.width = c.width;
    grown.height = Math.min(MAX_DEVICE_HEIGHT, Math.max(rows, c.height + Math.round(ui.rect.height * ui.scale * 2)));
    if (c.height) grown.getContext('2d').drawImage(c, 0, 0);
    s.clip.replaceChild(grown, c);
    s.canvas = grown;
  }

  function showPreview(atTop) {
    const s = ui.scroll;
    const shown = s.rows + (s.footer ? s.footer.height : 0);
    s.clip.style.aspectRatio = `${s.canvas.width} / ${Math.max(1, s.rows)}`;
    s.clip.dataset.rows = String(shown);
    s.scroller.scrollTop = atTop ? 0 : s.scroller.scrollHeight; // 预览跟着新加内容的那一头
  }

  // 拼接图按“内容位置”排：第一张选区里滚动部分的顶上是 0，往下为正，往上为负。
  // 已经截到的范围是 [minOff, maxOff)；往下滚超出就接在下面，往上滚超出就加在上面，
  // 在已截范围里来回滚什么都不加。edgeT / edgeB 是最上面、最下面那一张，用来对齐新的一张。
  // 返回 'added' / 'inside'（已经截过）/ 'same'（画面没动）/ 'stale'（位置变了画面没变）/ 'far'（接不上）
  function addFrame(frameC, pos) {
    const s = ui.scroll;
    const k = ui.scale;
    const W = frameC.width;
    const H = frameC.height;
    const curPx = pixels(frameC);
    if (!s.first) {
      s.canvas.width = W;
      s.canvas.height = 0;
      ensureHeight(s, H);
      s.canvas.getContext('2d').drawImage(frameC, 0, 0);
      s.rows = H;
      s.first = { c: frameC, px: curPx };
      const e = { c: frameC, px: curPx, P: 0, pos };
      s.edgeT = e;
      s.edgeB = e;
      s.top = s.geoTop;
      s.bottom = s.geoBottom;
      s.minOff = 0;
      s.maxOff = H - s.top - s.bottom;
      showPreview();
      return 'added';
    }
    const canMatch = !!(S && s.first.px && curPx);
    let noEst = false;
    if (s.retarget) {
      // 换了跟随的框，而且框可能已经滚过一段：不知道它原来在哪，完全靠画面对齐
      s.retarget = false;
      if (s.moved || !canMatch) return 'same';
      noEst = true;
    }
    if (!s.moved) {
      const est = noEst ? null : (pos - s.edgeB.pos) * k;
      let top = s.geoTop;
      let bottom = s.geoBottom;
      let al = null;
      if (canMatch) {
        const f = S.fixedBands(s.first.px, curPx, W, H, s.x0, s.x1, 0.45);
        if (f.same) return est != null && Math.abs(est) >= 2 ? 'stale' : 'same';
        top = Math.max(top, f.top);
        bottom = Math.max(bottom, f.bottom);
        if (top + bottom > H * 0.7) {
          top = s.geoTop;
          bottom = s.geoBottom;
        }
        al = S.align(s.first.px, curPx, W, H, s.x0, s.x1, top, bottom, est, true);
        if (al.good && al.offset === 0) return 'same';
        if (al.good && (al.lead || al.trail)) {
          // 开头/结尾对不上的几行是盖在内容上的栏（比如带渐变的输入框），算进不动的栏里
          const lead = al.lead <= H * 0.3 ? al.lead : 0;
          const trail = al.trail <= H * 0.3 ? al.trail : 0;
          if (lead || trail) {
            top += lead;
            bottom += trail;
            al = S.align(s.first.px, curPx, W, H, s.x0, s.x1, top, bottom, est, true);
          }
        }
      } else if (est == null || Math.abs(est) < 0.5) return 'same';
      s.moved = true;
      s.top = top;
      s.bottom = bottom;
      if (bottom > 0) {
        // 第一张底部那条不动的栏先拿下来，最后再接一次
        const f = document.createElement('canvas');
        f.width = W;
        f.height = bottom;
        f.getContext('2d').drawImage(s.first.c, 0, H - bottom, W, bottom, 0, 0, W, bottom);
        s.footer = f;
        s.rows -= bottom;
      }
      s.minOff = 0;
      s.maxOff = H - top - bottom;
      if (s.split && s.first.px) {
        const y = Math.max(0, H - bottom - 1);
        const x = s.x0 > 0 ? Math.floor(s.x0 / 2) : Math.min(W - 1, Math.floor((s.x1 + W) / 2));
        const i = (y * W + x) * 4;
        s.fill = `rgb(${s.first.px[i]},${s.first.px[i + 1]},${s.first.px[i + 2]})`;
      }
      return place(frameC, curPx, pos, s.edgeB, al, est, noEst, canMatch);
    }
    // 估计这一张在哪：在已截范围里面就什么都不用做
    const Pest = s.edgeB.P + (pos - s.edgeB.pos) * k;
    let ref;
    if (Pest > s.edgeB.P + 0.5) ref = s.edgeB;
    else if (Pest < s.edgeT.P - 0.5) ref = s.edgeT;
    else return 'inside';
    const est = Pest - ref.P;
    const al = canMatch ? S.align(ref.px, curPx, W, H, s.x0, s.x1, s.top, s.bottom, est, true) : null;
    return place(frameC, curPx, pos, ref, al, est, false, canMatch);
  }

  // 按对齐结果把这一张放到位置上：超出下边的行接在下面，超出上边的行加在上面
  function place(frameC, curPx, pos, ref, al, est, noEst, canMatch) {
    const s = ui.scroll;
    const k = ui.scale;
    const H = frameC.height;
    const span = H - s.top - s.bottom;
    if (span < 4) return 'same';
    let o;
    let far = false;
    if (al && al.good) {
      o = al.offset;
      if (o === 0) return est != null && Math.abs(est) >= 2 ? 'stale' : 'same';
    } else if (est == null) {
      return 'far';
    } else if (al && al.informative >= 6 && !s.guessOk && Math.abs(est) < span - 4) {
      // 应该和已截的那张重叠，画面却对不上：多半是页面还没画好，等一下再截，别瞎猜位置
      return 'unsure';
    } else if (Math.abs(est) < 0.5) {
      return 'same';
    } else if (Math.abs(est) < span - 4) {
      o = canMatch && est > 0 ? S.bestOffset(ref.px, curPx, frameC.width, H, s.x0, s.x1, s.top, s.bottom, est, Math.max(4, Math.round(6 * k))).offset : Math.round(est);
    } else {
      // 和最近一张完全接不上：一次滚过了一整屏以上
      if (canMatch && !s.allowFar) return 'far';
      o = est > 0 ? span : -span;
      far = true;
    }
    if (!far && ref.c !== s.first.c && s.first.px && ref.px && curPx) checkBands(frameC, curPx, ref, o);
    const P = ref.P + o;
    const edge = { c: frameC, px: curPx, P, pos: al && al.good && !noEst ? ref.pos + o / k : pos };
    const span2 = H - s.top - s.bottom;
    const footH = s.footer ? s.footer.height : 0;
    let added = false;
    if (P + span2 > s.maxOff) {
      let d = P + span2 - Math.max(s.maxOff, P);
      if (s.rows + d + footH > MAX_DEVICE_HEIGHT) {
        d = MAX_DEVICE_HEIGHT - s.rows - footH;
        s.full = true;
      }
      if (d >= 1) {
        appendRows(frameC, d);
        s.maxOff = P + span2;
        s.edgeB = edge;
        added = true;
      }
    }
    if (P < s.minOff && !s.full) {
      let d = Math.min(s.minOff, P + span2) - P;
      if (s.rows + d + footH > MAX_DEVICE_HEIGHT) {
        d = MAX_DEVICE_HEIGHT - s.rows - footH;
        s.full = true;
      }
      if (d >= 1) {
        prependRows(frameC, d);
        s.minOff = P;
        s.edgeT = edge;
        added = true;
      }
    }
    if (!added) {
      // 滚动位置说已经到了没截过的地方，画面却还是截过的样子：页面还没画好，等一下再截
      if (est != null && !far) {
        const Pe = ref.P + est;
        if (Pe + span > s.maxOff + 2 || Pe < s.minOff - 2) return 'stale';
      }
      return 'inside';
    }
    showPreview(P < 0 && s.edgeT === edge);
    return 'added';
  }

  // 开始时把“两张里一模一样的行”当成了不动的栏，但其中挨着内容的几行可能只是碰巧一样的空白内容。
  // 每接一张就验证一次：上一张这几行和第一张不一样、却和新的一张里同一位置的内容一样，说明它们是内容，栏要缩回去
  function sameRow(a, ya, b, yb, W, x0, x1) {
    const n = Math.min(160, x1 - x0);
    for (let i = 0; i < n; i++) {
      const x = x0 + Math.floor(((x1 - x0) * i) / n);
      const ia = (ya * W + x) * 4;
      const ib = (yb * W + x) * 4;
      if (a[ia] !== b[ib] || a[ia + 1] !== b[ib + 1] || a[ia + 2] !== b[ib + 2]) return false;
    }
    return true;
  }

  function checkBands(frameC, curPx, ref, o) {
    const s = ui.scroll;
    const W = frameC.width;
    const H = frameC.height;
    const F = s.first.px;
    if (o > 0 && ref === s.edgeB && s.footer) {
      let m = 0;
      while (m < s.bottom - s.geoBottom && m < o) {
        const yr = H - s.bottom + m;
        const yc = yr - o;
        if (yc < s.top || sameRow(ref.px, yr, F, yr, W, s.x0, s.x1) || !sameRow(ref.px, yr, curPx, yc, W, s.x0, s.x1)) break;
        m++;
      }
      if (m > 0) {
        s.bottom -= m;
        s.maxOff += m;
        const f = document.createElement('canvas');
        f.width = W;
        f.height = s.bottom;
        if (s.bottom > 0) f.getContext('2d').drawImage(s.first.c, 0, H - s.bottom, W, s.bottom, 0, 0, W, s.bottom);
        s.footer = s.bottom > 0 ? f : null;
        // 这几行（上一张的）就是紧接在已截内容下面的内容
        appendRows(ref.c, m, H - s.bottom - m);
      }
    } else if (o < 0 && ref === s.edgeT) {
      let m = 0;
      while (m < s.top - s.geoTop && m < -o) {
        const yr = s.top - 1 - m;
        const yc = yr - o;
        if (yc >= H - s.bottom || sameRow(ref.px, yr, F, yr, W, s.x0, s.x1) || !sameRow(ref.px, yr, curPx, yc, W, s.x0, s.x1)) break;
        m++;
      }
      if (m > 0) {
        // 拼接图里顶栏最下面这几行换成上一张同一位置的内容，内容就往上多了 m 行
        const ctx = s.canvas.getContext('2d');
        ctx.drawImage(ref.c, s.x0, s.top - m, s.x1 - s.x0, m, s.x0, s.top - m, s.x1 - s.x0, m);
        s.top -= m;
        s.edgeT.P -= m;
        if (s.edgeB !== s.edgeT) s.edgeB.P -= m;
        s.minOff -= m;
      }
    }
  }

  // 新的一张最下面 d 行（底栏上面）接到拼接图下面
  function appendRows(frameC, d, from) {
    const s = ui.scroll;
    const W = frameC.width;
    const srcY = from != null ? from : frameC.height - s.bottom - d;
    ensureHeight(s, s.rows + d);
    const ctx = s.canvas.getContext('2d');
    // 只有在滚的那个框所在的几列会变长；另一边保持第一张的样子，下面用它的底色补上
    if (s.split) {
      ctx.fillStyle = s.fill;
      if (s.x0 > 0) ctx.fillRect(0, s.rows, s.x0, d);
      if (s.x1 < W) ctx.fillRect(s.x1, s.rows, W - s.x1, d);
    }
    ctx.drawImage(frameC, s.x0, srcY, s.x1 - s.x0, d, s.x0, s.rows, s.x1 - s.x0, d);
    s.rows += d;
  }

  // 新的一张最上面 d 行（顶栏下面）加到拼接图上面：滚动的几列整体往下挪，顶栏和另一边不动
  function prependRows(frameC, d) {
    const s = ui.scroll;
    const old = s.canvas;
    const W = old.width;
    const grown = document.createElement('canvas');
    grown.width = W;
    grown.height = Math.min(MAX_DEVICE_HEIGHT, Math.max(s.rows + d, old.height + d));
    const ctx = grown.getContext('2d');
    ctx.drawImage(old, 0, 0, W, s.rows, 0, 0, W, s.rows);
    const body = s.rows - s.top;
    if (body > 0) ctx.drawImage(old, s.x0, s.top, s.x1 - s.x0, body, s.x0, s.top + d, s.x1 - s.x0, body);
    if (s.split) {
      ctx.fillStyle = s.fill;
      if (s.x0 > 0) ctx.fillRect(0, s.rows, s.x0, d);
      if (s.x1 < W) ctx.fillRect(s.x1, s.rows, W - s.x1, d);
    }
    ctx.drawImage(frameC, s.x0, s.top, s.x1 - s.x0, d, s.x0, s.top, s.x1 - s.x0, d);
    s.clip.replaceChild(grown, old);
    s.canvas = grown;
    s.rows += d;
    s.prependedRows += d;
  }

  async function settle() {
    await frame();
    await frame();
    await sleep(120);
  }

  // 补空隙时的一步：截到的画面接上了（最上/最下那张往前走了）就返回 true；
  // 没接上就等一会儿再截，最多等四次；页面根本没滚到那里就马上返回 false
  async function stepShot(down, before) {
    const s = ui.scroll;
    for (let wait = 0; wait < 4; wait++) {
      if (wait) await sleep(250 * wait);
      const r = await shoot();
      if (r == null) return null;
      const now = down ? s.edgeB.pos : s.edgeT.pos;
      if (down ? now > before + 0.5 : now < before - 0.5) return true;
      if (Math.abs(getPos(s.target) - before) < 0.5) return false;
    }
    return false;
  }

  // 截一张接上去。截图那一刻滚动位置还在变、或者画面还没刷新（和上一张一样），就等一下再截
  async function shoot(opts = {}) {
    const s = ui.scroll;
    let result = 'same';
    for (let tryNo = 0; tryNo < 3; tryNo++) {
      await settle();
      if (tryNo) await sleep(200);
      const before = getPos(s.target);
      const shot = await grab();
      if (!ui || ui.scroll !== s) return null;
      const after = getPos(s.target);
      if (Math.abs(after - before) > 0.5 && tryNo < 2) continue; // 截图时还在滚
      s.allowFar = !!opts.allowFar;
      s.guessOk = tryNo >= 1;
      result = addFrame(cropFrame(shot.img, shot.scale), after);
      s.allowFar = false;
      s.guessOk = false;
      if (result === 'unsure') continue;
      // 位置变了但画面一样：多半是页面还没画好，再等等
      if (result === 'stale' && tryNo < 1 && !s.stuckAt) continue;
      // 滚动位置一直变、画面却一直不变（有的网页会这样）：记下来，之后不再反复等
      if (result === 'stale') s.stuckAt = after;
      else if (result === 'added') s.stuckAt = 0;
      return result;
    }
    return result;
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
        if (!s.first) {
          if ((await shoot()) == null) return;
        } else {
          let r = s.retarget ? await shoot() : null;
          if (r === null && (!ui || ui.scroll !== s)) return;
          // 一步一步滚过去补上空隙：每步不超过大半屏，保证和已截的最上/最下那张有重叠。
          // 往下超出就从最下面那张往下补，往上超出就从最上面那张往上补。
          // 很长的页面滚动后要过一会儿才画好：这一步没接上就多等一会儿再截，绝不把隔得很远的两张硬拼在一起
          const userPos = getPos(s.target);
          let moved = false;
          for (let round = 0; round < 2 && r !== 'done'; round++) {
            for (let guard = 0; guard < 400 && ui && ui.scroll === s && !s.full; guard++) {
              const H = s.first.c.height;
              const span = s.moved ? H - s.top - s.bottom : Math.max(1, H - s.geoTop - s.geoBottom);
              const step = Math.max(8, (span * 0.6) / ui.scale);
              const down = userPos - s.edgeB.pos > step;
              const up = !down && s.edgeT.pos - userPos > step;
              if (!down && !up) break;
              const before = down ? s.edgeB.pos : s.edgeT.pos;
              setPos(s.target, down ? before + step : Math.max(0, before - step));
              moved = true;
              const got = await stepShot(down, before);
              if (got == null) return;
              if (!got) break; // 页面不让滚到那里，或者一直没画好
            }
            if (!ui || ui.scroll !== s) return;
            if (moved) setPos(s.target, userPos);
            // 停下的位置还在已截范围外面，就等到画面接上为止（最多等几次）
            for (let wait = 0; wait < 4; wait++) {
              if (wait) await sleep(250 * wait);
              r = await shoot();
              if (r == null) return;
              const p = getPos(s.target);
              if (r !== 'far' && p <= s.edgeB.pos + 0.5 && p >= s.edgeT.pos - 0.5) break;
              if (r === 'same' && !moved) break;
            }
            if (r !== 'far') r = 'done';
          }
          if (r === 'far') {
            // 实在接不上（页面一直不让中间那段画出来）：只好接在后面，中间会缺一段
            if ((await shoot({ allowFar: true })) == null) return;
          }
        }
        say(s.full ? T('shotMaxReached') : T('shotScrollHint') + ` · ${s.canvas.width}×${s.rows + (s.footer ? s.footer.height : 0)}`);
      } while (s.pending && ui && ui.scroll === s);
    } catch (e) {
      alertError(e);
    } finally {
      s.running = false;
    }
  }

  // 标记从网页坐标换成拼接图上的像素坐标
  function marksForImage(marks, r, scale, s) {
    const P = (p, yOffset = 0) => ({ x: (p.x - r.left) * scale, y: (p.y - r.top) * scale + yOffset });
    return marks.map((m) => {
      const o = clone(m);
      const bounds = M.bounds(m);
      const centerX = (bounds.x + bounds.w / 2 - r.left) * scale;
      const centerY = (bounds.y + bounds.h / 2 - r.top) * scale;
      const inScrollingBody = centerX >= s.x0 && centerX < s.x1 && centerY >= s.top && centerY < s.first.c.height - s.bottom;
      const yOffset = inScrollingBody ? s.prependedRows : 0;
      if (o.type === 'brush') o.points = o.points.map((p) => P(p, yOffset));
      else if (o.type === 'text') {
        const q = P(o, yOffset);
        o.x = q.x;
        o.y = q.y;
        o.size *= scale;
        if (o.w) o.w *= scale;
      } else {
        o.from = P(o.from, yOffset);
        o.to = P(o.to, yOffset);
      }
      o.width = (o.width || 0) * scale;
      if (o.block) o.block *= scale;
      return o;
    });
  }

  async function finishScroll() {
    const s = ui && ui.scroll;
    if (!s || s.finishing) return;
    s.finishing = true;
    clearTimeout(scrollTimer);
    scrollTimer = 0;
    await pump(); // capture the last scroll position even if its debounce hasn't fired yet
    while (s.running) await sleep(50);
    if (!ui || ui.scroll !== s) return;
    if (s.rows < 1) return cleanup();
    const fh = s.footer ? s.footer.height : 0;
    const out = document.createElement('canvas');
    out.width = s.canvas.width;
    out.height = s.rows + fh;
    const ctx = out.getContext('2d');
    ctx.drawImage(s.canvas, 0, 0, out.width, s.rows, 0, 0, out.width, s.rows);
    if (fh) ctx.drawImage(s.footer, 0, s.rows);
    await sendToEditor(out, marksForImage(s.marks, ui.rect, ui.scale, s));
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.type !== 'shotSelect') return;
    start();
    sendResponse({ ok: true });
  });

  // 测试用
  globalThis.__hnShotState = () => ui;
})();

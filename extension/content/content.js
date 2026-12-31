/* 划线笔记 · 内容脚本：高亮、画笔圈注、笔记编辑、相关笔记提示 */
(function () {
  'use strict';
  if (window.__hnLoaded) return;
  window.__hnLoaded = true;
  const HN = globalThis.HN;
  // 网页里嵌着的子框架（iframe，例如代码演示、文档预览）也会加载这个脚本：
  // 子框架负责认出自己里面被圈住的文字；画笔工具条、相关笔记提醒等只在最外层页面出现。
  const IS_TOP = window === window.top;

  const state = {
    url: HN.normalizeUrl(location.href),
    settings: HN.DEFAULT_SETTINGS,
    notes: new Map(), // 本页笔记 id -> note
    rendered: new Map(), // id -> updatedAt
    unresolved: new Set(),
    penOn: false,
    inkColor: HN.INK_COLORS[0],
    session: null, // 画笔会话里最后一笔 {id, time, bbox}
    selfWrites: 0,
    retries: 0,
    speaking: false, // 正在朗读
  };

  // ---------------- UI 外壳（Shadow DOM，不受页面样式影响） ----------------
  const host = document.createElement('div');
  host.setAttribute('data-hn-ui', '');
  host.style.cssText = 'all: initial; position: absolute; top: 0; left: 0; width: 0; height: 0; z-index: 2147483647;';
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
  <style>
    :host { all: initial; }
    * { box-sizing: border-box; font-family: -apple-system, "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif; }
    .bar { position: fixed; display: none; align-items: center; gap: 4px; padding: 5px 6px; background: #1f2328; border-radius: 10px;
      box-shadow: 0 6px 20px rgba(0,0,0,.25); z-index: 2147483647; }
    .bar.show { display: flex; }
    .dot { width: 20px; height: 20px; border-radius: 50%; border: 2px solid rgba(255,255,255,.85); cursor: pointer; padding: 0; }
    .dot:hover { transform: scale(1.15); }
    .btn { background: transparent; color: #fff; border: 0; font-size: 13px; padding: 3px 7px; border-radius: 6px; cursor: pointer; white-space: nowrap; }
    .btn:hover { background: rgba(255,255,255,.18); color: #fff; }
    .sep { width: 1px; height: 18px; background: rgba(255,255,255,.25); margin: 0 2px; }
    .pop { position: fixed; display: none; width: 300px; background: #fff; color: #1f2328; border-radius: 12px; padding: 12px;
      box-shadow: 0 10px 30px rgba(0,0,0,.22); border: 1px solid #e5e7eb; z-index: 2147483647; font-size: 13px; }
    .pop.show { display: block; }
    .pop .quote { max-height: 72px; overflow: auto; color: #57606a; border-left: 3px solid #ffe066; padding-left: 8px; margin-bottom: 8px; line-height: 1.5; white-space: pre-wrap; }
    .pop textarea { width: 100%; min-height: 70px; resize: vertical; border: 1px solid #d0d7de; border-radius: 8px; padding: 7px; font-size: 13px; line-height: 1.5; outline: none; }
    .pop textarea:focus, .pop input:focus { border-color: #2f6fed; }
    .pop input { width: 100%; border: 1px solid #d0d7de; border-radius: 8px; padding: 6px 7px; font-size: 13px; margin-top: 6px; outline: none; }
    .pop .row { display: flex; align-items: center; gap: 6px; margin-top: 8px; flex-wrap: wrap; }
    .pop .chip { background: #f1f3f5; color: #57606a; border-radius: 999px; padding: 2px 8px; font-size: 12px; }
    .pop .dot { border-color: #fff; box-shadow: 0 0 0 1px #d0d7de; }
    .pop .dot.on { box-shadow: 0 0 0 2px #1f2328; }
    .pop .actions { display: flex; justify-content: space-between; margin-top: 10px; }
    .pop .a { border: 1px solid #d0d7de; background: #fff; border-radius: 7px; padding: 4px 10px; font-size: 12px; cursor: pointer; color: #1f2328; }
    .pop .a.primary { background: #1f2328; color: #fff; border-color: #1f2328; }
    .pop .a:hover { background: #f6f8fa; color: #1f2328; }
    .pop .a.primary:hover { background: #000; color: #fff; border-color: #000; }
    .pop .a.danger { color: #cf222e; }
    .pen-capture { position: fixed; inset: 0; display: none; cursor: crosshair; touch-action: none; z-index: 2147483646; background: rgba(0,0,0,0); }
    .pen-capture.show { display: block; }
    .penbar { position: fixed; top: 14px; left: 50%; transform: translateX(-50%); display: none; align-items: center; gap: 6px;
      background: #1f2328; color: #fff; padding: 7px 10px; border-radius: 12px; box-shadow: 0 6px 20px rgba(0,0,0,.25); z-index: 2147483647; font-size: 13px; }
    .penbar.show { display: flex; }
    .penbar .dot.on { box-shadow: 0 0 0 2px #fff, 0 0 0 4px #888; }
    .penbar .hint { opacity: .7; font-size: 12px; margin: 0 4px; }
    .chipbox { position: fixed; right: 18px; bottom: 18px; display: none; max-width: 320px; background: #fff; color: #1f2328; border: 1px solid #e5e7eb;
      border-radius: 12px; padding: 10px 12px; box-shadow: 0 8px 24px rgba(0,0,0,.18); z-index: 2147483645; font-size: 13px; cursor: pointer; }
    .chipbox.show { display: block; animation: rise .25s ease; }
    .chipbox b { display: block; margin-bottom: 4px; }
    .chipbox .p { color: #57606a; font-size: 12px; line-height: 1.5; max-height: 54px; overflow: hidden; }
    .chipbox .x { position: absolute; right: 8px; top: 4px; color: #8c959f; font-size: 14px; }
    .toast { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); background: #1f2328; color: #fff; padding: 7px 14px;
      border-radius: 999px; font-size: 13px; display: none; z-index: 2147483647; }
    .toast.show { display: block; animation: rise .2s ease; }
    @keyframes rise { from { opacity: 0; transform: translate(var(--tx, 0), 8px); } to { opacity: 1; } }
    .toast { --tx: -50%; }
  </style>
  <div class="bar" id="bar"></div>
  <div class="pop" id="pop"></div>
  <div class="pen-capture" id="cap"></div>
  <div class="penbar" id="penbar"></div>
  <div class="chipbox" id="chip"></div>
  <div class="toast" id="toast"></div>`;
  const $ = (id) => shadow.getElementById(id);
  const bar = $('bar'), pop = $('pop'), cap = $('cap'), penbar = $('penbar'), chip = $('chip'), toastEl = $('toast');

  const SVGNS = 'http://www.w3.org/2000/svg';
  const inkLayer = document.createElementNS(SVGNS, 'svg');
  inkLayer.setAttribute('class', 'hn-ink-layer');
  inkLayer.setAttribute('data-hn-ui', '');

  function mount() {
    if (!host.isConnected) document.documentElement.appendChild(host);
    if (!inkLayer.isConnected) document.documentElement.appendChild(inkLayer);
    sizeInkLayer();
  }
  function sizeInkLayer() {
    const de = document.documentElement;
    const w = Math.max(de.scrollWidth, document.body ? document.body.scrollWidth : 0);
    const h = Math.max(de.scrollHeight, document.body ? document.body.scrollHeight : 0);
    inkLayer.setAttribute('width', w);
    inkLayer.setAttribute('height', h);
    inkLayer.style.width = w + 'px';
    inkLayer.style.height = h + 'px';
  }

  let toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1800);
  }

  function esc(s) {
    return String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    toast(HN.t('copied'));
  }

  // ---------------- 保存 ----------------
  async function save(note) {
    state.selfWrites++;
    state.notes.set(note.id, note);
    await HN.store.put(note);
    state.rendered.set(note.id, note.updatedAt);
    if (state.settings.aiEnabled && state.settings.aiAutoTag) {
      chrome.runtime.sendMessage({ type: 'aiTag', id: note.id }).catch(() => {});
    }
  }
  async function removeNote(id) {
    state.selfWrites++;
    unrender(id);
    state.notes.delete(id);
    await HN.store.remove(id);
  }

  function baseNote(extra) {
    return Object.assign(
      {
        id: HN.uid(),
        url: state.url,
        pageTitle: state.pageTitle || document.title || state.url,
        site: state.site || HN.siteOf(location.href),
        frameUrl: IS_TOP ? undefined : HN.normalizeUrl(location.href),
        note: '',
        tags: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      extra
    );
  }

  // ---------------- 文本高亮 ----------------
  function currentRange() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const r = sel.getRangeAt(0);
    if (!r.toString().trim()) return null;
    const node = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentElement;
    if (node && (node.closest('[data-hn-ui]') || node.closest('input, textarea, [contenteditable=""], [contenteditable="true"]'))) return null;
    return r;
  }

  async function createHighlight(color, openEditor) {
    const range = currentRange();
    hideBar();
    if (!range) {
      toast(HN.t('selectTextFirst'));
      return null;
    }
    const index = HN.buildIndex();
    const anchor = HN.describeRange(range, index);
    if (!anchor || !anchor.text) return null;
    const note = baseNote({ type: 'highlight', color: color || 'yellow', text: anchor.text, prefix: anchor.prefix, suffix: anchor.suffix, pos: anchor.pos });
    HN.autoOrganize(note, state.settings);
    withoutObserver(() => HN.wrapOffsets(index, anchor.start, anchor.end, note));
    window.getSelection().removeAllRanges();
    await save(note);
    if (openEditor) openPopover(note.id);
    return note;
  }

  function applyHighlight(note, index) {
    const loc = HN.locate(note, index);
    if (!loc) return false;
    withoutObserver(() => HN.wrapOffsets(index, loc.start, loc.end, note));
    return true;
  }

  // ---------------- 画笔圈注 ----------------
  function pathD(pts, dx, dy) {
    dx = dx || 0;
    dy = dy || 0;
    if (!pts.length) return '';
    const P = (i) => [pts[i][0] + dx, pts[i][1] + dy];
    if (pts.length < 3) return 'M' + pts.map((p, i) => P(i).join(',')).join(' L');
    let d = 'M' + P(0).join(',');
    for (let i = 1; i < pts.length - 1; i++) {
      const [x1, y1] = P(i);
      const [x2, y2] = P(i + 1);
      d += ` Q${x1},${y1} ${((x1 + x2) / 2).toFixed(1)},${((y1 + y2) / 2).toFixed(1)}`;
    }
    const last = P(pts.length - 1);
    return d + ` L${last[0]},${last[1]}`;
  }

  function bboxOf(strokes) {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    strokes.forEach((s) => s.points.forEach(([x, y]) => {
      x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y);
    }));
    return { x1, y1, x2, y2 };
  }

  function isClosed(pts) {
    if (pts.length < 8) return false;
    const b = bboxOf([{ points: pts }]);
    const diag = Math.hypot(b.x2 - b.x1, b.y2 - b.y1);
    const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1];
    return Math.hypot(ax - bx, ay - by) < Math.max(40, diag * 0.4) && b.y2 - b.y1 > 14;
  }

  function pointInPoly(x, y, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi) inside = !inside;
    }
    return inside;
  }

  const wordSeg = Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null;

  /** 找出被圈住（或划线标出）的文字，返回 {text, range} */
  function captureText(strokes) {
    const sx = window.scrollX, sy = window.scrollY;
    const b = bboxOf(strokes);
    const vb = { x1: b.x1 - sx, y1: b.y1 - sy, x2: b.x2 - sx, y2: b.y2 - sy };
    const closedStrokes = strokes.filter((s) => isClosed(s.points)).map((s) => s.points.map(([x, y]) => [x - sx, y - sy]));
    const lineStrokes = strokes.filter((s) => !isClosed(s.points));
    const index = HN.buildIndex();
    const hits = [];
    const probe = document.createRange();
    for (const item of index.nodes) {
      const v = item.node.nodeValue;
      if (!v.trim()) continue;
      probe.selectNodeContents(item.node);
      const nr = probe.getBoundingClientRect();
      if (nr.right < vb.x1 - 4 || nr.left > vb.x2 + 4 || nr.bottom < vb.y1 - 30 || nr.top > vb.y2 + 8) continue;
      // 被滚动区域裁掉、看不见的文字不算被圈住
      const vis = visibleRect(clippingAncestors(item.node.parentElement));
      const segs = wordSeg ? [...wordSeg.segment(v)] : v.split(/(\s+)/).reduce((acc, s) => {
        acc.push({ segment: s, index: acc.length ? acc[acc.length - 1].index + acc[acc.length - 1].segment.length : 0 });
        return acc;
      }, []);
      for (const s of segs) {
        if (!s.segment.trim()) continue;
        probe.setStart(item.node, s.index);
        probe.setEnd(item.node, s.index + s.segment.length);
        const r = probe.getBoundingClientRect();
        if (!r.width && !r.height) continue;
        const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
        if (vis && (cx < vis.x1 || cx > vis.x2 || cy < vis.y1 || cy > vis.y2)) continue;
        let hit = closedStrokes.some((poly) => pointInPoly(cx, cy, poly));
        if (!hit) {
          hit = lineStrokes.some((st) => {
            const ys = st.points.map((p) => p[1] - sy), xs = st.points.map((p) => p[0] - sx);
            const minX = Math.min(...xs), maxX = Math.max(...xs);
            const midY = ys.reduce((a, c) => a + c, 0) / ys.length;
            const flat = Math.max(...ys) - Math.min(...ys) < 30;
            // 下划线：线在文字底部附近；删除线：穿过文字中间
            return flat && cx >= minX - 2 && cx <= maxX + 2 && midY >= r.top + r.height * 0.3 && midY <= r.bottom + 12;
          });
        }
        if (hit) hits.push({ start: item.start + s.index, end: item.start + s.index + s.segment.length });
        if (hits.length > 3000) break;
      }
    }
    if (!hits.length) return { text: '', anchor: null, rect: null };
    hits.sort((a, b) => a.start - b.start);
    const start = hits[0].start, end = hits[hits.length - 1].end;
    // 只拼接命中的词，保持阅读顺序
    let text = '';
    let prevEnd = -1;
    hits.forEach((h) => {
      const between = prevEnd >= 0 ? index.text.slice(prevEnd, h.start) : '';
      if (prevEnd >= 0) text += /\s/.test(between) || between.length > 0 ? (/[\u3400-\u9fff]/.test(index.text[h.start]) && !/\s/.test(between) ? '' : ' ') : '';
      text += index.text.slice(h.start, h.end);
      prevEnd = h.end;
    });
    const range = HN.rangeFromOffsets(index, start, end);
    const anchor = range ? HN.describeRange(range, index) : null;
    const rr = range ? range.getBoundingClientRect() : null;
    return {
      text: text.replace(/\s+/g, ' ').trim().slice(0, 2000),
      anchor,
      rect: rr ? { x: Math.round(rr.left + sx), y: Math.round(rr.top + sy) } : null,
    };
  }

  // 笔迹按"被圈住的文字"定位：页面滚动（包括网页里某个可滚动的小区域）、
  // 布局变化或跳转后，都按那段文字现在的位置重新摆放，并裁掉滚出可见区的部分。
  const inkAnchors = new Map(); // id -> { range, clippers, lastTry }
  let clipSeq = 0;
  let inkDefs = null;

  function clippingAncestors(el) {
    const out = [];
    const de = document.documentElement, body = document.body;
    for (let e = el; e && e !== body && e !== de; e = e.parentElement) {
      let cs;
      try { cs = getComputedStyle(e); } catch (err) { break; }
      const ov = (cs.overflowX || '') + ' ' + (cs.overflowY || '') + ' ' + (cs.overflow || '');
      if (/auto|scroll|hidden|clip|overlay/.test(ov)) out.push(e);
      if (cs.position === 'fixed') break;
    }
    return out;
  }
  /** 一组裁剪祖先在视口里的可见交集；没有就返回 null（表示不裁剪） */
  function visibleRect(clippers) {
    if (!clippers || !clippers.length) return null;
    let x1 = -Infinity, y1 = -Infinity, x2 = Infinity, y2 = Infinity;
    for (const c of clippers) {
      if (!c.isConnected) continue;
      const r = c.getBoundingClientRect();
      if (!r.width && !r.height) continue;
      const bl = c.clientLeft || 0, bt = c.clientTop || 0;
      const w = c.clientWidth || r.width, h = c.clientHeight || r.height;
      x1 = Math.max(x1, r.left + bl); y1 = Math.max(y1, r.top + bt);
      x2 = Math.min(x2, r.left + bl + w); y2 = Math.min(y2, r.top + bt + h);
    }
    if (x1 === -Infinity && x2 === Infinity) return null;
    return { x1, y1, x2: Math.max(x1, x2), y2: Math.max(y1, y2) };
  }

  function rangeAlive(r) {
    return r && r.startContainer && r.startContainer.isConnected && r.endContainer.isConnected && !r.collapsed;
  }
  function inkAnchor(note, fresh) {
    let a = inkAnchors.get(note.id);
    if (!fresh && a && rangeAlive(a.range)) return a;
    if (!(note.anchor && note.anchor.text && note.origin)) return null;
    const now = Date.now();
    if (!fresh && a && !a.range && now - a.lastTry < 1000) return a;
    const index = HN.buildIndex();
    const loc = HN.locate(note.anchor, index);
    const r = loc && HN.rangeFromOffsets(index, loc.start, loc.end);
    const el = r && (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement);
    a = { range: r || null, clippers: el ? clippingAncestors(el) : [], lastTry: now };
    inkAnchors.set(note.id, a);
    return a;
  }

  function placeInk(note, g) {
    g = g || inkLayer.querySelector('g[data-hn-id="' + note.id + '"]');
    if (!g) return;
    const a = inkAnchor(note);
    if (!a) {
      // 没圈到文字的笔迹：留在画下时的位置
      g.removeAttribute('transform');
      g.removeAttribute('clip-path');
      g.style.display = '';
      return;
    }
    const rr = a.range && a.range.getBoundingClientRect();
    if (!rr || (!rr.width && !rr.height)) {
      // 那段文字暂时不在页面上（被收起、换页或还没加载）：先藏起来，不画在错的地方
      g.style.display = 'none';
      return;
    }
    const sx = window.scrollX, sy = window.scrollY;
    const dx = Math.round(rr.left + sx - note.origin.x);
    const dy = Math.round(rr.top + sy - note.origin.y);
    g.style.display = '';
    g.setAttribute('transform', 'translate(' + dx + ' ' + dy + ')');
    const vr = visibleRect(a.clippers);
    if (!vr) {
      g.removeAttribute('clip-path');
      return;
    }
    if (!inkDefs || !inkDefs.isConnected) {
      inkDefs = document.createElementNS(SVGNS, 'defs');
      inkLayer.insertBefore(inkDefs, inkLayer.firstChild);
    }
    let cid = g.getAttribute('data-hn-clip');
    if (!cid) {
      cid = 'hn-clip-' + (++clipSeq) + '-' + Math.random().toString(36).slice(2, 7);
      g.setAttribute('data-hn-clip', cid);
    }
    let cp = inkDefs.querySelector('#' + cid);
    if (!cp) {
      cp = document.createElementNS(SVGNS, 'clipPath');
      cp.setAttribute('id', cid);
      cp.setAttribute('clipPathUnits', 'userSpaceOnUse');
      cp.appendChild(document.createElementNS(SVGNS, 'rect'));
      inkDefs.appendChild(cp);
    }
    // clipPath 用的是 g 自己的坐标（已经平移过），所以要减掉 dx/dy
    const rect = cp.firstChild;
    rect.setAttribute('x', Math.round(vr.x1 + sx - dx - 2));
    rect.setAttribute('y', Math.round(vr.y1 + sy - dy - 2));
    rect.setAttribute('width', Math.round(vr.x2 - vr.x1 + 4));
    rect.setAttribute('height', Math.round(vr.y2 - vr.y1 + 4));
    g.setAttribute('clip-path', 'url(#' + cid + ')');
  }

  function removeInkGroup(id) {
    const g = inkLayer.querySelector('g[data-hn-id="' + id + '"]');
    if (g) {
      const cid = g.getAttribute('data-hn-clip');
      if (cid && inkDefs) {
        const cp = inkDefs.querySelector('#' + cid);
        if (cp) cp.remove();
      }
      g.remove();
    }
    inkAnchors.delete(id);
  }

  function renderInk(note) {
    removeInkGroup(note.id);
    const g = document.createElementNS(SVGNS, 'g');
    g.setAttribute('data-hn-id', note.id);
    note.strokes.forEach((s) => {
      const d = pathD(s.points);
      const hit = document.createElementNS(SVGNS, 'path');
      hit.setAttribute('d', d);
      hit.setAttribute('class', 'hn-ink-hit');
      hit.setAttribute('fill', 'none');
      hit.setAttribute('stroke-width', '16');
      const p = document.createElementNS(SVGNS, 'path');
      p.setAttribute('d', d);
      p.setAttribute('class', 'hn-ink-path');
      p.setAttribute('fill', 'none');
      p.setAttribute('stroke', s.color || note.inkColor || HN.INK_COLORS[0]);
      p.setAttribute('stroke-width', s.width || 3);
      p.setAttribute('stroke-linecap', 'round');
      p.setAttribute('stroke-linejoin', 'round');
      p.setAttribute('opacity', '0.85');
      g.appendChild(p);
      g.appendChild(hit);
    });
    inkLayer.appendChild(g);
    placeInk(note, g);
  }

  let placeQueued = false;
  function placeAllInk() {
    if (placeQueued) return;
    placeQueued = true;
    const run = () => {
      placeQueued = false;
      state.notes.forEach((n) => n.type === 'ink' && state.rendered.has(n.id) && placeInk(n));
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
    else setTimeout(run, 16);
  }
  const hasInk = () => [...state.notes.values()].some((n) => n.type === 'ink');
  // capture: true 才能收到网页里小区域（不是整页）的滚动
  document.addEventListener('scroll', () => hasInk() && placeAllInk(), { capture: true, passive: true });
  // 内容加载、折叠展开等不触发滚动的布局变化
  setInterval(() => hasInk() && !document.hidden && placeAllInk(), 800);

  /** 画笔模式下的鼠标：一支笔，笔尖颜色跟随当前墨水颜色，热点在笔尖（左下角） */
  HN.penCursor = function (color) {
    const shape = (stroke, sw) =>
      `<g fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round">` +
      '<polygon points="2,30 4.5,22.5 9.5,27.5"/><polygon points="4.5,22.5 22,5 27,10 9.5,27.5"/><polygon points="22,5 25,2 30,7 27,10"/></g>';
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">' +
      shape('#ffffff', 3.5) +
      `<polygon points="2,30 4.5,22.5 9.5,27.5" fill="${color}"/>` +
      '<polygon points="4.5,22.5 22,5 27,10 9.5,27.5" fill="#fdfdfd"/>' +
      '<polygon points="22,5 25,2 30,7 27,10" fill="#f4a6b8"/>' +
      shape('#1f2328', 1.4) +
      '</svg>';
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 2 30, crosshair`;
  };
  function updatePenCursor() {
    cap.style.cursor = HN.penCursor(state.inkColor);
  }

  let drawing = null;
  function setPen(on) {
    state.penOn = on;
    hideBar();
    hidePopover();
    cap.classList.toggle('show', on);
    penbar.classList.toggle('show', on);
    state.session = null;
    if (on) {
      mount();
      updatePenCursor();
      renderPenbar();
      toast(HN.t('penOn'));
    }
  }
  function renderPenbar() {
    penbar.innerHTML =
      `<span>${esc(HN.t('penLabel'))}</span>` +
      HN.INK_COLORS.map((c) => `<button class="dot ${c === state.inkColor ? 'on' : ''}" data-c="${c}" style="background:${c}" title="${esc(HN.t('changeColor'))}"></button>`).join('') +
      `<span class="hint">${esc(HN.t('penHint'))}</span>` +
      `<button class="btn" data-act="undo">${esc(HN.t('undo'))}</button><button class="btn" data-act="done">${esc(HN.t('done'))}</button>`;
  }
  penbar.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.c) {
      state.inkColor = t.dataset.c;
      updatePenCursor();
      renderPenbar();
    } else if (t.dataset.act === 'done') setPen(false);
    else if (t.dataset.act === 'undo') {
      const r = state.remote;
      if (r && (!state.session || r.time > state.session.time)) {
        // 上一笔是画在嵌入的子框架里的，让那个框架去撤销
        state.remote = null;
        sendToFrame(r.win, { cmd: 'undo' });
      } else await undoLast();
    }
  });

  async function undoLast() {
    if (!state.session) return;
    const n = state.notes.get(state.session.id);
    if (n) {
      if (n.strokes.length > 1) {
        n.strokes.pop();
        Object.assign(n, inkTextFields(n.strokes));
        renderInk(n);
        await save(n);
      } else await removeNote(n.id);
    }
    state.session = null;
    toast(HN.t('undone'));
  }

  function inkTextFields(strokes) {
    const c = captureText(strokes);
    return { text: c.text, anchor: c.anchor ? { text: c.anchor.text, prefix: c.anchor.prefix, suffix: c.anchor.suffix, pos: c.anchor.pos } : null, origin: c.rect, pos: c.anchor ? c.anchor.pos : 0 };
  }

  cap.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    cap.setPointerCapture(e.pointerId);
    const pt = [Math.round(e.clientX + window.scrollX), Math.round(e.clientY + window.scrollY)];
    const live = document.createElementNS(SVGNS, 'path');
    live.setAttribute('fill', 'none');
    live.setAttribute('stroke', state.inkColor);
    live.setAttribute('stroke-width', '3');
    live.setAttribute('stroke-linecap', 'round');
    live.setAttribute('stroke-linejoin', 'round');
    live.setAttribute('opacity', '0.85');
    inkLayer.appendChild(live);
    drawing = { points: [pt], live };
  });
  cap.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const pt = [Math.round(e.clientX + window.scrollX), Math.round(e.clientY + window.scrollY)];
    const last = drawing.points[drawing.points.length - 1];
    if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 2) return;
    drawing.points.push(pt);
    drawing.live.setAttribute('d', pathD(drawing.points));
  });
  async function endStroke() {
    if (!drawing) return;
    const { points, live } = drawing;
    drawing = null;
    live.remove();
    if (points.length < 3) return;
    const sx = window.scrollX, sy = window.scrollY;
    await routeStroke(points.map(([x, y]) => [x - sx, y - sy]), state.inkColor);
  }

  // ---- 嵌入框架（iframe）里的圈注 ----
  // 笔画在哪个 iframe 上，就把这一笔（换算成那个框架里的坐标）交给它自己去认字、保存和显示。
  // 笔画本身经由扩展后台转交，网页脚本拿不到；网页之间只传一个一次性的编号。
  function frameUnder(vpPoints) {
    const b = bboxOf([{ points: vpPoints }]);
    const cx = (b.x1 + b.x2) / 2, cy = (b.y1 + b.y2) / 2;
    if (typeof document.elementsFromPoint !== 'function') return null;
    const els = document.elementsFromPoint(cx, cy) || [];
    const el = els.find((e) => !(e.hasAttribute && e.hasAttribute('data-hn-ui')) && !(e.closest && e.closest('[data-hn-ui]')));
    if (!el || !/^(IFRAME|FRAME)$/i.test(el.tagName) || !el.contentWindow) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const ox = r.left + (el.clientLeft || 0) + (parseFloat(cs.paddingLeft) || 0);
    const oy = r.top + (el.clientTop || 0) + (parseFloat(cs.paddingTop) || 0);
    return { el, ox, oy };
  }
  async function sendToFrame(win, payload) {
    const res = await chrome.runtime.sendMessage({ type: 'stashInk', payload }).catch(() => null);
    if (!res || !res.id) return false;
    try {
      win.postMessage({ __hnInk: res.id }, '*');
    } catch (e) {}
    return res.id;
  }
  async function routeStroke(vpPoints, color) {
    const f = frameUnder(vpPoints);
    if (f) {
      const inner = vpPoints.map(([x, y]) => [Math.round(x - f.ox), Math.round(y - f.oy)]);
      const id = await sendToFrame(f.el.contentWindow, { points: inner, color });
      if (id) {
        // 如果那个框架里没有本插件（例如浏览器不允许），就收回来在这一层照常保存
        await new Promise((r) => setTimeout(r, 900));
        const back = await chrome.runtime.sendMessage({ type: 'takeInk', id }).catch(() => null);
        if (!back || !back.payload) {
          state.remote = { win: f.el.contentWindow, time: Date.now() };
          return;
        }
      }
    }
    const sx = window.scrollX, sy = window.scrollY;
    await commitStroke(vpPoints.map(([x, y]) => [x + sx, y + sy]), color);
  }
  if (!IS_TOP) {
    window.addEventListener('message', async (e) => {
      if (e.source !== window.parent || !e.data || typeof e.data.__hnInk !== 'string') return;
      const res = await chrome.runtime.sendMessage({ type: 'takeInk', id: e.data.__hnInk }).catch(() => null);
      const p = res && res.payload;
      if (!p) return;
      await ready;
      if (p.cmd === 'undo') {
        if (state.remote) {
          const r = state.remote;
          state.remote = null;
          sendToFrame(r.win, { cmd: 'undo' });
        } else await undoLast();
        return;
      }
      if (Array.isArray(p.points) && p.points.length >= 3) await routeStroke(p.points, p.color || HN.INK_COLORS[0]);
    });
  }

  async function commitStroke(points, color) {
    const stroke = { points, color, width: 3 };
    const bb = bboxOf([stroke]);
    const now = Date.now();
    const s = state.session;
    let note;
    if (s && now - s.time < 4000 && state.notes.get(s.id) && !(bb.x2 < s.bbox.x1 - 30 || bb.x1 > s.bbox.x2 + 30 || bb.y2 < s.bbox.y1 - 30 || bb.y1 > s.bbox.y2 + 30)) {
      note = state.notes.get(s.id);
      note.strokes.push(stroke);
    } else {
      note = baseNote({ type: 'ink', inkColor: color, strokes: [stroke] });
    }
    Object.assign(note, inkTextFields(note.strokes));
    HN.autoOrganize(note, state.settings);
    renderInk(note);
    state.session = { id: note.id, time: now, bbox: bboxOf(note.strokes) };
    state.remote = null;
    await save(note);
    toast(note.text ? HN.t('inkSaved', note.text.slice(0, 18) + (note.text.length > 18 ? '…' : '')) : HN.t('inkSavedNoText'));
  }
  cap.addEventListener('pointerup', endStroke);
  cap.addEventListener('pointercancel', endStroke);

  // ---------------- 选区工具条 ----------------
  function renderBar() {
    bar.innerHTML =
      Object.keys(HN.COLORS)
        .map((k) => `<button class="dot" data-color="${k}" title="${esc(HN.colorLabel(k, state.settings))}" style="background:${HN.COLORS[k].hex}"></button>`)
        .join('') +
      `<span class="sep"></span><button class="btn" data-act="note" title="${esc(HN.t('barNoteTitle'))}">${esc(HN.t('barNote'))}</button>` +
      `<button class="btn" data-act="copy" title="${esc(HN.t('barCopyTitle'))}">${esc(HN.t('barCopy'))}</button>` +
      `<button class="btn" data-act="pen" title="${esc(HN.t('barPenTitle'))}">✍️</button>` +
      (state.settings.speakEnabled && HN.speech && HN.speech.supported()
        ? `<button class="btn" data-act="speak" title="${esc(HN.t(state.speaking ? 'speakStop' : 'speak'))}">${state.speaking ? '⏹' : '🔊'}</button>`
        : '');
  }

  // ---------------- 朗读（只用本机声音，只在用户点 🔊 或右键菜单时才读） ----------------
  function refreshBar() {
    if (bar.classList.contains('show')) renderBar();
  }
  async function speakTexts(texts) {
    if (!state.settings.speakEnabled || !HN.speech) return;
    if (!HN.speech.supported()) return toast(HN.t('speakUnsupported'));
    const res = await HN.speech.speak(texts, state.settings, {
      onEnd: () => {
        state.speaking = false;
        refreshBar();
      },
      onFallback: () => toast(HN.t('speakFellBack')),
    });
    if (res.ok) {
      state.speaking = true;
      refreshBar();
    }
    if (res.missing && res.missing.length) toast(HN.t('speakNoVoice', res.missing.map((l) => (l === 'zh' ? HN.t('speakLang_zh') : HN.t('speakLang_en'))).join(HN.t('listSep'))));
    else if (res.ok) toast(HN.t('speakStarted'));
    else if (res.empty) toast(HN.t('speakNothing'));
  }
  function stopSpeaking() {
    if (HN.speech && state.speaking) HN.speech.stop();
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.speaking) stopSpeaking();
  }, true);
  function showBar() {
    if (!state.settings.showSelectionToolbar || state.penOn) return;
    const r = currentRange();
    if (!r) return hideBar();
    const rects = r.getClientRects();
    const last = rects[rects.length - 1] || r.getBoundingClientRect();
    mount();
    renderBar();
    bar.classList.add('show');
    const bw = bar.offsetWidth || 230, bh = bar.offsetHeight || 34;
    let x = Math.min(window.innerWidth - bw - 8, Math.max(8, last.right - bw / 2));
    let y = last.bottom + 8;
    if (y + bh > window.innerHeight - 8) y = Math.max(8, r.getBoundingClientRect().top - bh - 8);
    bar.style.left = x + 'px';
    bar.style.top = y + 'px';
  }
  function hideBar() {
    bar.classList.remove('show');
  }
  bar.addEventListener('mousedown', (e) => e.preventDefault()); // 保持选区
  bar.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.color) await createHighlight(t.dataset.color, false);
    else if (t.dataset.act === 'note') await createHighlight('yellow', true);
    else if (t.dataset.act === 'copy') {
      const r = currentRange();
      if (r) await copyText('> ' + r.toString().trim().replace(/\n+/g, '\n> ') + `\n\n— [${document.title}](${state.url})`);
      hideBar();
    } else if (t.dataset.act === 'pen') setPen(true);
    else if (t.dataset.act === 'speak') {
      if (state.speaking) return stopSpeaking();
      const r = currentRange();
      if (r) await speakTexts([r.toString()]);
    }
  });

  document.addEventListener('mouseup', (e) => {
    if (e.composedPath().includes(host)) return;
    setTimeout(showBar, 10);
  });
  document.addEventListener('keyup', (e) => {
    if (e.shiftKey || e.key === 'Shift') setTimeout(showBar, 10);
  });
  document.addEventListener('mousedown', (e) => {
    if (e.composedPath().includes(host)) return;
    hideBar();
    if (pop.classList.contains('show')) commitPopover();
  });
  window.addEventListener('scroll', () => {
    hideBar();
  }, { passive: true });

  // ---------------- 笔记编辑浮层 ----------------
  let popId = null;
  function openPopover(id, anchorEl) {
    const n = state.notes.get(id);
    if (!n) return;
    mount();
    popId = id;
    const colorRow =
      n.type === 'ink'
        ? HN.INK_COLORS.map((c) => `<button class="dot ${c === (n.inkColor || n.strokes[0].color) ? 'on' : ''}" data-ink="${c}" style="background:${c}"></button>`).join('')
        : Object.keys(HN.COLORS).map((k) => `<button class="dot ${k === n.color ? 'on' : ''}" data-color="${k}" title="${esc(HN.colorLabel(k, state.settings))}" style="background:${HN.COLORS[k].hex}"></button>`).join('');
    pop.innerHTML = `
      <div class="quote" style="border-color:${n.type === 'ink' ? n.inkColor || '#e5484d' : HN.COLORS[n.color].hex}">${esc(n.text || HN.t('inkNoText'))}</div>
      <textarea id="ta" placeholder="${esc(HN.t('notePlaceholderKey'))}">${esc(n.note)}</textarea>
      <input id="tg" placeholder="${esc(HN.t('tagsPlaceholder'))}" value="${esc((n.tags || []).join(', '))}" />
      <div class="row">${(n.autoTags || []).length ? `<span style="color:#8c959f;font-size:12px">${esc(HN.t('autoLabel'))}</span>` + n.autoTags.map((t) => `<span class="chip">${esc(t)}</span>`).join('') : ''}</div>
      <div class="row">${colorRow}</div>
      <div class="actions">
        <span><button class="a danger" data-act="del">${esc(HN.t('delete'))}</button> <button class="a" data-act="md">${esc(HN.t('copyMd'))}</button></span>
        <button class="a primary" data-act="ok">${esc(HN.t('done'))}</button>
      </div>`;
    pop.classList.add('show');
    const el = anchorEl || document.querySelector('mark.hn-mark[data-hn-id="' + id + '"]') || inkLayer.querySelector('g[data-hn-id="' + id + '"]');
    const r = el ? el.getBoundingClientRect() : { left: window.innerWidth / 2 - 150, bottom: 120, top: 100 };
    const pw = 300, ph = pop.offsetHeight || 260;
    let x = Math.min(window.innerWidth - pw - 10, Math.max(10, r.left));
    let y = r.bottom + 8;
    if (y + ph > window.innerHeight - 10) y = Math.max(10, r.top - ph - 8);
    pop.style.left = x + 'px';
    pop.style.top = y + 'px';
    setTimeout(() => shadow.getElementById('ta').focus(), 0);
  }
  function hidePopover() {
    pop.classList.remove('show');
    popId = null;
  }
  async function commitPopover() {
    if (!popId) return;
    const n = state.notes.get(popId);
    const ta = shadow.getElementById('ta'), tg = shadow.getElementById('tg');
    hidePopover();
    if (!n || !ta) return;
    const newNote = ta.value.trim();
    const newTags = tg.value.split(/[,，、]/).map((t) => t.trim()).filter(Boolean);
    if (newNote === (n.note || '') && newTags.join('|') === (n.tags || []).join('|')) return;
    n.note = newNote;
    n.tags = newTags;
    HN.autoOrganize(n, state.settings);
    updateRendered(n);
    await save(n);
    toast(HN.t('noteSaved'));
  }
  pop.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) commitPopover();
    if (e.key === 'Escape') commitPopover();
    e.stopPropagation();
  });
  pop.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t || !popId) return;
    const n = state.notes.get(popId);
    if (t.dataset.act === 'ok') commitPopover();
    else if (t.dataset.act === 'del') {
      const id = popId;
      hidePopover();
      await removeNote(id);
      toast(HN.t('deleted'));
    } else if (t.dataset.act === 'md') {
      await copyText(HN.noteToMarkdown(Object.assign({}, n, { note: shadow.getElementById('ta').value })));
    } else if (t.dataset.color) {
      n.color = t.dataset.color;
      updateRendered(n);
      await save(n);
      openPopover(n.id);
    } else if (t.dataset.ink) {
      n.inkColor = t.dataset.ink;
      n.strokes.forEach((s) => (s.color = t.dataset.ink));
      renderInk(n);
      await save(n);
      openPopover(n.id);
    }
  });

  document.addEventListener('click', (e) => {
    if (state.penOn) return;
    const m = e.target.closest && e.target.closest('mark.hn-mark');
    // 链接里的高亮：普通点击照常打开链接，按住 Alt 点击才编辑
    if (m && window.getSelection().isCollapsed && (!m.closest('a') || e.altKey)) {
      e.preventDefault();
      e.stopPropagation();
      openPopover(m.getAttribute('data-hn-id'), m);
      return;
    }
    const g = e.target.closest && e.target.closest('svg.hn-ink-layer g[data-hn-id]');
    if (g) {
      e.preventDefault();
      openPopover(g.getAttribute('data-hn-id'), g);
    }
  }, true);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.penOn) setPen(false);
  });

  // ---------------- 渲染与同步 ----------------
  let observer = null;
  let observing = false;
  function withoutObserver(fn) {
    const was = observing;
    if (observer && was) observer.disconnect();
    observing = false;
    try {
      return fn();
    } finally {
      if (was) startObserver();
    }
  }

  function unrender(id) {
    withoutObserver(() => HN.unwrap(id));
    removeInkGroup(id);
    state.rendered.delete(id);
    state.unresolved.delete(id);
  }

  function updateRendered(n) {
    if (n.type === 'ink') return renderInk(n);
    document.querySelectorAll('mark.hn-mark[data-hn-id="' + n.id + '"]').forEach((m) => {
      m.className = m.className.replace(/hn-c-\w+/, 'hn-c-' + n.color);
      m.classList.toggle('hn-has-note', !!n.note);
    });
  }

  function renderAll() {
    mount();
    let index = null;
    const pending = [...state.notes.values()].filter((n) => !state.rendered.has(n.id)).sort((a, b) => (b.pos || 0) - (a.pos || 0));
    pending.forEach((n) => {
      if (n.type === 'ink') {
        renderInk(n);
        state.rendered.set(n.id, n.updatedAt);
        state.unresolved.delete(n.id);
        return;
      }
      if (!index) index = HN.buildIndex();
      if (applyHighlight(n, index)) {
        state.rendered.set(n.id, n.updatedAt);
        state.unresolved.delete(n.id);
        index = null; // DOM 变了，下一条重新建索引
      } else state.unresolved.add(n.id);
    });
    if (state.unresolved.size) startObserver();
    if (IS_TOP) chrome.runtime.sendMessage({ type: 'pageStatus', total: state.notes.size, unresolved: state.unresolved.size }).catch(() => {});
  }

  let moTimer;
  function startObserver() {
    if (!document.body) return;
    if (!observer) {
      observer = new MutationObserver(() => {
        clearTimeout(moTimer);
        moTimer = setTimeout(() => {
          sizeInkLayer();
          if (state.unresolved.size && state.retries++ < 20) renderAll();
          else if (!state.unresolved.size) stopObserver();
        }, 700);
      });
    }
    if (!observing) {
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
      observing = true;
    }
  }
  function stopObserver() {
    if (observer) observer.disconnect();
    observing = false;
  }

  let rzTimer;
  window.addEventListener('resize', () => {
    clearTimeout(rzTimer);
    rzTimer = setTimeout(() => {
      sizeInkLayer();
      placeAllInk();
    }, 300);
  });

  const mine = (n) => n.type !== 'shot' && (IS_TOP ? !n.frameUrl : !!n.frameUrl); // 截图笔记只在侧边栏显示，不在网页上标出
  async function syncFromStorage() {
    const list = (await HN.store.forUrl(state.url)).filter(mine);
    const ids = new Set(list.map((n) => n.id));
    [...state.notes.keys()].forEach((id) => {
      if (!ids.has(id)) {
        unrender(id);
        state.notes.delete(id);
      }
    });
    list.forEach((n) => {
      const had = state.notes.get(n.id);
      state.notes.set(n.id, n);
      if (had && state.rendered.has(n.id) && state.rendered.get(n.id) !== n.updatedAt) {
        updateRendered(n);
        state.rendered.set(n.id, n.updatedAt);
      }
    });
    renderAll();
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.settings)
      HN.store.settings().then((s) => {
        state.settings = s;
        if (!s.speakEnabled) stopSpeaking();
      });
    if (changes.notes) {
      if (state.selfWrites > 0) {
        state.selfWrites--;
        return;
      }
      syncFromStorage();
    }
  });

  function flash(id) {
    const marks = document.querySelectorAll('mark.hn-mark[data-hn-id="' + id + '"]');
    const g = inkLayer.querySelector('g[data-hn-id="' + id + '"]');
    if (!marks.length && !g) return false;
    if (marks.length) {
      marks[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      const n = state.notes.get(id);
      const a = n && inkAnchor(n, true);
      const r = a && a.range;
      const el = r && (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement);
      if (el) {
        // 滚动的是文字本身所在的区域（网页里的小滚动区也会跟着滚），笔迹随后跟过去
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (n && n.strokes && n.strokes.length) {
        const bb = bboxOf(n.strokes);
        window.scrollTo({ top: Math.max(0, (bb.y1 + bb.y2) / 2 - window.innerHeight / 2), behavior: 'smooth' });
      }
      placeAllInk();
      [100, 300, 600, 1000].forEach((ms) => setTimeout(placeAllInk, ms));
    }
    const targets = marks.length ? [...marks] : [g];
    targets.forEach((t) => {
      t.classList.remove('hn-flash');
      void t.getBoundingClientRect();
      t.classList.add('hn-flash');
      setTimeout(() => t.classList.remove('hn-flash'), 2600);
    });
    return true;
  }

  // ---------------- 页面关键词 & 相关笔记 ----------------
  function pageText() {
    const parts = [document.title];
    const meta = document.querySelector('meta[name="description"], meta[property="og:description"]');
    if (meta) parts.push(meta.content);
    document.querySelectorAll('h1, h2, h3').forEach((h, i) => i < 30 && parts.push(h.textContent));
    const main = document.querySelector('article, main, [role=main]') || document.body;
    if (main) parts.push((main.innerText || main.textContent || '').slice(0, 6000));
    return parts.join('\n');
  }
  function pageKeywords() {
    return HN.extractKeywords(pageText(), { max: 30, boost: document.title });
  }

  async function maybeShowRelated() {
    if (!state.settings.showRelatedChip) return;
    const key = 'hn-related-shown:' + state.url;
    try {
      if (sessionStorage.getItem(key)) return;
    } catch (e) {}
    const all = (await HN.store.list()).filter((n) => n.type !== 'shot');
    if (!all.length) return;
    const rel = HN.findRelated(pageKeywords(), all, state.url, 5);
    if (!rel.length) return;
    try {
      sessionStorage.setItem(key, '1');
    } catch (e) {}
    mount();
    const top = rel[0].note;
    chip.innerHTML = `<span class="x" data-x>×</span><b>${esc(rel.length === 1 ? HN.t('relatedCountOne') : HN.t('relatedCount', rel.length))}</b>
      <div class="p">${esc(HN.t('qOpen') + (top.text || top.note || '').slice(0, 60) + HN.t('qClose'))}<br/>${esc(HN.t('relatedFrom', top.site, rel[0].hits.slice(0, 3).join(HN.t('listSep'))))}</div>`;
    chip.classList.add('show');
    const t = setTimeout(() => chip.classList.remove('show'), 12000);
    chip.onclick = async (e) => {
      clearTimeout(t);
      chip.classList.remove('show');
      if (e.target.hasAttribute('data-x')) return;
      const res = await chrome.runtime.sendMessage({ type: 'openSidePanel' }).catch(() => null);
      if (!res || !res.ok) toast(HN.t('clickIcon'));
    };
  }

  // ---------------- 消息 ----------------
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || !msg.type) return;
    // 消息会发到页面里的每个框架：只有真正负责的那个框架回答，其余保持沉默
    switch (msg.type) {
      case 'getPageInfo':
        if (!IS_TOP) return;
        sendResponse({ url: state.url, title: document.title, keywords: pageKeywords(), unresolved: [...state.unresolved] });
        return;
      case 'screenshotMetrics':
        if (!IS_TOP) return;
        sendResponse({
          x: window.scrollX,
          y: window.scrollY,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          documentWidth: Math.max(document.documentElement.scrollWidth, document.body?.scrollWidth || 0),
          documentHeight: Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0),
        });
        return;
      case 'screenshotStart':
        if (!IS_TOP) return;
        state.screenshotScrollBehavior = document.documentElement.style.scrollBehavior;
        document.documentElement.style.scrollBehavior = 'auto';
        sendResponse({ ok: true });
        return;
      case 'screenshotScroll':
        if (!IS_TOP) return;
        window.scrollTo(msg.x, msg.y);
        requestAnimationFrame(() => setTimeout(() => sendResponse({ ok: true }), 550));
        return true;
      case 'screenshotRestore':
        if (!IS_TOP) return;
        window.scrollTo(msg.x, msg.y);
        document.documentElement.style.scrollBehavior = state.screenshotScrollBehavior || '';
        state.screenshotScrollBehavior = '';
        sendResponse({ ok: true });
        return;
      case 'scrollToPos':
        // 截图笔记：滚到截图时的位置
        if (!IS_TOP) return;
        window.scrollTo({ top: Math.max(0, (Number(msg.y) || 0) - 60), behavior: 'smooth' });
        sendResponse({ ok: true });
        return;
      case 'scrollTo': {
        const found = flash(msg.id);
        if (found || (IS_TOP && !hasFrames())) sendResponse({ ok: found });
        return;
      }
      case 'togglePen':
        if (!IS_TOP) return;
        setPen(!state.penOn);
        sendResponse({ ok: true, on: state.penOn });
        return;
      case 'highlightSelection': {
        if (!msg.direct) {
          const sel = window.getSelection && window.getSelection();
          if (!sel || sel.isCollapsed || !sel.toString().trim()) return;
        }
        createHighlight(msg.color || 'yellow', !!msg.withNote).then((n) => sendResponse({ ok: !!n }));
        return true;
      }
      case 'speakText': {
        // 右键菜单「朗读」：发给选中文字所在的框架；没指定框架时只由顶层回答
        if (!msg.direct && !IS_TOP) return;
        if (!state.settings.speakEnabled) return;
        const sel = window.getSelection && window.getSelection();
        const text = sel && !sel.isCollapsed && sel.toString().trim() ? sel.toString() : msg.text;
        speakTexts([text]);
        sendResponse({ ok: true });
        return;
      }
      case 'editNote':
        if (!state.notes.has(msg.id)) return;
        openPopover(msg.id);
        sendResponse({ ok: true });
        return;
    }
  });
  function hasFrames() {
    return !!document.querySelector('iframe, frame');
  }

  // ---------------- 启动 ----------------
  let readyResolve;
  const ready = new Promise((r) => (readyResolve = r));
  async function init() {
    state.settings = await HN.store.settings();
    if (!IS_TOP) {
      // 子框架里的笔记记在外层网页的网址下，这样侧边栏"本页"里能看到
      const info = await chrome.runtime.sendMessage({ type: 'tabInfo' }).catch(() => null);
      if (info && info.url) {
        state.url = HN.normalizeUrl(info.url);
        state.pageTitle = info.title || '';
        state.site = HN.siteOf(info.url);
      }
    }
    const list = (await HN.store.forUrl(state.url)).filter(mine);
    list.forEach((n) => state.notes.set(n.id, n));
    readyResolve();
    if (list.length) renderAll();
    else if (IS_TOP) chrome.runtime.sendMessage({ type: 'pageStatus', total: 0, unresolved: 0 }).catch(() => {});
    const { pendingScroll } = await chrome.storage.local.get('pendingScroll');
    if (IS_TOP && pendingScroll && pendingScroll.url === state.url && Date.now() - pendingScroll.at < 60000 && typeof pendingScroll.y === 'number') {
      await chrome.storage.local.remove('pendingScroll');
      setTimeout(() => window.scrollTo({ top: Math.max(0, pendingScroll.y - 60), behavior: 'smooth' }), 600);
    } else if (pendingScroll && pendingScroll.url === state.url && Date.now() - pendingScroll.at < 60000 && state.notes.has(pendingScroll.id)) {
      await chrome.storage.local.remove('pendingScroll');
      let tries = 0;
      const tryFlash = () => {
        if (!flash(pendingScroll.id) && tries++ < 10) setTimeout(tryFlash, 600);
      };
      setTimeout(tryFlash, 300);
    }
    if (IS_TOP) setTimeout(maybeShowRelated, 1500);
  }

  // 单页应用：网址变化时重新加载本页笔记（子框架跟着外层网页走，不单独处理）
  let lastHref = location.href;
  if (IS_TOP) setInterval(() => {
    if (location.href === lastHref) return;
    lastHref = location.href;
    const nu = HN.normalizeUrl(location.href);
    if (nu === state.url) return;
    [...state.notes.keys()].forEach(unrender);
    state.notes.clear();
    state.url = nu;
    state.retries = 0;
    init();
  }, 1000);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // 测试用
  globalThis.__hnContent = { state, createHighlight, setPen, captureText, renderAll, flash, pageKeywords, placeAllInk, inkLayer };
})();

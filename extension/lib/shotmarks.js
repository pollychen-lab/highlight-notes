// 截图标注的几何计算：标记的外框和点选命中，编辑器和测试共用
(function (root) {
  'use strict';

  function distToSegment(p, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = dx * dx + dy * dy;
    let t = len ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / len : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  }

  function box(a, b) {
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
  }

  function bounds(m) {
    if (m.type === 'brush') {
      const xs = m.points.map((p) => p.x);
      const ys = m.points.map((p) => p.y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }
    if (m.type === 'text') {
      const lines = String(m.text).split('\n');
      const longest = Math.max(...lines.map((l) => l.length));
      return { x: m.x, y: m.y, w: m.w || longest * m.size * 0.6, h: lines.length * m.size * 1.25 };
    }
    return box(m.from, m.to);
  }

  function hit(m, p, tol) {
    const t = tol + (m.width || 0) / 2;
    if (m.type === 'brush') {
      if (m.points.length === 1) return Math.hypot(p.x - m.points[0].x, p.y - m.points[0].y) <= t;
      for (let i = 1; i < m.points.length; i++) if (distToSegment(p, m.points[i - 1], m.points[i]) <= t) return true;
      return false;
    }
    if (m.type === 'arrow') return distToSegment(p, m.from, m.to) <= t;
    if (m.type === 'ellipse') {
      const b = box(m.from, m.to);
      const rx = b.w / 2;
      const ry = b.h / 2;
      if (rx < 1 || ry < 1) return distToSegment(p, m.from, m.to) <= t;
      const cx = b.x + rx;
      const cy = b.y + ry;
      // 只在椭圆线附近算命中，里面是空的
      const outer = ((p.x - cx) / (rx + t)) ** 2 + ((p.y - cy) / (ry + t)) ** 2 <= 1;
      const inner = rx > t && ry > t && ((p.x - cx) / (rx - t)) ** 2 + ((p.y - cy) / (ry - t)) ** 2 < 1;
      return outer && !inner;
    }
    const b = bounds(m);
    const inside = p.x >= b.x - t && p.x <= b.x + b.w + t && p.y >= b.y - t && p.y <= b.y + b.h + t;
    if (!inside) return false;
    if (m.type === 'rectangle') {
      // 空心矩形：只在边框附近算命中
      const inInner = p.x > b.x + t && p.x < b.x + b.w - t && p.y > b.y + t && p.y < b.y + b.h - t;
      return !inInner;
    }
    return true; // 文字、马赛克：整块都算
  }

  // 从最上面（最后画的）往下找
  function hitTest(marks, p, tol) {
    for (let i = marks.length - 1; i >= 0; i--) if (hit(marks[i], p, tol)) return i;
    return -1;
  }


  // ---- 移动和改形状：画好的标记可以拖动，箭头拖两端、方框拖四角 ----
  function move(m, dx, dy) {
    if (m.type === 'brush') m.points = m.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
    else if (m.type === 'text') {
      m.x += dx;
      m.y += dy;
    } else {
      m.from = { x: m.from.x + dx, y: m.from.y + dy };
      m.to = { x: m.to.x + dx, y: m.to.y + dy };
    }
    return m;
  }

  const BOXY = { rectangle: 1, ellipse: 1, mosaic: 1 };
  const OPPOSITE = { nw: 'se', se: 'nw', ne: 'sw', sw: 'ne' };

  function corners(m) {
    const b = box(m.from, m.to);
    return { nw: { x: b.x, y: b.y }, ne: { x: b.x + b.w, y: b.y }, sw: { x: b.x, y: b.y + b.h }, se: { x: b.x + b.w, y: b.y + b.h } };
  }

  function handles(m) {
    if (m.type === 'arrow') return [{ id: 'from', x: m.from.x, y: m.from.y }, { id: 'to', x: m.to.x, y: m.to.y }];
    if (BOXY[m.type]) {
      const c = corners(m);
      return Object.keys(c).map((id) => ({ id, x: c[id].x, y: c[id].y }));
    }
    return [];
  }

  function handleAt(m, p, tol) {
    const h = handles(m).find((q) => Math.hypot(q.x - p.x, q.y - p.y) <= tol);
    return h ? h.id : null;
  }

  // 拖角时对角固定不动
  function anchorFor(m, id) {
    if (!BOXY[m.type]) return null;
    return corners(m)[OPPOSITE[id]];
  }

  function setHandle(m, id, p, anchor) {
    const q = { x: p.x, y: p.y };
    if (m.type === 'arrow') m[id] = q;
    else if (BOXY[m.type]) {
      m.from = { x: anchor.x, y: anchor.y };
      m.to = q;
    }
    return m;
  }

  // 从别处传来的标记，只留认识的字段
  const TYPES = { brush: 1, text: 1, mosaic: 1, rectangle: 1, ellipse: 1, arrow: 1 };
  const num = (v) => typeof v === 'number' && isFinite(v);
  const pt = (p) => p && num(p.x) && num(p.y) ? { x: p.x, y: p.y } : null;
  function clean(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const m of list.slice(0, 500)) {
      if (!m || !TYPES[m.type]) continue;
      const color = typeof m.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(m.color) ? m.color : '#f2464b';
      const width = num(m.width) ? Math.max(0, Math.min(400, m.width)) : 4;
      if (m.type === 'brush') {
        const points = Array.isArray(m.points) ? m.points.slice(0, 20000).map(pt).filter(Boolean) : [];
        if (points.length) out.push({ type: 'brush', points, color, width });
      } else if (m.type === 'text') {
        if (typeof m.text !== 'string' || !num(m.x) || !num(m.y) || !num(m.size)) continue;
        const t = { type: 'text', x: m.x, y: m.y, text: m.text.slice(0, 5000), size: Math.max(4, Math.min(800, m.size)), color, width: 0 };
        if (num(m.w)) t.w = m.w;
        out.push(t);
      } else {
        const from = pt(m.from);
        const to = pt(m.to);
        if (!from || !to) continue;
        const o = { type: m.type, from, to, color, width };
        if (m.type === 'mosaic') o.block = num(m.block) ? Math.max(2, Math.min(400, m.block)) : 8;
        out.push(o);
      }
    }
    return out;
  }

  root.HNMarks = { bounds, hit, hitTest, distToSegment, move, handles, handleAt, anchorFor, setHandle, clean };
})(typeof globalThis !== 'undefined' ? globalThis : this);

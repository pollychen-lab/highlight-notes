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

  root.HNMarks = { bounds, hit, hitTest, distToSegment };
})(typeof globalThis !== 'undefined' ? globalThis : this);

// 截图标注的绘制：网页上的截图框和侧边栏编辑器共用，画出来一模一样
// view = { ox, oy, s }：标记坐标先减去 (ox, oy)，再乘 s，就是画布上的像素位置
(function (root) {
  'use strict';
  const M = root.HNMarks;
  const ID = { ox: 0, oy: 0, s: 1 };

  function applyStyle(ctx, m) {
    ctx.strokeStyle = m.color;
    ctx.fillStyle = m.color;
    ctx.lineWidth = m.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  // 箭头：尾巴细、头部粗，看起来像手画的
  function arrow(ctx, from, to, w) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const headLen = Math.min(len * 0.6, Math.max(10, w * 4.2));
    const headW = Math.max(8, w * 3.4) / 2;
    const neckW = Math.max(1.6, w) / 2;
    const tailW = Math.max(0.6, w * 0.3) / 2;
    const bx = to.x - ux * headLen;
    const by = to.y - uy * headLen;
    ctx.beginPath();
    ctx.moveTo(from.x + nx * tailW, from.y + ny * tailW);
    ctx.lineTo(bx + nx * neckW, by + ny * neckW);
    ctx.lineTo(bx + nx * headW, by + ny * headW);
    ctx.lineTo(to.x, to.y);
    ctx.lineTo(bx - nx * headW, by - ny * headW);
    ctx.lineTo(bx - nx * neckW, by - ny * neckW);
    ctx.lineTo(from.x - nx * tailW, from.y - ny * tailW);
    ctx.closePath();
    ctx.fill();
  }

  function drawMark(ctx, m, view) {
    const v = view || ID;
    if (m.type === 'mosaic') return mosaic(ctx, m, v);
    ctx.save();
    ctx.setTransform(v.s, 0, 0, v.s, -v.ox * v.s, -v.oy * v.s);
    applyStyle(ctx, m);
    if (m.type === 'brush') {
      ctx.beginPath();
      ctx.moveTo(m.points[0].x, m.points[0].y);
      if (m.points.length === 1) ctx.lineTo(m.points[0].x + 0.1, m.points[0].y);
      for (let i = 1; i < m.points.length; i++) ctx.lineTo(m.points[i].x, m.points[i].y);
      ctx.stroke();
    } else if (m.type === 'text') {
      ctx.font = font(m.size);
      ctx.textBaseline = 'top';
      String(m.text)
        .split('\n')
        .forEach((line, i) => ctx.fillText(line, m.x, m.y + i * m.size * 1.25));
    } else if (m.type === 'arrow') {
      arrow(ctx, m.from, m.to, m.width);
    } else {
      const w = m.to.x - m.from.x;
      const h = m.to.y - m.from.y;
      ctx.beginPath();
      if (m.type === 'rectangle') ctx.rect(m.from.x, m.from.y, w, h);
      else ctx.ellipse(m.from.x + w / 2, m.from.y + h / 2, Math.abs(w / 2), Math.abs(h / 2), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 马赛克按画布上已经画好的内容现算，删掉或移开它，下面的画面就回来了
  function mosaic(ctx, m, v) {
    const b = M.bounds(m);
    const c = ctx.canvas;
    const left = Math.max(0, Math.round((b.x - v.ox) * v.s));
    const top = Math.max(0, Math.round((b.y - v.oy) * v.s));
    const right = Math.min(c.width, Math.round((b.x + b.w - v.ox) * v.s));
    const bottom = Math.min(c.height, Math.round((b.y + b.h - v.oy) * v.s));
    const w = right - left;
    const h = bottom - top;
    if (w < 1 || h < 1) return;
    const block = Math.max(3, Math.round((m.block || 8) * v.s));
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.ceil(w / block));
    small.height = Math.max(1, Math.ceil(h / block));
    small.getContext('2d').drawImage(c, left, top, w, h, 0, 0, small.width, small.height);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, 0, 0, small.width, small.height, left, top, w, h);
    ctx.restore();
  }

  function font(size) {
    return `600 ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`;
  }

  let measurer = null;
  function measure(text, size) {
    if (!measurer) measurer = document.createElement('canvas').getContext('2d');
    measurer.font = font(size);
    return Math.max(...String(text).split('\n').map((l) => measurer.measureText(l).width), size * 0.5);
  }

  // 选中的标记：虚线框，箭头两端和方框四角有小圆点可以拖
  function decorate(ctx, m, view, dpr) {
    const v = view || ID;
    const k = dpr || 1;
    const b = M.bounds(m);
    const pad = 5 / v.s * k + (m.width || 0) / 2;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.lineWidth = 1.2 * k;
    ctx.strokeStyle = '#2f6fed';
    const hs = M.handles(m);
    if (m.type !== 'arrow') {
      ctx.setLineDash([4 * k, 3 * k]);
      ctx.strokeRect((b.x - pad - v.ox) * v.s, (b.y - pad - v.oy) * v.s, (b.w + pad * 2) * v.s, (b.h + pad * 2) * v.s);
      ctx.setLineDash([]);
    }
    hs.forEach((h) => {
      ctx.beginPath();
      ctx.arc((h.x - v.ox) * v.s, (h.y - v.oy) * v.s, 4.5 * k, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.lineWidth = 1.6 * k;
      ctx.stroke();
    });
    ctx.restore();
  }

  root.HNDraw = { drawMark, measure, decorate, font };
})(typeof globalThis !== 'undefined' ? globalThis : this);

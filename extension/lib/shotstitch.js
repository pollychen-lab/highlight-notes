// 滚动截图的拼接计算：比较前后两张截图的像素，
// 找出不动的顶栏/底栏，以及内容实际往上移了多少行。
// a、b 是同样大小的 RGBA 像素（getImageData().data），w、h 是宽高。
(function (root) {
  'use strict';

  function cols(x0, x1) {
    const n = Math.max(1, Math.min(64, x1 - x0));
    const out = [];
    for (let i = 0; i < n; i++) out.push(Math.min(x1 - 1, Math.floor(x0 + ((i + 0.5) * (x1 - x0)) / n)));
    return out;
  }

  // a 的第 ya 行和 b 的第 yb 行差多少（0 = 一样）
  function rowDiff(a, b, w, ya, yb, xs) {
    let sum = 0;
    for (const x of xs) {
      const i = (ya * w + x) * 4;
      const j = (yb * w + x) * 4;
      sum += Math.abs(a[i] - b[j]) + Math.abs(a[i + 1] - b[j + 1]) + Math.abs(a[i + 2] - b[j + 2]);
    }
    return sum / (xs.length * 3);
  }

  // 两张图同一位置一模一样的行：从上往下数是顶栏，从下往上数是底栏
  function fixedBands(a, b, w, h, x0, x1, maxFrac) {
    const xs = cols(x0, x1);
    const limit = Math.floor(h * (maxFrac == null ? 0.4 : maxFrac));
    let top = 0;
    while (top < limit && rowDiff(a, b, w, top, top, xs) < 1) top++;
    let bottom = 0;
    while (bottom < limit && rowDiff(a, b, w, h - 1 - bottom, h - 1 - bottom, xs) < 1) bottom++;
    // 整张都一样：页面没动
    if (top >= limit && bottom >= limit) return { top: 0, bottom: 0, same: true };
    return { top: top >= limit ? 0 : top, bottom: bottom >= limit ? 0 : bottom, same: false };
  }

  // 内容往上移了几行：在估计值附近找 a 下半部分和 b 上半部分最吻合的位置
  function bestOffset(a, b, w, h, x0, x1, top, bottom, est, radius) {
    const xs = cols(x0, x1);
    const span = h - top - bottom;
    const lo = Math.max(1, Math.round(est - radius));
    const hi = Math.min(span - 4, Math.round(est + radius));
    let best = Math.round(est);
    let bestScore = Infinity;
    for (let o = lo; o <= hi; o++) {
      const overlap = span - o;
      const step = Math.max(1, Math.floor(overlap / 48));
      let score = 0;
      let n = 0;
      for (let y = 0; y < overlap; y += step) {
        score += rowDiff(a, b, w, top + o + y, top + y, xs);
        n++;
      }
      score /= n || 1;
      if (score < bestScore - 0.01 || (Math.abs(score - bestScore) <= 0.01 && Math.abs(o - est) < Math.abs(best - est))) {
        bestScore = score;
        best = o;
      }
    }
    return { offset: best, score: bestScore };
  }

  root.HNStitch = { fixedBands, bestOffset, rowDiff };
})(typeof globalThis !== 'undefined' ? globalThis : this);

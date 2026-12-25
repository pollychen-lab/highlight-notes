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

  // 每一行算一个指纹（取样若干列，颜色略去最低两位，容忍极小的差别）
  function rowPrints(a, w, h, x0, x1) {
    const xs = [];
    const n = Math.max(1, Math.min(160, x1 - x0));
    for (let i = 0; i < n; i++) xs.push(Math.min(x1 - 1, Math.floor(x0 + ((i + 0.5) * (x1 - x0)) / n)));
    const prints = new Int32Array(h);
    const blank = new Uint8Array(h);
    for (let y = 0; y < h; y++) {
      let hs = 0x811c9dc5 | 0;
      let first = -1;
      let flat = 1;
      for (const x of xs) {
        const i = (y * w + x) * 4;
        const v = (a[i] >> 2) | ((a[i + 1] >> 2) << 6) | ((a[i + 2] >> 2) << 12);
        if (first < 0) first = v;
        else if (v !== first) flat = 0;
        hs = Math.imul(hs ^ v, 16777619);
      }
      prints[y] = hs;
      blank[y] = flat;
    }
    return { prints, blank };
  }

  // 用画面本身找出内容往上移了几行（0 = 没动）。
  // 只拿“有内容、在这一张里不重复”的行来比，空白行和长得一样的卡片边框不算数；
  // 好几个位置都吻合时选最接近滚动距离 est 的那个。
  function align(a, b, w, h, x0, x1, top, bottom, est) {
    const A = rowPrints(a, w, h, x0, x1);
    const B = rowPrints(b, w, h, x0, x1);
    const span = h - top - bottom;
    const count = new Map();
    for (let y = top; y < top + span; y++) count.set(B.prints[y], (count.get(B.prints[y]) || 0) + 1);
    const info = [];
    for (let y = top; y < top + span; y++) if (count.get(B.prints[y]) <= 2) info.push(y); // 空白行很多，自然不算
    let best = -1;
    let bestFrac = -1;
    const fracs = new Float32Array(Math.max(0, span));
    for (let o = 0; o < span; o++) {
      const limit = top + span - o; // b 里能和 a 对上的行：top .. limit-1
      let n = 0;
      let m = 0;
      for (const y of info) {
        if (y >= limit) break;
        n++;
        if (A.prints[y + o] === B.prints[y]) m++;
      }
      fracs[o] = n >= 6 ? m / n : -1;
      if (fracs[o] > bestFrac) bestFrac = fracs[o];
    }
    if (bestFrac >= 0) {
      const e = est == null || !isFinite(est) ? 0 : est;
      for (let o = 0; o < span; o++) {
        if (fracs[o] < bestFrac - 0.03) continue;
        if (best < 0 || Math.abs(o - e) < Math.abs(best - e)) best = o;
      }
    }
    const good = best >= 0 && bestFrac >= 0.7;
    let lead = 0;
    let trail = 0;
    if (good && best > 0) {
      // 对齐后开头、结尾对不上的连续几行：盖在内容上的顶栏/底栏（比如半透明的输入框）
      const overlap = span - best;
      while (lead < overlap && A.prints[top + best + lead] !== B.prints[top + lead]) lead++;
      while (trail < overlap - lead && A.prints[top + span - 1 - trail] !== B.prints[top + span - 1 - best - trail]) trail++;
    }
    return { offset: best, frac: bestFrac, good, lead, trail, informative: info.length };
  }

  root.HNStitch = { fixedBands, bestOffset, rowDiff, align, rowPrints };
})(typeof globalThis !== 'undefined' ? globalThis : this);

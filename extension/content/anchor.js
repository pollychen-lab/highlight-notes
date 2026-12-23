/* 文本定位：把选区记成「原文 + 前后文」，再次打开页面时重新找到它并高亮。 */
(function (g) {
  'use strict';
  const HN = g.HN || (g.HN = {});
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'TEMPLATE', 'SVG', 'CANVAS', 'IFRAME']);
  const CTX = 40;

  function acceptNode(node) {
    let el = node.parentElement;
    while (el) {
      if (SKIP.has(el.tagName.toUpperCase())) return NodeFilter.FILTER_REJECT;
      if (el.hasAttribute && el.hasAttribute('data-hn-ui')) return NodeFilter.FILTER_REJECT;
      el = el.parentElement;
    }
    return NodeFilter.FILTER_ACCEPT;
  }

  /** 收集页面文字，返回 {text, nodes:[{node,start,end}], norm, map} */
  HN.buildIndex = function (root) {
    root = root || document.body;
    const nodes = [];
    let text = '';
    if (!root) return { text, nodes, norm: '', map: [] };
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode });
    let n;
    while ((n = walker.nextNode())) {
      const v = n.nodeValue;
      if (!v) continue;
      nodes.push({ node: n, start: text.length, end: text.length + v.length });
      text += v;
    }
    // 空白归一化后的文本 + 映射回原始下标
    let norm = '';
    const map = [];
    let prevSpace = true;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (/\s/.test(c)) {
        if (prevSpace) continue;
        norm += ' ';
        map.push(i);
        prevSpace = true;
      } else {
        norm += c;
        map.push(i);
        prevSpace = false;
      }
    }
    return { text, nodes, norm, map };
  };

  function normStr(s) {
    return (s || '').replace(/\s+/g, ' ').trim();
  }

  function offsetOf(index, container, offset) {
    // 把 (container, offset) 转成全文下标
    if (container.nodeType === Node.TEXT_NODE) {
      const item = index.nodes.find((x) => x.node === container);
      if (item) return item.start + Math.min(offset, container.nodeValue.length);
      // 不在索引里的文本（例如被过滤的），退回到最近的后续节点
    }
    // 元素：定位到 offset 处子节点之前的第一个文本节点
    const ref = container.nodeType === Node.TEXT_NODE ? container : container.childNodes[offset] || null;
    if (ref) {
      for (const item of index.nodes) {
        if (ref === item.node || ref.compareDocumentPosition(item.node) & Node.DOCUMENT_POSITION_FOLLOWING || (ref.contains && ref.contains(item.node))) {
          return item.start;
        }
      }
      return index.text.length;
    }
    // offset 在末尾：取 container 内最后一个文本节点的结尾
    let last = null;
    for (const item of index.nodes) if (container.contains(item.node)) last = item;
    if (last) return last.end;
    for (const item of index.nodes) if (container.compareDocumentPosition(item.node) & Node.DOCUMENT_POSITION_FOLLOWING) return item.start;
    return index.text.length;
  }

  /** 从 Range 生成可保存的定位信息 */
  HN.describeRange = function (range, index) {
    index = index || HN.buildIndex();
    const s = offsetOf(index, range.startContainer, range.startOffset);
    const e = offsetOf(index, range.endContainer, range.endOffset);
    if (e <= s) return null;
    const raw = index.text.slice(s, e);
    return {
      text: normStr(raw),
      prefix: normStr(index.text.slice(Math.max(0, s - CTX * 2), s)).slice(-CTX),
      suffix: normStr(index.text.slice(e, e + CTX * 2)).slice(0, CTX),
      pos: s,
      start: s,
      end: e,
    };
  };

  function commonSuffixLen(a, b) {
    let i = 0;
    while (i < a.length && i < b.length && a[a.length - 1 - i] === b[b.length - 1 - i]) i++;
    return i;
  }
  function commonPrefixLen(a, b) {
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    return i;
  }

  /** 根据保存的定位信息找到原始下标区间 {start,end} */
  HN.locate = function (anchor, index) {
    index = index || HN.buildIndex();
    const needle = normStr(anchor.text);
    if (!needle) return null;
    const hay = index.norm;
    let best = null;
    let from = 0;
    let guard = 0;
    while (guard++ < 500) {
      const i = hay.indexOf(needle, from);
      if (i < 0) break;
      const pre = hay.slice(Math.max(0, i - CTX), i).trim();
      const suf = hay.slice(i + needle.length, i + needle.length + CTX).trim();
      let score = commonSuffixLen(pre, anchor.prefix || '') + commonPrefixLen(suf, anchor.suffix || '');
      const origStart = index.map[i];
      if (typeof anchor.pos === 'number') score -= Math.min(20, Math.abs(origStart - anchor.pos) / 2000);
      if (!best || score > best.score) best = { i, score };
      from = i + 1;
    }
    if (!best) return null;
    const start = index.map[best.i];
    const lastNorm = best.i + needle.length - 1;
    const end = index.map[lastNorm] + 1;
    return { start, end };
  };

  /** 根据全文下标区间生成 Range（不改动 DOM） */
  HN.rangeFromOffsets = function (index, start, end) {
    const r = document.createRange();
    let set = false;
    for (const item of index.nodes) {
      if (!set && item.end > start) {
        r.setStart(item.node, Math.max(0, start - item.start));
        set = true;
      }
      if (set && item.end >= end) {
        r.setEnd(item.node, Math.max(0, end - item.start));
        return r;
      }
    }
    return set ? r : null;
  };

  /** 用 <mark> 包住区间内的文字 */
  HN.wrapOffsets = function (index, start, end, note) {
    const parts = [];
    index.nodes.forEach((item) => {
      if (item.end <= start || item.start >= end) return;
      const a = Math.max(0, start - item.start);
      const b = Math.min(item.node.nodeValue.length, end - item.start);
      if (b > a && item.node.nodeValue.slice(a, b).trim()) parts.push({ node: item.node, a, b });
    });
    const marks = [];
    parts.forEach(({ node, a, b }) => {
      let target = node;
      if (a > 0) target = target.splitText(a);
      if (b - a < target.nodeValue.length) target.splitText(b - a);
      const mark = document.createElement('mark');
      mark.className = 'hn-mark hn-c-' + (note.color || 'yellow') + (note.note ? ' hn-has-note' : '');
      mark.setAttribute('data-hn-id', note.id);
      target.parentNode.insertBefore(mark, target);
      mark.appendChild(target);
      marks.push(mark);
    });
    if (marks.length) marks[marks.length - 1].classList.add('hn-last');
    return marks;
  };

  HN.unwrap = function (id) {
    document.querySelectorAll('mark.hn-mark[data-hn-id="' + id + '"]').forEach((m) => {
      const p = m.parentNode;
      while (m.firstChild) p.insertBefore(m.firstChild, m);
      p.removeChild(m);
      p.normalize();
    });
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);

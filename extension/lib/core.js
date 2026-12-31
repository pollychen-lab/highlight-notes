/* 划线笔记 · 共享工具（内容脚本、后台、侧边栏共用）
 * 以普通脚本形式加载，挂在 globalThis.HN 上。
 */
(function (g) {
  'use strict';
  const HN = g.HN || (g.HN = {});

  // ---------- 颜色 ----------
  HN.COLORS = {
    yellow: { hex: '#ffe066' },
    green: { hex: '#a6e3a1' },
    blue: { hex: '#9cc9ff' },
    pink: { hex: '#ffb3c7' },
  };
  const t = (...a) => (HN.t ? HN.t(...a) : a[0]);
  HN.INK_COLORS = ['#e5484d', '#2f6fed', '#1a7f37', '#111111'];

  HN.DEFAULT_SETTINGS = {
    language: 'auto', // 'auto' | 'en' | 'zh_CN'
    colorLabels: {}, // only the user's own wording; empty = default label in the current language
    showSelectionToolbar: true,
    showRelatedChip: true,
    tagRules: '', // 每行：关键词1, 关键词2 => 标签
    aiEnabled: false,
    aiAutoTag: false,
    aiProvider: 'anthropic',
    aiModel: 'claude-opus-5-6',
    exportStyle: 'plain', // 导出 PDF / PPT 的样式：plain | paper | dark
    speakEnabled: true, // 显示朗读按钮（只在用户点 🔊 时才读）
    speakOnline: false, // 也允许在线声音（Chrome 里是 Google 的）；默认只用本机声音
    speakRate: 1,
    speakVoiceEn: '', // voiceURI；空 = 自动选本机的第一个英文声音
    speakVoiceZh: '',
  };

  /** Is this label one of the built-in defaults (in any language)? */
  function isDefaultLabel(k, v) {
    return !v || Object.values(HN.MESSAGES || {}).some((d) => d['color_' + k] === v);
  }
  HN.isDefaultLabel = isDefaultLabel;

  /** The meaning shown for a highlight colour: the user's own wording, or the default in the current language. */
  HN.colorLabel = function (k, settings) {
    const v = settings && settings.colorLabels && settings.colorLabels[k];
    return isDefaultLabel(k, v) ? t('color_' + k) : v;
  };

  // ---------- 小工具 ----------
  HN.uid = function () {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  };

  HN.normalizeUrl = function (u) {
    try {
      const url = new URL(u);
      url.hash = '';
      // 去掉常见跟踪参数
      [...url.searchParams.keys()].forEach((k) => {
        if (/^(utm_|fbclid|gclid|spm|from$|share)/i.test(k)) url.searchParams.delete(k);
      });
      let s = url.toString();
      if (s.endsWith('?')) s = s.slice(0, -1);
      return s;
    } catch (e) {
      return u;
    }
  };

  HN.siteOf = function (u) {
    try {
      return new URL(u).hostname.replace(/^www\./, '');
    } catch (e) {
      return '';
    }
  };

  HN.fmtDate = function (ts) {
    const d = new Date(ts);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  };

  // ---------- 关键词提取（无需任何 API） ----------
  const EN_STOP = new Set(
    ('a about above after again against all also am an and any are as at be because been before being below between both but by can ' +
      'could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if ' +
      'in into is it its itself just me more most my myself no nor not now of off on once only or other our ours ourselves out over own ' +
      'same she should so some such than that the their theirs them themselves then there these they this those through to too under until ' +
      'up very was we were what when where which while who whom why will with would you your yours yourself yourselves one two new use used ' +
      'using get got make made like also many much may might must shall via per etc ie eg vs http https www com html').split(/\s+/)
  );
  const ZH_STOP = new Set(
    ('的 了 是 在 和 也 就 都 而 及 与 或 一个 我们 你 他 她 它 这 那 这个 那个 什么 怎么 因为 所以 但是 如果 可以 没有 不是 自己 还 很 被 把 对 从 到 为 以 等 中 上 下 之 其 于 让 给 会 能 要 说 我 着 吗 呢 吧 啊 ' +
      '这样 这些 那些 进行 通过 已经 一些 非常 可能 需要 以及 并且 而且 然后 还是 就是 只是 时候 他们 她们 你们 如何 为什么 哪 有 个 们 地 得 将 向 更 最 又 再 并 才 却 只 已 每 各 该 此 无 ' +
      '一种 这种 那种 之后 之前 现在 目前 其中 由于 对于 关于 以后 以前 不同 一样 同时 例如 比如 所有 很多 许多 还有 这里 那里 那么 这么 一下 一直 出来 起来 我的 你的 他的 她的 它的 认为 觉得 知道 看到 来说 情况 问题 方面 方式 部分 内容 东西 这是 那是 不会 不能 不要 只有 甚至 因此 虽然 而是 或者 不过 一定 应该 已然').split(/\s+/)
  );
  const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;
  const CJK = /[\u3400-\u9fff\uf900-\ufaff]/;

  /** 分词，返回 [{t, i}]（i 为在原文中的位置） */
  HN.tokenizePos = function (text) {
    const out = [];
    if (!text) return out;
    if (segmenter) {
      for (const s of segmenter.segment(text)) {
        if (!s.isWordLike) continue;
        out.push({ t: s.segment.toLowerCase(), i: s.index });
      }
    } else {
      const re = /[a-z0-9][a-z0-9\-_.']*|[\u3400-\u9fff]{2,}/gi;
      let m;
      while ((m = re.exec(text))) out.push({ t: m[0].toLowerCase(), i: m.index });
    }
    return out;
  };
  HN.tokenize = function (text) {
    return HN.tokenizePos(text).map((x) => x.t);
  };

  function goodToken(t) {
    if (!t) return false;
    if (CJK.test(t)) return t.length >= 2 && !ZH_STOP.has(t);
    if (/^\d+([.,]\d+)?$/.test(t)) return false;
    return t.length >= 3 && !EN_STOP.has(t) && /[a-z]/.test(t);
  }

  /** 返回按分数排序的关键词 [{w, s}] */
  HN.extractKeywords = function (text, opts) {
    opts = opts || {};
    const max = opts.max || 8;
    const boostText = opts.boost || ''; // 如标题，命中加权
    const counts = new Map();
    const ptoks = HN.tokenizePos(text);
    const toks = ptoks.map((x) => x.t);
    toks.forEach((t) => {
      if (!goodToken(t)) return;
      counts.set(t, (counts.get(t) || 0) + 1);
    });
    // 相邻双词短语：英文如 "machine learning"，中文如「间隔」+「重复」=「间隔重复」
    const phrases = new Set();
    // 只把原文里紧挨着的两个词连成短语（中间不能隔着标点）
    const pairOf = (a, b, src, pa, pb) => {
      if (!goodToken(a) || !goodToken(b)) return null;
      const gap = src.slice(pa.i + a.length, pb.i);
      if (gap && gap !== ' ') return null;
      const ca = CJK.test(a), cb = CJK.test(b);
      if (ca && cb) return a.length + b.length <= 6 ? a + b : null;
      if (!ca && !cb) return a + ' ' + b;
      return null;
    };
    for (let i = 0; i + 1 < toks.length; i++) {
      const k = pairOf(toks[i], toks[i + 1], text, ptoks[i], ptoks[i + 1]);
      if (!k) continue;
      phrases.add(k);
      counts.set(k, (counts.get(k) || 0) + 0.8);
    }
    const bp = HN.tokenizePos(boostText);
    const btoks = bp.map((x) => x.t);
    const boost = new Set(btoks.filter(goodToken));
    for (let i = 0; i + 1 < btoks.length; i++) {
      const k = pairOf(btoks[i], btoks[i + 1], boostText, bp[i], bp[i + 1]);
      if (k) boost.add(k);
    }
    const scored = [];
    counts.forEach((c, w) => {
      let s = c * (1 + Math.min(w.length, 8) / 8);
      const isPhrase = phrases.has(w);
      if (boost.has(w)) s *= isPhrase ? 3 : 1.6;
      // 短语只出现一次、又不在标题里时价值不高
      else if (isPhrase && c < 1.5) s *= 0.5;
      scored.push({ w, s, isPhrase });
    });
    scored.sort((x, y) => y.s - x.s);
    // 已选中的短语会吸收它的组成词，避免「间隔重复」「间隔」「重复」同时出现
    const out = [];
    for (const k of scored) {
      if (out.length >= max) break;
      const absorbed = out.some((o) => o.isPhrase && !k.isPhrase && (CJK.test(k.w) ? o.w.includes(k.w) : o.w.split(' ').includes(k.w)));
      if (!absorbed) out.push(k);
    }
    return out.map((k) => ({ w: k.w, s: k.s }));
  };

  /** 解析用户规则：每行 "关键词1, 关键词2 => 标签" */
  HN.parseRules = function (txt) {
    return (txt || '')
      .split(/\n+/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#') && /=>|→/.test(l))
      .map((l) => {
        const [lhs, rhs] = l.split(/=>|→/);
        return {
          words: lhs.split(/[,，、]/).map((w) => w.trim().toLowerCase()).filter(Boolean),
          tag: (rhs || '').trim(),
        };
      })
      .filter((r) => r.words.length && r.tag);
  };

  /** 为一条笔记生成自动标签和关键词 */
  HN.autoOrganize = function (note, settings) {
    const body = [note.text, note.note].filter(Boolean).join('\n');
    const kws = HN.extractKeywords(body + '\n' + (note.pageTitle || ''), { max: 12, boost: note.pageTitle || '' });
    const bodyKws = HN.extractKeywords(body, { max: 6, boost: note.pageTitle || '' });
    const tags = [];
    const lower = (body + ' ' + (note.pageTitle || '')).toLowerCase();
    HN.parseRules(settings && settings.tagRules).forEach((r) => {
      if (r.words.some((w) => lower.includes(w)) && !tags.includes(r.tag)) tags.push(r.tag);
    });
    bodyKws.slice(0, 3).forEach((k) => {
      if (!tags.includes(k.w) && k.w.length <= 20) tags.push(k.w);
    });
    note.autoTags = tags.slice(0, 5);
    note.keywords = kws.map((k) => k.w);
    return note;
  };

  HN.allTags = function (note) {
    const set = [];
    (note.tags || []).concat(note.autoTags || []).forEach((t) => {
      if (t && !set.includes(t)) set.push(t);
    });
    return set;
  };

  /** 页面关键词与笔记的相关度 */
  HN.relatedScore = function (pageKws, note) {
    const pageMap = new Map(pageKws.map((k, i) => [k.w || k, 1 / (1 + i * 0.08)]));
    let score = 0;
    const hits = [];
    const words = new Set((note.keywords || []).concat(HN.allTags(note).map((t) => t.toLowerCase())));
    words.forEach((w) => {
      if (pageMap.has(w)) {
        score += pageMap.get(w) * ((note.tags || []).includes(w) ? 1.5 : 1);
        hits.push(w);
      }
    });
    return { score, hits };
  };

  HN.findRelated = function (pageKws, notes, url, limit) {
    const res = [];
    notes.forEach((n) => {
      if (n.url === url) return;
      const r = HN.relatedScore(pageKws, n);
      if (r.hits.length >= 2 || (r.hits.length === 1 && r.score >= 1.3)) res.push({ note: n, score: r.score, hits: r.hits });
    });
    res.sort((a, b) => b.score - a.score);
    return res.slice(0, limit || 5);
  };

  // ---------- Markdown ----------
  HN.noteToMarkdown = function (n, opts) {
    opts = opts || {};
    const lines = [];
    const body = (n.text || '').trim();
    if (n.type === 'shot') {
      // 导出压缩包时 opts.images 给出图片在包里的路径；复制到剪贴板时只写一行说明
      const src = opts.images && opts.images[n.id];
      lines.push(src ? `![${t('mdShotAlt')}](${src})` : '> ' + t('mdShot'));
    } else if (n.type === 'ink') {
      lines.push(body ? '> ' + t('mdInk', body.replace(/\n+/g, '\n> ')) : '> ' + t('mdInkNoText'));
    } else {
      lines.push('> ' + body.replace(/\n+/g, '\n> '));
    }
    if (n.note) lines.push('', n.note.trim());
    const tags = HN.allTags(n).map((t) => '#' + t.replace(/\s+/g, '_'));
    const meta = [];
    if (!opts.noSource) meta.push(`[${(n.pageTitle || n.site || n.url).replace(/[\[\]]/g, '')}](${n.url})`);
    if (tags.length) meta.push(tags.join(' '));
    meta.push(HN.fmtDate(n.createdAt));
    lines.push('', meta.join(' · '));
    return lines.join('\n');
  };

  HN.notesToMarkdown = function (notes, title, opts) {
    const byPage = new Map();
    notes.forEach((n) => {
      if (!byPage.has(n.url)) byPage.set(n.url, []);
      byPage.get(n.url).push(n);
    });
    const out = [`# ${title || t('mdTitle')}`, '', t('mdExported', new Date().toLocaleString(), notes.length), ''];
    byPage.forEach((list, url) => {
      const first = list[0];
      out.push(`## [${(first.pageTitle || first.site || url).replace(/[\[\]]/g, '')}](${url})`, '');
      list
        .sort((a, b) => (a.pos || 0) - (b.pos || 0))
        .forEach((n) => out.push(HN.noteToMarkdown(n, { noSource: true, images: opts && opts.images }), '', '---', ''));
    });
    return out.join('\n');
  };

  // ---------- 存储 ----------
  // notes 存为 { [id]: note }，settings 单独一个键。全部只在本机 chrome.storage.local。
  HN.store = {
    async getAll() {
      const { notes } = await chrome.storage.local.get('notes');
      return notes || {};
    },
    async list() {
      return Object.values(await HN.store.getAll()).sort((a, b) => b.createdAt - a.createdAt);
    },
    async forUrl(url) {
      return (await HN.store.list()).filter((n) => n.url === url);
    },
    async put(note) {
      const all = await HN.store.getAll();
      note.updatedAt = Date.now();
      all[note.id] = note;
      await chrome.storage.local.set({ notes: all });
      return note;
    },
    async putMany(list) {
      const all = await HN.store.getAll();
      list.forEach((n) => (all[n.id] = n));
      await chrome.storage.local.set({ notes: all });
    },
    async remove(id) {
      const all = await HN.store.getAll();
      delete all[id];
      await chrome.storage.local.set({ notes: all });
    },
    async settings() {
      const { settings } = await chrome.storage.local.get('settings');
      const labels = {};
      Object.entries((settings && settings.colorLabels) || {}).forEach(([k, v]) => {
        // earlier versions saved the default wording too; keep only the user's own
        if (!isDefaultLabel(k, v)) labels[k] = v;
      });
      const s = Object.assign({}, HN.DEFAULT_SETTINGS, settings || {}, { colorLabels: labels });
      if (HN.setLang) HN.setLang(s.language);
      return s;
    },
    async saveSettings(s) {
      await chrome.storage.local.set({ settings: s });
    },
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);

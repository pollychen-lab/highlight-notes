/* Highlight Notes / 划线笔记 · 导出页
 * 侧边栏把当前列表里笔记的 id 放在 chrome.storage.local 的 "exportJob" 里，再打开这个页面。
 * PDF：排好版后用浏览器的打印窗口“另存为 PDF”；PPT：在本机生成 .pptx 下载。都不联网。 */
(function () {
  const HN = globalThis.HN;
  const X = HN.exportdoc;
  const T = (...a) => HN.t(...a);
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const state = { mode: 'pdf', style: 'plain', settings: null, title: '', subtitle: '', notes: [], shots: {}, pdfImgs: {}, ppt: null, busy: false };

  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('show'), 2200);
  }

  const safeName = (s) => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

  // ---------- 读数据 ----------
  async function load() {
    state.settings = await HN.store.settings();
    HN.applyI18n(document);
    state.style = X.STYLES[state.settings.exportStyle] ? state.settings.exportStyle : 'plain';
    state.mode = location.hash === '#ppt' ? 'ppt' : 'pdf';
    const { exportJob } = await chrome.storage.local.get('exportJob');
    const all = await HN.store.getAll();
    const list = ((exportJob && exportJob.ids) || []).map((id) => all[id]).filter(Boolean);
    // 按页面分组，组的先后按在列表里第一次出现的顺序，组内按在页面上的位置
    const groups = new Map();
    list.forEach((n) => {
      if (!groups.has(n.url)) groups.set(n.url, []);
      groups.get(n.url).push(n);
    });
    state.groups = [...groups.values()].map((g) => g.sort((a, b) => (a.pos || 0) - (b.pos || 0)));
    state.notes = state.groups.flat();
    state.title = (exportJob && exportJob.title) || T('mdTitle');
    state.subtitle = T('mdExported', HN.fmtDate(Date.now()), state.notes.length);
    const shotIds = state.notes.filter((n) => n.type === 'shot').map((n) => n.id);
    state.shots = await HN.shots.getMany(shotIds);
    state.notes.forEach((n) => {
      if (n.type === 'shot' && !state.shots[n.id] && HN.shots.isImage(n.thumb)) state.shots[n.id] = n.thumb;
    });
    document.title = `${safeName(state.title)} ${HN.fmtDate(Date.now())}`;
  }

  // 每条笔记在 PDF / PPT 里共用的信息
  function info(n) {
    const kind = n.type === 'ink' ? 'ink' : n.type === 'shot' ? 'shot' : 'text';
    const color = kind === 'ink' ? n.inkColor || '#e5484d' : kind === 'shot' ? '#2f6fed' : HN.COLORS[n.color] ? HN.COLORS[n.color].hex : '#ffe066';
    const label = kind === 'ink' ? T('exportInk') : kind === 'shot' ? T('exportShot') : HN.COLORS[n.color] ? HN.colorLabel(n.color, state.settings) : n.color || '';
    const text = kind === 'ink' ? n.text || T('noTextRecognised') : n.text || '';
    return {
      kind,
      color,
      label,
      text,
      muted: kind === 'ink' && !n.text,
      note: (n.note || '').trim(),
      summary: (n.summary || '').trim(),
      tags: HN.allTags(n),
      source: [n.pageTitle, n.site].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · ') || n.url || '',
      url: n.url || '',
      date: HN.fmtDate(n.createdAt),
    };
  }

  // ---------- PDF ----------
  async function renderPdf() {
    const parts = [`<header class="dochead"><div class="kicker">${esc(T('appName'))}</div><h1>${esc(state.title)}</h1><div class="sub">${esc(state.subtitle)}</div></header>`];
    for (const g of state.groups) {
      const first = g[0];
      const link = /^https?:\/\//i.test(first.url || '');
      const head = esc(first.pageTitle || first.site || first.url);
      parts.push(`<section class="grp"><h2>${link ? `<a href="${esc(first.url)}">${head}</a>` : head}<span class="site">${esc(first.url)}</span></h2>`);
      for (const n of g) {
        const it = info(n);
        let body;
        if (it.kind === 'shot') {
          const src = state.shots[n.id];
          let imgs = state.pdfImgs[n.id];
          if (!imgs && src) {
            imgs = await X.prepareImage(src, { maxRatio: 1.3, sliceRatio: 1.25, maxW: 2400, maxParts: 40 }).catch(() => null);
            state.pdfImgs[n.id] = imgs;
          }
          body = imgs && imgs.length
            ? `<div class="imgs">${imgs.map((im) => `<img src="${im.src}" width="${im.w}" height="${im.h}" alt="${esc(it.label)}" />`).join('')}</div>`
            : `<div class="missing">${esc(T('shotMissing'))}</div>`;
        } else {
          body = `<blockquote class="${it.muted ? 'muted' : ''}">${esc(it.text)}</blockquote>`;
        }
        parts.push(`<article class="note k-${it.kind}" style="--c:${esc(it.color)}"><div class="lbl">${esc(it.label)}</div>${body}` +
          (it.note ? `<div class="nt">${esc(it.note)}</div>` : '') +
          (it.summary ? `<div class="sum">✨ ${esc(it.summary)}</div>` : '') +
          `<div class="foot">${it.tags.length ? `<span class="tags">${esc(it.tags.map((t) => '#' + t).join(' '))}</span>` : ''}<span>${esc(it.date)}</span></div></article>`);
      }
      parts.push('</section>');
    }
    $('doc').innerHTML = parts.join('');
  }

  // ---------- PPT ----------
  async function preparePpt() {
    if (state.ppt) return state.ppt;
    const media = [];
    const items = [];
    for (const n of state.notes) {
      const it = info(n);
      if (it.kind === 'shot') {
        const src = state.shots[n.id];
        const imgs = src ? await X.prepareImage(src, { needPlain: true, maxRatio: 1.2, sliceRatio: 0.9, maxParts: 10, maxW: 2000 }).catch(() => []) : [];
        it.images = imgs.map((im) => {
          media.push({ src: im.src, bytes: HN.shots.toBytes(im.src), ext: im.ext === 'png' ? 'png' : 'jpeg' });
          return { w: im.w, h: im.h, media: media.length - 1 };
        });
        it.missing = T('shotMissing');
        it.partLabel = (a, b) => T('exportShotPart', a, b);
      }
      items.push(it);
    }
    state.ppt = { media, items };
    return state.ppt;
  }

  function pptDoc() {
    return { title: state.title, subtitle: state.subtitle, appName: T('appName'), style: state.style, items: state.ppt.items };
  }

  function slideHtml(sl, media) {
    const font = (r) => (r.font === 'serif' ? 'font-family:Georgia,"Songti SC","Noto Serif CJK SC",SimSun,serif;' : '');
    const shapes = sl.shapes.map((s) => {
      const box = `left:${s.x}px;top:${s.y}px;width:${s.w}px;height:${s.h}px;`;
      if (s.t === 'img') {
        const m = media[s.media];
        return m ? `<div class="sh" style="${box}outline:1px solid #${s.line};"><img src="${m.src}" alt="" /></div>` : '';
      }
      const bg = s.fill ? `background:#${s.fill};` : '';
      const rad = s.t === 'dot' ? 'border-radius:50%;' : s.radius ? 'border-radius:10px;' : '';
      if (s.t !== 'text') return `<div class="sh" style="${box}${bg}${rad}"></div>`;
      const pad = s.inset ? `padding:10px ${s.inset}px;` : '';
      const anchor = s.anchor === 'ctr' ? 'display:flex;flex-direction:column;justify-content:center;' : '';
      const paras = s.paras.map((p) => `<p style="text-align:${p.align === 'r' ? 'right' : p.align === 'ctr' ? 'center' : 'left'}">` +
        p.runs.map((r) => `<span style="font-size:${r.size}px;color:#${r.color};${r.bold ? 'font-weight:700;' : ''}${r.link ? 'text-decoration:underline;' : ''}${font(r)}">${esc(r.text)}</span>`).join('') + '</p>').join('');
      return `<div class="sh" style="${box}${bg}${rad}${pad}${anchor}">${paras}</div>`;
    }).join('');
    return `<div class="slide" style="background:#${sl.bg}">${shapes}</div>`;
  }

  function fitSlides() {
    document.querySelectorAll('.slidebox').forEach((b) => {
      const s = b.clientWidth / 960;
      b.style.height = 540 * s + 'px';
      b.firstElementChild.style.transform = `scale(${s})`;
    });
  }

  async function renderPpt() {
    await preparePpt();
    const slides = X.layoutSlides(pptDoc());
    $('slides').innerHTML = slides.map((sl, i) => `<div class="slidebox">${slideHtml(sl, state.ppt.media)}<span class="num">${i + 1}</span></div>`).join('');
    fitSlides();
    $('hint').textContent = T('pptHint', slides.length);
  }

  async function downloadPpt() {
    toast(T('pptBuilding'));
    await preparePpt();
    const slides = X.layoutSlides(pptDoc());
    const bytes = X.toPptx(slides, state.ppt.media, { style: state.style, title: state.title, appName: T('appName') });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }));
    a.download = `${safeName(state.title) || 'highlight-notes'} ${HN.fmtDate(Date.now())}.pptx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(T('pptDone'));
  }

  // ---------- 界面 ----------
  async function show() {
    if (!state.notes.length) return;
    document.body.className = `s-${state.style} mode-${state.mode}`;
    document.querySelectorAll('#modeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === state.mode));
    document.querySelectorAll('#styleSeg button').forEach((b) => b.classList.toggle('on', b.dataset.style === state.style));
    $('pdfView').hidden = state.mode !== 'pdf';
    $('pptView').hidden = state.mode !== 'ppt';
    $('go').textContent = state.mode === 'pdf' ? T('savePdf') : T('downloadPpt');
    $('hint').textContent = state.mode === 'pdf' ? T('savePdfHint') : '';
    $('go').disabled = true;
    try {
      if (state.mode === 'pdf') {
        if (!$('doc').innerHTML) await renderPdf();
      } else {
        await renderPpt();
      }
    } catch (e) {
      toast(String((e && e.message) || e));
    }
    $('go').disabled = false;
  }

  async function saveStyle() {
    const s = await HN.store.settings();
    await HN.store.saveSettings(Object.assign({}, s, { exportStyle: state.style }));
  }

  $('modeSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-mode]');
    if (!b || b.dataset.mode === state.mode) return;
    state.mode = b.dataset.mode;
    history.replaceState(null, '', '#' + state.mode);
    show();
  });
  $('styleSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-style]');
    if (!b || b.dataset.style === state.style) return;
    state.style = b.dataset.style;
    saveStyle().catch(() => {});
    show();
  });
  $('go').addEventListener('click', () => {
    if (state.mode === 'pdf') window.print();
    else downloadPpt().catch((e) => toast(String((e && e.message) || e)));
  });
  window.addEventListener('resize', fitSlides);

  load()
    .then(() => {
      if (!state.notes.length) {
        $('empty').textContent = T('exportJobMissing');
        $('empty').hidden = false;
        $('pdfView').hidden = true;
        $('pptView').hidden = true;
        $('go').disabled = true;
        document.querySelectorAll('#modeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === state.mode));
        return;
      }
      return show();
    })
    .catch((e) => toast(String((e && e.message) || e)));

  HN.__exportPage = state; // 测试用
})();

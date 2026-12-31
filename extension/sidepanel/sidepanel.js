/* Highlight Notes / 划线笔记 · side panel: list, search, filter, group, edit, export, related notes */
const HN = globalThis.HN;
const T = HN.t;

const ui = {
  scope: 'page',
  group: 'site',
  q: '',
  tag: null,
  color: null,
  open: new Set(),
  editing: null,
  speaking: null, // id of the note being read aloud
};
let notes = [];
let settings = HN.DEFAULT_SETTINGS;
let activeTab = null;
let pageInfo = null; // {url, title, keywords, unresolved}
let hasKey = false;

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 1800);
}

async function loadAll() {
  notes = await HN.store.list();
  settings = await HN.store.settings(); // also picks the interface language
  if (!settings.speakEnabled && ui.speaking && HN.speech) HN.speech.stop();
  HN.applyI18n(document);
  if (typeof fitFooter === "function") fitFooter();
  document.title = T('appName');
  const { aiKeys = {}, aiKey: legacyAiKey } = await chrome.storage.local.get(['aiKeys', 'aiKey']);
  const aiKey = aiKeys[settings.aiProvider || 'anthropic'] || (settings.aiProvider === 'openai' ? '' : legacyAiKey);
  hasKey = !!aiKey && settings.aiEnabled;
  $('aiAll').hidden = !hasKey;
  render();
}

async function refreshTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTab = tab || null;
  pageInfo = null;
  if (activeTab && /^(https?|file):/.test(activeTab.url || '')) {
    try {
      pageInfo = await chrome.tabs.sendMessage(activeTab.id, { type: 'getPageInfo' }, { frameId: 0 });
    } catch (e) {
      pageInfo = null;
    }
  }
  render();
}

function currentUrl() {
  if (pageInfo && pageInfo.url) return pageInfo.url;
  return activeTab && activeTab.url ? HN.normalizeUrl(activeTab.url) : '';
}

// ---------- 搜索与筛选 ----------
// 颜色筛选和分组用：手绘圈注、截图各算一类，划线按颜色
const kindOf = (n) => (n.type === 'ink' ? 'ink' : n.type === 'shot' ? 'shot' : n.color);

function matches(n) {
  if (ui.color && kindOf(n) !== ui.color) return false;
  if (ui.tag && !HN.allTags(n).includes(ui.tag)) return false;
  if (!ui.q.trim()) return true;
  const hay = [n.text, n.note, n.summary, n.pageTitle, n.site, HN.allTags(n).join(' ')].join(' ').toLowerCase();
  return ui.q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => hay.includes(term.replace(/^#/, '')));
}

function visibleNotes() {
  const url = currentUrl();
  let list = notes;
  if (ui.scope === 'page') list = list.filter((n) => n.url === url).sort((a, b) => (a.pos || 0) - (b.pos || 0));
  return list.filter(matches);
}

function groupKey(n) {
  switch (ui.group) {
    case 'site':
      return [n.site || T('localFile')];
    case 'tag': {
      const t = HN.allTags(n);
      return t.length ? t.slice(0, 3) : [HN.T('noTags')];
    }
    case 'color':
      return [n.type === 'ink' ? T('inkGroup') : n.type === 'shot' ? T('shotGroup') : HN.COLORS[n.color] ? HN.colorLabel(n.color, settings) : n.color];
    case 'date': {
      const d = new Date(n.createdAt);
      const today = new Date();
      const diff = Math.floor((new Date(today.toDateString()) - new Date(d.toDateString())) / 86400000);
      return [diff === 0 ? T('today') : diff === 1 ? T('yesterday') : diff < 7 ? T('thisWeek') : HN.fmtDate(n.createdAt).slice(0, 7)];
    }
    default:
      return [''];
  }
}

// ---------- 渲染 ----------
/** What 🔊 reads for a note: the marked text, then the user's own note. */
function speakParts(n) {
  return [n.type === 'shot' ? '' : n.text, n.note].map((t) => String(t || '').trim()).filter(Boolean);
}

async function speakNote(n) {
  if (ui.speaking === n.id) return HN.speech.stop();
  const res = await HN.speech.speak(speakParts(n), settings, {
    onEnd: () => {
      if (ui.speaking === n.id) {
        ui.speaking = null;
        render();
      }
    },
    onFallback: () => toast(T('speakFellBack')),
  });
  if (res.ok) {
    ui.speaking = n.id;
    render();
  }
  if (res.missing && res.missing.length) toast(T('speakNoVoice', res.missing.map((l) => (l === 'zh' ? T('speakLang_zh') : T('speakLang_en'))).join(T('listSep'))));
}

function cardHtml(n, extra) {
  const color = n.type === 'ink' ? n.inkColor || '#e5484d' : n.type === 'shot' ? '#2f6fed' : HN.COLORS[n.color] ? HN.COLORS[n.color].hex : '#ffe066';
  const tags = (n.tags || []).map((t) => `<span class="tag" data-tag="${esc(t)}">#${esc(t)}</span>`).join('') +
    (n.autoTags || []).filter((t) => !(n.tags || []).includes(t)).map((t) => `<span class="tag auto" data-tag="${esc(t)}" title="${esc(T('autoTagTitle'))}">#${esc(t)}</span>`).join('');
  const body = n.type === 'ink'
    ? `<div class="ink">${esc(T('inkGroup'))}</div><div class="text">${esc(n.text || T('noTextRecognised'))}</div>`
    : n.type === 'shot'
      ? `<div class="shot" data-act="view" title="${esc(T('shotOpen'))}">${HN.shots.isImage(n.thumb) ? `<img src="${esc(n.thumb)}" alt="${esc(T('shotShort'))}" />` : `<span>${esc(T('shotShort'))}</span>`}</div>`
      : `<div class="text">${esc(n.text)}</div>`;
  const editing = ui.editing === n.id;
  const speaking = ui.speaking === n.id;
  const canSpeak = settings.speakEnabled && HN.speech && HN.speech.supported() && speakParts(n).length > 0;
  return `<div class="card ${ui.open.has(n.id) ? 'open' : ''} ${editing ? 'editing' : ''} ${speaking ? 'speaking' : ''}" data-id="${n.id}" style="border-left-color:${color}">
    ${extra || ''}
    ${body}
    ${editing
      ? `<div class="edit"><textarea data-f="note" placeholder="${esc(T('notePlaceholder'))}">${esc(n.note)}</textarea>
         <input data-f="tags" placeholder="${esc(T('tagsPlaceholder'))}" value="${esc((n.tags || []).join(', '))}" />
         <div class="row"><button data-act="cancel">${esc(T('cancel'))}</button><button class="primary" data-act="save">${esc(T('save'))}</button></div></div>`
      : `${n.note ? `<div class="note">${esc(n.note)}</div>` : ''}${n.summary ? `<div class="summary">✨ ${esc(n.summary)}</div>` : ''}`}
    ${tags ? `<div class="tags">${tags}</div>` : ''}
    <div class="meta">
      <span class="src" data-act="go" title="${esc(n.url)}">${esc(n.pageTitle || n.site)} · ${HN.fmtDate(n.createdAt)}</span>
      <span class="acts">
        <button class="icon" data-act="go" title="${esc(T('actGo'))}">↗</button>
        <button class="icon" data-act="edit" title="${esc(T('actEdit'))}">✎</button>
        <button class="icon" data-act="copy" title="${esc(T('actCopy'))}">⧉</button>
        ${canSpeak ? `<button class="icon" data-act="speak" title="${esc(T(speaking ? 'speakStop' : 'speak'))}">${speaking ? '⏹' : '🔊'}</button>` : ''}
        ${n.type === 'shot' ? `<button class="icon" data-act="view" title="${esc(T('shotOpen'))}">🔍</button>` : ''}
        ${hasKey && n.type !== 'shot' ? `<button class="icon" data-act="ai" title="${esc(T('actAi'))}">✨</button>` : ''}
        <button class="icon" data-act="del" title="${esc(T('delete'))}">🗑</button>
      </span>
    </div>
  </div>`;
}

function renderFilters(base) {
  // 颜色筛选
  const colorCounts = {};
  base.forEach((n) => {
    const k = kindOf(n);
    colorCounts[k] = (colorCounts[k] || 0) + 1;
  });
  const colorChips = Object.keys(HN.COLORS)
    .filter((k) => colorCounts[k])
    .map((k) => `<span class="chip ${ui.color === k ? 'on' : ''}" data-color="${k}"><span class="sw" style="background:${HN.COLORS[k].hex}"></span>${esc(HN.colorLabel(k, settings))} ${colorCounts[k]}</span>`)
    .join('') + (colorCounts.ink ? `<span class="chip ${ui.color === 'ink' ? 'on' : ''}" data-color="ink">${esc(T('inkShort'))} ${colorCounts.ink}</span>` : '') +
    (colorCounts.shot ? `<span class="chip ${ui.color === 'shot' ? 'on' : ''}" data-color="shot">${esc(T('shotShort'))} ${colorCounts.shot}</span>` : '');
  $('colors').innerHTML = Object.keys(colorCounts).length > 1 || ui.color ? colorChips : '';

  // 常用标签
  const counts = new Map();
  base.forEach((n) => HN.allTags(n).forEach((t) => counts.set(t, (counts.get(t) || 0) + 1)));
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14);
  if (ui.tag && !top.find(([t]) => t === ui.tag)) top.unshift([ui.tag, counts.get(ui.tag) || 0]);
  $('tags').innerHTML = top.map(([t, c]) => `<span class="chip ${ui.tag === t ? 'on' : ''}" data-tag="${esc(t)}">#${esc(t)} ${c}</span>`).join('');
}

function render() {
  const url = currentUrl();
  const base = ui.scope === 'page' ? notes.filter((n) => n.url === url) : notes;
  renderFilters(base);
  const list = visibleNotes();
  let html = '';

  if (ui.scope === 'page') {
    if (!url) html += `<div class="empty">${T('emptyCantNote')}</div>`;
    else if (!base.length && !ui.q)
      html += `<div class="empty">${T('emptyPage')}</div>`;
    const unresolved = pageInfo && pageInfo.unresolved ? pageInfo.unresolved.length : 0;
    if (unresolved) html += `<div class="notice">${esc(T('unresolved', unresolved))}</div>`;
  } else if (!notes.length) {
    html += `<div class="empty">${esc(T('emptyAll'))}</div>`;
  }

  if (list.length) {
    if (ui.group === 'none' || ui.scope === 'page') {
      html += list.map((n) => cardHtml(n)).join('');
    } else {
      const groups = new Map();
      list.forEach((n) => groupKey(n).forEach((k) => {
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(n);
      }));
      [...groups.entries()]
        .sort((a, b) => b[1].length - a[1].length || String(a[0]).localeCompare(String(b[0])))
        .forEach(([k, arr]) => {
          html += `<h3><span>${esc(k)}</span><span class="count">${arr.length}</span></h3>` + arr.map((n) => cardHtml(n)).join('');
        });
    }
  } else if (base.length) {
    html += `<div class="empty">${esc(T('emptyFilter'))}</div>`;
  }

  // 本页相关的旧笔记
  if (ui.scope === 'page' && pageInfo && pageInfo.keywords && !ui.q && !ui.tag && !ui.color) {
    const rel = HN.findRelated(pageInfo.keywords, notes, url, 6);
    if (rel.length) {
      html += `<div class="related"><h3><span>${esc(T('relatedTitle'))}</span><span class="count">${rel.length}</span></h3>` +
        rel.map((r) => cardHtml(r.note, `<div class="why">${esc(T('relatedWhy', r.hits.slice(0, 4).join(T('listSep'))))}</div>`)).join('') + '</div>';
    }
  }
  $('list').innerHTML = html;
}

// ---------- 操作 ----------
async function goTo(n) {
  const tabs = await chrome.tabs.query({});
  const existing = tabs.find((t) => t.url && HN.normalizeUrl(t.url) === n.url);
  if (existing) {
    await chrome.tabs.update(existing.id, { active: true });
    await chrome.windows.update(existing.windowId, { focused: true }).catch(() => {});
    if (n.type === 'shot') {
      await chrome.tabs.sendMessage(existing.id, { type: 'scrollToPos', y: n.pos || 0 }, { frameId: 0 }).catch(() => null);
      return;
    }
    const res = await chrome.tabs.sendMessage(existing.id, { type: 'scrollTo', id: n.id }).catch(() => null);
    if (!res || !res.ok) toast(T('notFoundOnPage'));
    return;
  }
  const pending = { url: n.url, id: n.id, at: Date.now() };
  if (n.type === 'shot') pending.y = n.pos || 0;
  await chrome.storage.local.set({ pendingScroll: pending });
  await chrome.tabs.create({ url: n.url });
}

// 截图笔记：点缩略图在编辑页里看大图，可以复制、下载，也可以继续标注后再存
function openShot(n) {
  location.href = '../screenshot/editor.html?note=' + encodeURIComponent(n.id);
}

async function copyShot(n) {
  try {
    const dataUrl = await HN.shots.get(n.id);
    if (!dataUrl) return toast(T('shotMissing'));
    // 剪贴板只收 PNG，WebP 要先转一下
    const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
    const c = document.createElement('canvas');
    c.width = bitmap.width;
    c.height = bitmap.height;
    c.getContext('2d').drawImage(bitmap, 0, 0);
    if (bitmap.close) bitmap.close();
    const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    toast(T('shotImageCopied'));
  } catch (e) {
    toast(T('shotCopyImageFailed'));
  }
}

async function copy(text) {
  await navigator.clipboard.writeText(text);
  toast(T('copied'));
}

function download(name, text, type) {
  downloadBlob(name, new Blob([text], { type }));
}

function downloadBlob(name, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

$('list').addEventListener('click', async (e) => {
  const tagEl = e.target.closest('[data-tag]');
  if (tagEl) {
    ui.tag = ui.tag === tagEl.dataset.tag ? null : tagEl.dataset.tag;
    return render();
  }
  const card = e.target.closest('.card');
  if (!card) return;
  const n = notes.find((x) => x.id === card.dataset.id);
  if (!n) return;
  const act = e.target.closest('[data-act]') && e.target.closest('[data-act]').dataset.act;
  if (!act) {
    if (e.target.closest('.text')) {
      ui.open.has(n.id) ? ui.open.delete(n.id) : ui.open.add(n.id);
      render();
    }
    return;
  }
  if (act === 'go') return goTo(n);
  if (act === 'speak') return speakNote(n);
  if (act === 'view') return openShot(n);
  if (act === 'copy') return n.type === 'shot' ? copyShot(n) : copy(HN.noteToMarkdown(n));
  if (act === 'edit') {
    ui.editing = n.id;
    render();
    const ta = document.querySelector(`.card[data-id="${n.id}"] textarea`);
    if (ta) ta.focus();
    return;
  }
  if (act === 'cancel') {
    ui.editing = null;
    return render();
  }
  if (act === 'save') {
    const c = document.querySelector(`.card[data-id="${n.id}"]`);
    n.note = c.querySelector('[data-f=note]').value.trim();
    n.tags = c.querySelector('[data-f=tags]').value.split(/[,，、]/).map((t) => t.trim()).filter(Boolean);
    HN.autoOrganize(n, settings);
    ui.editing = null;
    await HN.store.put(n);
    toast(T('saved'));
    return;
  }
  if (act === 'del') {
    if (!confirm(T('confirmDelete'))) return;
    await HN.store.remove(n.id);
    if (n.type === 'shot') await HN.shots.remove(n.id);
    toast(T('deleted'));
    return;
  }
  if (act === 'ai') {
    toast(T('aiWorking'));
    const res = await chrome.runtime.sendMessage({ type: 'aiTag', id: n.id });
    toast(res && res.ok ? T('aiDone') : T('aiFailed', (res && res.error) || T('unknownError')));
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && ui.speaking && HN.speech) {
    e.preventDefault();
    HN.speech.stop();
    return;
  }
  if (!ui.editing) return;
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    const btn = document.querySelector(`.card[data-id="${ui.editing}"] [data-act=save]`);
    if (btn) btn.click();
  }
  if (e.key === 'Escape') {
    ui.editing = null;
    render();
  }
});

$('scope').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  ui.scope = b.dataset.scope;
  ui.tag = null;
  ui.color = null;
  [...$('scope').children].forEach((x) => x.classList.toggle('on', x === b));
  render();
});
$('group').addEventListener('change', (e) => {
  ui.group = e.target.value;
  if (ui.scope === 'page' && ui.group !== 'none') {
    ui.scope = 'all';
    [...$('scope').children].forEach((x) => x.classList.toggle('on', x.dataset.scope === 'all'));
  }
  chrome.storage.local.set({ panelGroup: ui.group });
  render();
});
$('q').addEventListener('input', (e) => {
  ui.q = e.target.value;
  render();
});
$('tags').addEventListener('click', (e) => {
  const c = e.target.closest('[data-tag]');
  if (!c) return;
  ui.tag = ui.tag === c.dataset.tag ? null : c.dataset.tag;
  render();
});
$('colors').addEventListener('click', (e) => {
  const c = e.target.closest('[data-color]');
  if (!c) return;
  ui.color = ui.color === c.dataset.color ? null : c.dataset.color;
  render();
});

$('copyMd').addEventListener('click', () => {
  const list = visibleNotes();
  if (!list.length) return toast(T('listEmpty'));
  copy(HN.notesToMarkdown(list, ui.scope === 'page' && pageInfo ? pageInfo.title : T('mdTitle')));
});
$('moreBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  $('morePop').classList.toggle('show');
});
document.addEventListener('click', () => $('morePop').classList.remove('show'));
// 导出 Markdown：有截图时打成压缩包，笔记 .md 加一个 images 文件夹，笔记里按相对路径引用图片
async function exportMd() {
  const list = ui.scope === 'all' ? visibleNotes() : notes;
  const mdName = T('exportFile', HN.fmtDate(Date.now()));
  const shots = list.filter((n) => n.type === 'shot');
  if (!shots.length) return download(mdName, HN.notesToMarkdown(list), 'text/markdown');
  const data = await HN.shots.getMany(shots.map((n) => n.id));
  const images = {};
  const files = [];
  shots.forEach((n) => {
    const d = data[n.id] || (HN.shots.isImage(n.thumb) ? n.thumb : null);
    if (!d) return;
    const path = `images/${n.id}.${HN.shots.ext(d)}`;
    images[n.id] = path;
    files.push({ name: path, data: HN.shots.toBytes(d) });
  });
  files.unshift({ name: mdName, data: HN.notesToMarkdown(list, undefined, { images }) });
  downloadBlob(mdName.replace(/\.md$/, '') + '.zip', new Blob([HN.zipBytes(files)], { type: 'application/zip' }));
}
$('exportMd').addEventListener('click', () => exportMd().catch((e) => toast(String((e && e.message) || e))));

// 导出 PDF / PPT：只导出侧边栏当前显示的笔记（本页或全部，含搜索和筛选），在新标签页里预览、选样式
async function openExport(mode) {
  const list = visibleNotes();
  if (!list.length) return toast(T('nothingToExport'));
  let title = T('mdTitle');
  if (ui.scope === 'page') title = (pageInfo && pageInfo.title) || list[0].pageTitle || list[0].site || title;
  const extra = [ui.tag ? '#' + ui.tag : '', ui.q.trim() ? T('qOpen') + ui.q.trim() + T('qClose') : ''].filter(Boolean);
  if (ui.scope !== 'page' && extra.length) title += ' · ' + extra.join(' ');
  await chrome.storage.local.set({ exportJob: { ids: list.map((n) => n.id), title, scope: ui.scope, at: Date.now() } });
  await chrome.tabs.create({ url: chrome.runtime.getURL('export/export.html#' + mode) });
}
$('exportPdf').addEventListener('click', () => openExport('pdf').catch((e) => toast(String((e && e.message) || e))));
$('exportPpt').addEventListener('click', () => openExport('ppt').catch((e) => toast(String((e && e.message) || e))));

// JSON 备份：截图原图放在 shots 里一起备份
async function backupJson() {
  const shots = await HN.shots.getMany(notes.filter((n) => n.type === 'shot').map((n) => n.id));
  download(T('backupFile', HN.fmtDate(Date.now())), JSON.stringify({ app: 'highlight-notes', version: 1, exportedAt: Date.now(), notes, shots }, null, 2), 'application/json');
}
$('exportJson').addEventListener('click', () => backupJson().catch((e) => toast(String((e && e.message) || e))));
$('importJson').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    const list = (Array.isArray(data) ? data : data.notes || []).filter((n) => n && n.id && n.url && (n.text || n.strokes || n.type === 'shot'));
    list.forEach((n) => {
      if (n.type === 'shot' && !HN.shots.isImage(n.thumb)) delete n.thumb;
    });
    const shots = {};
    const src = (data && !Array.isArray(data) && data.shots) || {};
    list.forEach((n) => {
      if (n.type === 'shot' && HN.shots.isImage(src[n.id])) shots[n.id] = src[n.id];
    });
    await HN.shots.putMany(shots);
    await HN.store.putMany(list);
    toast(T('imported', list.length));
  } catch (err) {
    toast(T('importFailed'));
  }
  e.target.value = '';
});
$('aiAll').addEventListener('click', async () => {
  const todo = notes.filter((n) => !n.summary && n.type !== 'shot').slice(0, 20);
  if (!todo.length) return toast(T('nothingToOrganise'));
  let ok = 0;
  for (const n of todo) {
    toast(T('aiProgress', ok + 1, todo.length));
    const res = await chrome.runtime.sendMessage({ type: 'aiTag', id: n.id });
    if (res && res.ok) ok++;
    else {
      toast(T('aiStopped', (res && res.error) || T('unknownError')));
      return;
    }
  }
  toast(T('organised', ok));
});
$('openOptions').addEventListener('click', () => chrome.runtime.openOptionsPage());
$('screenshot').addEventListener('click', async () => {
  const result = await chrome.runtime.sendMessage({ type: 'shotStart' }).catch(() => null);
  if (!result || !result.ok) toast(T(result && result.error ? result.error : 'screenshotUnavailable'));
});
// 截图、画笔两个按钮：侧边栏宽度放不下文字时只显示图标
function fitFooter() {
  const f = document.querySelector('footer');
  if (!f) return;
  f.classList.remove('compact');
  if (f.scrollWidth > f.clientWidth + 1) f.classList.add('compact');
}
if (typeof ResizeObserver === 'function') new ResizeObserver(fitFooter).observe(document.querySelector('footer'));
window.addEventListener('resize', fitFooter);
$('pen').addEventListener('click', async () => {
  if (!activeTab) return;
  const res = await chrome.tabs.sendMessage(activeTab.id, { type: 'togglePen' }, { frameId: 0 }).catch(() => null);
  if (!res) toast(T('penUnavailable'));
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.notes || changes.settings || changes.aiKey || changes.aiKeys)) loadAll();
});
chrome.tabs.onActivated.addListener(refreshTab);
chrome.tabs.onUpdated.addListener((id, info) => {
  if (activeTab && id === activeTab.id && (info.status === 'complete' || info.url)) setTimeout(refreshTab, 400);
});

(async function init() {
  const { panelGroup } = await chrome.storage.local.get('panelGroup');
  if (panelGroup) {
    ui.group = panelGroup;
    $('group').value = panelGroup;
  }
  await loadAll();
  await refreshTab();
})();

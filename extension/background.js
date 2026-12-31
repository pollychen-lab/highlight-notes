/* Highlight Notes / 划线笔记 · background service worker (ES module) */
import './lib/i18n.js';
import './lib/core.js';
import { aiOrganize } from './lib/ai.js';

const HN = globalThis.HN;

// Right-click menu, in the chosen language; rebuilt when the language or colour meanings change.
let menuQueue = Promise.resolve();
function buildMenus() {
  // one rebuild at a time, so two quick changes can't create duplicate menu ids
  menuQueue = menuQueue.then(buildMenusNow, buildMenusNow);
  return menuQueue;
}
async function buildMenusNow() {
  const settings = await HN.store.settings(); // also sets HN.lang
  const t = HN.t;
  await new Promise((r) => chrome.contextMenus.removeAll(r));
  chrome.contextMenus.create({ id: 'hn-root', title: t('appName'), contexts: ['selection', 'page'] });
  Object.keys(HN.COLORS).forEach((k) => {
    chrome.contextMenus.create({ id: 'hn-hl-' + k, parentId: 'hn-root', title: t('menuHighlight', HN.colorLabel(k, settings)), contexts: ['selection'] });
  });
  chrome.contextMenus.create({ id: 'hn-hl-note', parentId: 'hn-root', title: t('menuHighlightNote'), contexts: ['selection'] });
  if (settings.speakEnabled) chrome.contextMenus.create({ id: 'hn-speak', parentId: 'hn-root', title: t('menuSpeak'), contexts: ['selection'] });
  chrome.contextMenus.create({ id: 'hn-pen', parentId: 'hn-root', title: t('menuPen'), contexts: ['selection', 'page'] });
  chrome.contextMenus.create({ id: 'hn-panel', parentId: 'hn-root', title: t('menuPanel'), contexts: ['selection', 'page'] });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  buildMenus();
});
chrome.runtime.onStartup.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  buildMenus(); // Chrome's UI language may have changed since last time
});

async function sendToTab(tabId, msg, frameId) {
  try {
    return await chrome.tabs.sendMessage(tabId, msg, frameId == null ? undefined : { frameId });
  } catch (e) {
    return null; // 例如 chrome:// 页面，内容脚本无法注入
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab) return;
  const id = info.menuItemId;
  if (id === 'hn-panel') return chrome.sidePanel.open({ tabId: tab.id }).catch(() => {});
  if (id === 'hn-pen') return sendToTab(tab.id, { type: 'togglePen' }, 0);
  // 选中的文字可能在网页里嵌着的子框架中：直接发给那个框架
  const frameId = typeof info.frameId === 'number' ? info.frameId : undefined;
  const direct = frameId != null;
  if (id === 'hn-speak') return sendToTab(tab.id, { type: 'speakText', text: info.selectionText || '', direct }, frameId);
  if (id === 'hn-hl-note') return sendToTab(tab.id, { type: 'highlightSelection', color: 'yellow', withNote: true, direct }, frameId);
  if (String(id).startsWith('hn-hl-')) return sendToTab(tab.id, { type: 'highlightSelection', color: String(id).slice(6), direct }, frameId);
});

chrome.commands.onCommand.addListener(async (cmd, tab) => {
  tab = tab || (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  if (!tab) return;
  if (cmd === 'highlight-yellow') sendToTab(tab.id, { type: 'highlightSelection', color: 'yellow' });
  if (cmd === 'toggle-pen') sendToTab(tab.id, { type: 'togglePen' }, 0);
});

// ---- 图标上的数字：本页笔记条数 ----
async function updateBadge(tabId, url) {
  if (!url || !/^https?:|^file:/.test(url)) return chrome.action.setBadgeText({ tabId, text: '' });
  const list = await HN.store.forUrl(HN.normalizeUrl(url));
  chrome.action.setBadgeBackgroundColor({ tabId, color: '#1f2328' });
  chrome.action.setBadgeText({ tabId, text: list.length ? String(list.length) : '' });
}
chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.status === 'complete' || info.url) updateBadge(tabId, tab.url);
});
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (tab) updateBadge(tabId, tab.url);
});
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area === 'local' && changes.settings) buildMenus();
  if (area !== 'local' || !changes.notes) return;
  const tabs = await chrome.tabs.query({ active: true });
  tabs.forEach((t) => updateBadge(t.id, t.url));
});

// ---- 消息 ----
// ---- 画笔：把画在嵌入框架上的一笔转交给那个框架 ----
// 外层页面的脚本把这一笔交给后台，只把一次性编号发给子框架；子框架凭编号来取，取一次就作废。
const pendingInk = new Map(); // id -> { tabId, payload, at }
function prunePendingInk() {
  const now = Date.now();
  for (const [k, v] of pendingInk) if (now - v.at > 15000) pendingInk.delete(k);
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg) return;
  if (msg.type === 'tabInfo' && sender.tab) {
    sendResponse({ url: sender.tab.url || '', title: sender.tab.title || '' });
    return;
  }
  if (msg.type === 'stashInk' && sender.tab && msg.payload) {
    prunePendingInk();
    const id = crypto.randomUUID();
    pendingInk.set(id, { tabId: sender.tab.id, payload: msg.payload, at: Date.now() });
    sendResponse({ id });
    return;
  }
  if (msg.type === 'takeInk' && sender.tab) {
    prunePendingInk();
    const e = pendingInk.get(msg.id);
    if (!e || e.tabId !== sender.tab.id) return sendResponse({ payload: null });
    pendingInk.delete(msg.id);
    sendResponse({ payload: e.payload });
    return;
  }
  if (msg.type === 'openSidePanel' && sender.tab) {
    chrome.sidePanel
      .open({ tabId: sender.tab.id })
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
  if (msg.type === 'openScreenshotEditor') {
    openScreenshotEditor()
      .then((result) => sendResponse(result))
      .catch((error) => sendResponse({ ok: false, error: String(error && error.message ? error.message : error) }));
    return true;
  }
  if (msg.type === 'shotStart') {
    startShot()
      .then((result) => sendResponse(result))
      .catch((error) => sendResponse({ ok: false, error: String(error && error.message ? error.message : error) }));
    return true;
  }
  if (msg.type === 'shotCaptureVisible' && sender.tab && sender.frameId === 0) {
    captureTab(sender.tab)
      .then((dataUrl) => sendResponse({ dataUrl }))
      .catch((error) => sendResponse({ error: String(error && error.message ? error.message : error) }));
    return true;
  }
  if (msg.type === 'shotDone' && sender.tab && sender.frameId === 0 && typeof msg.dataUrl === 'string' && msg.dataUrl.startsWith('data:image/png')) {
    const src = msg.source && typeof msg.source === 'object' ? msg.source : {};
    const source = {
      url: typeof src.url === 'string' ? src.url.slice(0, 4000) : HN.normalizeUrl(sender.tab.url || ''),
      pageTitle: typeof src.pageTitle === 'string' ? src.pageTitle.slice(0, 500) : sender.tab.title || '',
      site: typeof src.site === 'string' ? src.site.slice(0, 300) : HN.siteOf(sender.tab.url || ''),
      pos: Number.isFinite(src.pos) ? src.pos : 0,
    };
    pendingShot = { tabId: sender.tab.id, dataUrl: msg.dataUrl, marks: Array.isArray(msg.marks) ? msg.marks.slice(0, 500) : [], source, at: Date.now() };
    chrome.sidePanel.open({ tabId: sender.tab.id }).catch(() => {});
    chrome.sidePanel
      .setOptions({ tabId: sender.tab.id, path: 'screenshot/editor.html', enabled: true })
      .then(() => {
        chrome.runtime.sendMessage({ type: 'shotReady', tabId: sender.tab.id }).catch(() => {});
        sendResponse({ ok: true });
      })
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
  if (msg.type === 'shotTake' && Number.isInteger(msg.tabId)) {
    const shot = pendingShot && pendingShot.tabId === msg.tabId && Date.now() - pendingShot.at < 120000 ? pendingShot : null;
    if (shot) pendingShot = null;
    sendResponse({ dataUrl: shot ? shot.dataUrl : null, marks: shot ? shot.marks : [], source: shot ? shot.source : null });
    return;
  }
  if (msg.type === 'closeScreenshotEditor' && Number.isInteger(msg.tabId)) {
    chrome.sidePanel.setOptions({ tabId: msg.tabId, path: 'sidepanel/sidepanel.html' }).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg.type === 'pageStatus' && sender.tab) {
    updateBadge(sender.tab.id, sender.tab.url);
    return;
  }
  if (msg.type === 'aiTag') {
    aiTagNote(msg.id).then(sendResponse, (e) => sendResponse({ ok: false, error: String(e && e.message ? e.message : e) }));
    return true;
  }
});

let pendingShot = null;
let lastCapture = 0;
let captureChain = Promise.resolve();

// Chrome 限制每秒最多截两次屏，所以排队并留出间隔
function captureTab(tab) {
  const run = captureChain.then(async () => {
    const wait = lastCapture + 560 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    const [current] = await chrome.tabs.query({ active: true, windowId: tab.windowId });
    if (!current || current.id !== tab.id) throw new Error(HN.t('shotTabChanged'));
    lastCapture = Date.now();
    return chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
  });
  captureChain = run.catch(() => {});
  return run;
}

async function startShot() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab || !Number.isInteger(tab.id) || !/^(https?|file):/.test(tab.url || '')) {
    return { ok: false, error: 'screenshotUnavailable' };
  }
  const res = await chrome.tabs.sendMessage(tab.id, { type: 'shotSelect' }, { frameId: 0 }).catch(() => null);
  if (!res || !res.ok) return { ok: false, error: 'shotReload' };
  return { ok: true };
}

async function openScreenshotEditor() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab || !Number.isInteger(tab.id) || !/^https?:/.test(tab.url || '')) {
    return { ok: false, error: HN.t('screenshotUnavailable') };
  }
  await chrome.sidePanel.setOptions({ tabId: tab.id, path: 'screenshot/editor.html' });
  return { ok: true };
}

async function aiTagNote(id) {
  const settings = await HN.store.settings();
  const { aiKeys = {}, aiKey: legacyAiKey } = await chrome.storage.local.get(['aiKeys', 'aiKey']);
  const aiKey = aiKeys[settings.aiProvider || 'anthropic'] || (settings.aiProvider === 'openai' ? '' : legacyAiKey);
  if (!settings.aiEnabled || !aiKey) return { ok: false, error: HN.t('errNoKey') };
  const all = await HN.store.getAll();
  const note = all[id];
  if (!note) return { ok: false, error: HN.t('errNoNote') };
  const res = await aiOrganize(settings.aiProvider || 'anthropic', aiKey, settings.aiModel, note, HN.lang);
  // 重新读一次，避免覆盖期间的修改
  const fresh = (await HN.store.getAll())[id];
  if (!fresh) return { ok: false, error: HN.t('errNoteDeleted') };
  fresh.aiTags = res.tags;
  fresh.summary = res.summary;
  fresh.autoTags = Array.from(new Set(res.tags.concat(fresh.autoTags || []))).slice(0, 6);
  await HN.store.put(fresh);
  return { ok: true, tags: res.tags, summary: res.summary };
}

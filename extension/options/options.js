import { aiPing } from '../lib/ai.js';

const HN = globalThis.HN;
const T = HN.t;
const $ = (id) => document.getElementById(id);
const FIELDS = ['showSelectionToolbar', 'showRelatedChip', 'aiEnabled', 'aiAutoTag'];
const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let stats = [0, 0, '0.0'];

/** Put every text on the page into the current language, without touching what the user has typed. */
function applyTexts() {
  HN.applyI18n(document);
  document.title = T('optTitle');
  $('aiModel').querySelector('option[value="claude-opus-5-6"]').textContent = 'Claude Opus 5.6 ' + T('optModelDefault');
  document.querySelectorAll('[data-color]').forEach((i) => (i.placeholder = T('color_' + i.dataset.color)));
  $('stats').textContent = T('optStats', ...stats);
}

async function load() {
  const s = await HN.store.settings(); // sets HN.lang from the saved language
  $('language').value = s.language || 'auto';
  // an empty box means "use the default meaning in the current language"
  $('colors').innerHTML = Object.entries(HN.COLORS)
    .map(
      ([k, v]) =>
        `<div class="row"><span class="sw" style="background:${v.hex}"></span><input type="text" data-color="${k}" value="${esc(s.colorLabels[k] || '')}" placeholder="${esc(T('color_' + k))}" /></div>`
    )
    .join('');
  FIELDS.forEach((f) => ($(f).checked = !!s[f]));
  $('tagRules').value = s.tagRules || '';
  $('aiModel').value = s.aiModel || 'claude-opus-5-6';
  const { aiKey } = await chrome.storage.local.get('aiKey');
  $('aiKey').value = aiKey || '';
  const notes = await HN.store.list();
  const sites = new Set(notes.map((n) => n.site));
  const bytes = await chrome.storage.local.getBytesInUse(null).catch(() => 0);
  stats = [notes.length, sites.size, (bytes / 1024).toFixed(1)];
  applyTexts();
}

function collect() {
  const s = {};
  FIELDS.forEach((f) => (s[f] = $(f).checked));
  s.language = $('language').value;
  s.tagRules = $('tagRules').value;
  s.aiModel = $('aiModel').value;
  s.colorLabels = {};
  document.querySelectorAll('[data-color]').forEach((i) => {
    const v = i.value.trim();
    if (v && !HN.isDefaultLabel(i.dataset.color, v)) s.colorLabels[i.dataset.color] = v;
  });
  return s;
}

async function save() {
  await HN.store.saveSettings(collect());
  const key = $('aiKey').value.trim();
  if (key) await chrome.storage.local.set({ aiKey: key });
  else await chrome.storage.local.remove('aiKey');
}

$('save').addEventListener('click', async () => {
  await save();
  await load();
  $('saved').textContent = T('optSaved');
  setTimeout(() => ($('saved').textContent = ''), 2000);
});

// switching the language applies at once, so the user sees the page in the language they picked
$('language').addEventListener('change', async () => {
  const saved = (await chrome.storage.local.get('settings')).settings || {};
  saved.language = $('language').value;
  await HN.store.saveSettings(saved);
  HN.setLang(saved.language);
  applyTexts();
  $('saved').textContent = T('optSaved');
  setTimeout(() => ($('saved').textContent = ''), 2000);
});

$('test').addEventListener('click', async () => {
  const key = $('aiKey').value.trim();
  if (!key) return ($('testResult').textContent = T('optKeyFirst'));
  $('testResult').textContent = T('optTesting');
  try {
    const r = await aiPing(key, $('aiModel').value, HN.lang);
    $('testResult').textContent = T('optTestOk', r.tags.join(T('listSep')));
  } catch (e) {
    $('testResult').textContent = T('optTestFail', e && e.message ? e.message : e);
  }
});

$('wipe').addEventListener('click', async () => {
  if (!confirm(T('optConfirmWipe'))) return;
  await chrome.storage.local.set({ notes: {} });
  load();
});

load();

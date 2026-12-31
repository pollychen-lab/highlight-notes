import { aiPing } from '../lib/ai.js';

const HN = globalThis.HN;
const T = HN.t;
const $ = (id) => document.getElementById(id);
const FIELDS = ['showSelectionToolbar', 'showRelatedChip', 'speakEnabled', 'speakOnline', 'aiEnabled', 'aiAutoTag'];
const MODELS = {
  anthropic: [
    ['claude-opus-5-6', 'Claude Opus 5.6'],
    ['claude-sonnet-5-6', 'Claude Sonnet 5.6'],
    ['claude-haiku-5-5', 'Claude Haiku 5.5'],
  ],
  openai: [['gpt-6-luna', 'GPT-6 Luna']],
};
const DEFAULT_MODELS = { anthropic: 'claude-opus-5-6', openai: 'gpt-6-luna' };
const esc = (s) => String(s || '').replace(/[&<>\"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let stats = [0, 0, '0.0'];
let keysByProvider = {};
let currentProvider = 'anthropic';
let voices = []; // every voice Chrome lists; online ones are shown only when allowed
const savedVoice = { en: '', zh: '' };

/** Fill the two voice lists (this computer's voices, plus online ones when allowed), keeping the current choice. */
function fillVoices() {
  for (const lang of ['en', 'zh']) {
    const sel = $(lang === 'zh' ? 'speakVoiceZh' : 'speakVoiceEn');
    const btn = $(lang === 'zh' ? 'testZh' : 'testEn');
    const keep = sel.options.length ? sel.value : savedVoice[lang];
    const list = HN.speech.voicesFor(lang, voices, { online: $('speakOnline').checked });
    if (!list.length) {
      sel.innerHTML = `<option value="">${esc(T('optVoiceNone'))}</option>`;
      sel.disabled = btn.disabled = true;
      continue;
    }
    sel.disabled = btn.disabled = false;
    sel.innerHTML =
      `<option value="">${esc(T('optVoiceAuto'))} (${esc(list[0].name)})</option>` +
      list.map((v) => `<option value="${esc(v.voiceURI)}">${esc(v.name)} · ${esc(v.lang)}${HN.speech.isLocal(v) ? '' : ' · ' + esc(T('optVoiceOnline'))}</option>`).join('');
    sel.value = list.some((v) => v.voiceURI === keep) ? keep : '';
  }
}

async function loadVoices() {
  voices = await HN.speech.allVoices();
  fillVoices();
}
if (globalThis.speechSynthesis && speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', loadVoices);

function setAiProvider(provider, model, loadKey = true) {
  currentProvider = provider;
  $('aiProvider').value = provider;
  $('aiModel').innerHTML = MODELS[provider]
    .map(([value, label]) => `<option value="${value}">${label}</option>`)
    .join('');
  $('aiModel').value = MODELS[provider].some(([value]) => value === model) ? model : DEFAULT_MODELS[provider];
  $('aiKey').placeholder = provider === 'openai' ? 'sk-...' : 'sk-ant-...';
  if (loadKey) $('aiKey').value = keysByProvider[provider] || '';
  $('optAiPrivacy').textContent = T('optAiPrivacy', provider === 'openai' ? 'OpenAI' : 'Anthropic');
}

/** Put every text on the page into the current language, without touching what the user has typed. */
function applyTexts() {
  HN.applyI18n(document);
  document.title = T('optTitle');
  setAiProvider(currentProvider, $('aiModel').value, false);
  document.querySelectorAll('[data-color]').forEach((i) => (i.placeholder = T('color_' + i.dataset.color)));
  $('stats').textContent = T('optStats', ...stats);
  fillVoices();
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
  $('speakRate').value = String(HN.speech.RATES.includes(Number(s.speakRate)) ? Number(s.speakRate) : 1);
  savedVoice.en = s.speakVoiceEn || '';
  savedVoice.zh = s.speakVoiceZh || '';
  $('speakVoiceEn').innerHTML = $('speakVoiceZh').innerHTML = '';
  const stored = await chrome.storage.local.get(['aiKeys', 'aiKey']);
  keysByProvider = stored.aiKeys || {};
  if (stored.aiKey && !keysByProvider.anthropic) {
    keysByProvider.anthropic = stored.aiKey;
    await chrome.storage.local.set({ aiKeys: keysByProvider });
    await chrome.storage.local.remove('aiKey');
  }
  setAiProvider(s.aiProvider || 'anthropic', s.aiModel);
  await loadVoices();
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
  s.aiProvider = $('aiProvider').value;
  s.aiModel = $('aiModel').value;
  s.speakRate = Number($('speakRate').value) || 1;
  s.speakVoiceEn = $('speakVoiceEn').value;
  s.speakVoiceZh = $('speakVoiceZh').value;
  s.colorLabels = {};
  document.querySelectorAll('[data-color]').forEach((i) => {
    const v = i.value.trim();
    if (v && !HN.isDefaultLabel(i.dataset.color, v)) s.colorLabels[i.dataset.color] = v;
  });
  return s;
}

async function save() {
  const key = $('aiKey').value.trim();
  if (key) keysByProvider[currentProvider] = key;
  else delete keysByProvider[currentProvider];
  const saved = (await chrome.storage.local.get('settings')).settings || {};
  await HN.store.saveSettings(Object.assign({}, saved, collect()));
  await chrome.storage.local.set({ aiKeys: keysByProvider });
  await chrome.storage.local.remove('aiKey');
}

$('aiProvider').addEventListener('change', () => {
  const key = $('aiKey').value.trim();
  if (key) keysByProvider[currentProvider] = key;
  else delete keysByProvider[currentProvider];
  setAiProvider($('aiProvider').value, DEFAULT_MODELS[$('aiProvider').value]);
});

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
    const r = await aiPing(currentProvider, key, $('aiModel').value, HN.lang);
    $('testResult').textContent = T('optTestOk', r.tags.join(T('listSep')));
  } catch (e) {
    $('testResult').textContent = T('optTestFail', e && e.message ? e.message : e);
  }
});

function trySpeak(lang) {
  const s = Object.assign({}, collect());
  HN.speech.speak([lang === 'zh' ? T('optSpeakSample_zh') : T('optSpeakSample_en')], s);
}
$('speakOnline').addEventListener('change', fillVoices);
$('testEn').addEventListener('click', () => trySpeak('en'));
$('testZh').addEventListener('click', () => trySpeak('zh'));

$('wipe').addEventListener('click', async () => {
  if (!confirm(T('optConfirmWipe'))) return;
  await chrome.storage.local.set({ notes: {} });
  load();
});

load();

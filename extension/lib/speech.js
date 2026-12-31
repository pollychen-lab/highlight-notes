/* Highlight Notes · read aloud with the computer's own voices.
 * Plain script on globalThis.HN, shared by the content script, the side panel and the options page.
 * Uses the Web Speech API (speechSynthesis), which needs no extension permission.
 * Only voices that run on this computer (localService) are ever used, so the text never leaves it:
 * Chrome's online "Google" voices would send the text to Google, and an utterance without a voice
 * could fall back to one of them, so every utterance gets an explicit local voice or is not spoken.
 */
(function (g) {
  'use strict';
  const HN = g.HN || (g.HN = {});

  const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
  const MAX_CHUNK = 220; // long utterances can stop part way in Chrome, so read in sentence-sized pieces

  function synth() {
    return g.speechSynthesis || null;
  }

  /** 'zh' when the text is mostly Chinese, otherwise 'en'. */
  function langOf(text) {
    const s = String(text || '');
    const han = (s.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
    const latin = (s.match(/[A-Za-z]/g) || []).length;
    return han > 0 && han * 4 >= latin ? 'zh' : 'en';
  }

  /** Split text into pieces of at most MAX_CHUNK characters, at sentence ends where possible. */
  function chunks(text, max = MAX_CHUNK) {
    const s = String(text || '').replace(/\s+/g, ' ').trim();
    if (!s) return [];
    const sentences = s.match(/[^.!?。！？；;]+[.!?。！？；;]*["'”’）)]*\s*/g) || [s];
    const out = [];
    let cur = '';
    const push = (piece) => {
      piece = piece.trim();
      if (piece) out.push(piece);
    };
    for (let sen of sentences) {
      while (sen.length > max) {
        // a very long sentence: break at the last comma or space before the limit
        const head = sen.slice(0, max);
        const cut = Math.max(head.lastIndexOf(', '), head.lastIndexOf('，'), head.lastIndexOf('、'), head.lastIndexOf(' '));
        const at = cut > max / 3 ? cut + 1 : max;
        if (cur) push(cur), (cur = '');
        push(sen.slice(0, at));
        sen = sen.slice(at);
      }
      if ((cur + sen).length > max) push(cur), (cur = '');
      cur += sen;
    }
    push(cur);
    return out;
  }

  /** The computer's own voices, waiting briefly for Chrome to list them. */
  function localVoices(timeout = 1500) {
    const sp = synth();
    if (!sp) return Promise.resolve([]);
    const pick = () => sp.getVoices().filter((v) => v && v.localService === true);
    const now = sp.getVoices();
    if (now.length) return Promise.resolve(pick());
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        sp.removeEventListener && sp.removeEventListener('voiceschanged', finish);
        resolve(pick());
      };
      sp.addEventListener && sp.addEventListener('voiceschanged', finish);
      setTimeout(finish, timeout);
    });
  }

  /** Local voices for 'en' or 'zh', the most likely default first. */
  function voicesFor(lang, voices) {
    const want = lang === 'zh' ? ['zh-cn', 'zh-hans', 'zh-sg', 'zh-tw', 'zh-hk', 'zh'] : ['en-us', 'en-gb', 'en-au', 'en-ca', 'en-ie', 'en-in', 'en'];
    const norm = (v) => String(v.lang || '').toLowerCase().replace('_', '-');
    const rank = (v) => {
      const l = norm(v);
      const i = want.findIndex((w) => l === w || l.startsWith(w + '-'));
      return i < 0 ? 99 : i;
    };
    return (voices || [])
      .filter((v) => v && v.localService === true && norm(v).startsWith(lang))
      .sort((a, b) => rank(a) - rank(b) || (b.default ? 1 : 0) - (a.default ? 1 : 0) || String(a.name).localeCompare(String(b.name)));
  }

  /** The voice to read `lang` with: the one chosen in Settings if it is still there, else the first local one. */
  function pickVoice(lang, settings, voices) {
    const list = voicesFor(lang, voices);
    const uri = settings && (lang === 'zh' ? settings.speakVoiceZh : settings.speakVoiceEn);
    return (uri && list.find((v) => v.voiceURI === uri)) || list[0] || null;
  }

  function rateOf(settings) {
    const r = Number(settings && settings.speakRate);
    return RATES.includes(r) ? r : 1;
  }

  // ---- one reading at a time ----
  let current = null; // { onEnd }

  function finish(session) {
    if (current !== session) return;
    current = null;
    if (session.onEnd) session.onEnd();
  }

  function stop() {
    const s = current;
    current = null;
    const sp = synth();
    try {
      if (sp) sp.cancel();
    } catch (e) {}
    if (s && s.onEnd) s.onEnd();
  }

  /**
   * Read the given texts in order, each with a voice for its own language.
   * Returns { ok, missing }: ok is false when nothing could be read; missing lists languages with no local voice.
   */
  async function speak(texts, settings, hooks = {}) {
    stop();
    const sp = synth();
    const Utt = g.SpeechSynthesisUtterance;
    if (!sp || !Utt) return { ok: false, missing: [], unsupported: true };
    const voices = await localVoices();
    const parts = (Array.isArray(texts) ? texts : [texts]).map((t) => String(t || '').trim()).filter(Boolean);
    const missing = [];
    const queue = [];
    for (const text of parts) {
      const lang = langOf(text);
      const voice = pickVoice(lang, settings, voices);
      if (!voice) {
        if (!missing.includes(lang)) missing.push(lang);
        continue;
      }
      for (const piece of chunks(text)) queue.push({ piece, voice });
    }
    if (!queue.length) return { ok: false, missing, empty: !parts.length };
    const session = { onEnd: hooks.onEnd };
    current = session;
    const rate = rateOf(settings);
    try {
      if (sp.paused) sp.resume();
    } catch (e) {}
    queue.forEach(({ piece, voice }, i) => {
      const u = new Utt(piece);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = rate;
      u.onerror = (e) => {
        if (e && (e.error === 'interrupted' || e.error === 'canceled')) return;
        finish(session);
      };
      if (i === queue.length - 1) u.onend = () => finish(session);
      sp.speak(u);
    });
    if (hooks.onStart) hooks.onStart();
    return { ok: true, missing };
  }

  HN.speech = {
    RATES,
    langOf,
    chunks,
    localVoices,
    voicesFor,
    pickVoice,
    speak,
    stop,
    speaking: () => !!current,
    supported: () => !!(synth() && g.SpeechSynthesisUtterance),
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);

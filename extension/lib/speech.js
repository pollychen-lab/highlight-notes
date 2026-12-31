/* Highlight Notes · read aloud with the Web Speech API (speechSynthesis), which needs no extension permission.
 * Plain script on globalThis.HN, shared by the content script, the side panel and the options page.
 *
 * Voices that run on this computer (localService) are the default, so the text stays on the computer.
 * Online voices (in Chrome, Google's) are used only when the user turns them on in Settings: they send the
 * text being read to the voice's provider. With them off, every utterance gets an explicit local voice, because
 * an utterance without a voice could fall back to an online one; with no local voice, nothing is read.
 * If an online voice fails (for example with no internet), the rest is read with this computer's voices.
 */
(function (g) {
  'use strict';
  const HN = g.HN || (g.HN = {});

  const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
  // Chrome can stop a long utterance part way, above all with online voices, so read in sentence-sized pieces
  const MAX_CHUNK = 220;
  const MAX_CHUNK_ONLINE = 160;
  const KEEPALIVE_MS = 10000; // and nudge online voices before Chrome's ~15 s cut-off

  function synth() {
    return g.speechSynthesis || null;
  }
  const isLocal = (v) => !!v && v.localService === true;

  /** 'zh' when the text is mostly Chinese, otherwise 'en'. */
  function langOf(text) {
    const s = String(text || '');
    const han = (s.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
    const latin = (s.match(/[A-Za-z]/g) || []).length;
    return han > 0 && han * 4 >= latin ? 'zh' : 'en';
  }

  /** Split text into pieces of at most `max` characters, at sentence ends where possible. */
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

  /** Every voice Chrome lists, waiting briefly for the list to load. */
  function allVoices(timeout = 1500) {
    const sp = synth();
    if (!sp) return Promise.resolve([]);
    const now = sp.getVoices();
    if (now.length) return Promise.resolve(now.slice());
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        sp.removeEventListener && sp.removeEventListener('voiceschanged', finish);
        resolve(sp.getVoices().slice());
      };
      sp.addEventListener && sp.addEventListener('voiceschanged', finish);
      setTimeout(finish, timeout);
    });
  }
  const localVoices = (timeout) => allVoices(timeout).then((vs) => vs.filter(isLocal));

  /** Are online voices allowed right now? Only when the user turned them on and the browser is online. */
  function onlineAllowed(settings) {
    return !!(settings && settings.speakOnline) && !(g.navigator && g.navigator.onLine === false);
  }

  /** Voices for 'en' or 'zh': this computer's first (most likely default first), then online ones if allowed. */
  function voicesFor(lang, voices, opts = {}) {
    const want = lang === 'zh' ? ['zh-cn', 'zh-hans', 'zh-sg', 'zh-tw', 'zh-hk', 'zh'] : ['en-us', 'en-gb', 'en-au', 'en-ca', 'en-ie', 'en-in', 'en'];
    const norm = (v) => String(v.lang || '').toLowerCase().replace('_', '-');
    const rank = (v) => {
      const l = norm(v);
      const i = want.findIndex((w) => l === w || l.startsWith(w + '-'));
      return i < 0 ? 99 : i;
    };
    return (voices || [])
      .filter((v) => v && (isLocal(v) || opts.online) && norm(v).startsWith(lang))
      .sort(
        (a, b) =>
          (isLocal(b) ? 1 : 0) - (isLocal(a) ? 1 : 0) ||
          rank(a) - rank(b) ||
          (b.default ? 1 : 0) - (a.default ? 1 : 0) ||
          String(a.name).localeCompare(String(b.name))
      );
  }

  /** The voice to read `lang` with: the one chosen in Settings if it is allowed and still there, else the first in the list. */
  function pickVoice(lang, settings, voices) {
    const list = voicesFor(lang, voices, { online: onlineAllowed(settings) });
    const uri = settings && (lang === 'zh' ? settings.speakVoiceZh : settings.speakVoiceEn);
    return (uri && list.find((v) => v.voiceURI === uri)) || list[0] || null;
  }

  function rateOf(settings) {
    const r = Number(settings && settings.speakRate);
    return RATES.includes(r) ? r : 1;
  }

  // ---- one reading at a time ----
  let current = null; // { onEnd, onFallback, rate, keep, voices, utt }
  let requestId = 0; // invalidates voice-list lookups that are still pending

  function cleanup(session) {
    if (session.keep) clearInterval(session.keep);
    session.keep = null;
  }

  function finish(session) {
    if (current !== session) return;
    current = null;
    cleanup(session);
    if (session.onEnd) session.onEnd();
  }

  function stop() {
    requestId++;
    const s = current;
    current = null;
    if (s) cleanup(s);
    const sp = synth();
    try {
      if (sp) sp.cancel();
    } catch (e) {}
    if (s && s.onEnd) s.onEnd();
  }

  /** Read the pieces one after another, so a failing online voice can hand over to a local one. */
  function play(session, items, i) {
    if (current !== session) return;
    if (i >= items.length) return finish(session);
    const sp = synth();
    const it = items[i];
    const u = new g.SpeechSynthesisUtterance(it.piece);
    u.voice = it.voice;
    u.lang = it.voice.lang;
    u.rate = session.rate;
    let done = false;
    u.onend = () => {
      if (done) return;
      done = true;
      play(session, items, i + 1);
    };
    u.onerror = (e) => {
      if (done) return;
      done = true;
      if (current !== session) return;
      if (e && (e.error === 'interrupted' || e.error === 'canceled')) return;
      if (!isLocal(it.voice)) {
        // the online voice failed (for example, no internet): read the rest with this computer's voices
        const rest = items
          .slice(i)
          .map((x) => (isLocal(x.voice) ? x : Object.assign({}, x, { voice: voicesFor(x.lang, session.voices)[0] || null })))
          .filter((x) => x.voice);
        if (session.onFallback) session.onFallback();
        return play(session, rest, 0);
      }
      play(session, items, i + 1); // skip a piece the voice could not read
    };
    session.utt = u; // keep a reference, so the utterance isn't collected before it ends
    sp.speak(u);
  }

  /**
   * Read the given texts in order, each with a voice for its own language.
   * Returns { ok, missing, online }: ok is false when nothing could be read; missing lists languages with no usable voice.
   */
  async function speak(texts, settings, hooks = {}) {
    stop();
    const thisRequest = requestId;
    const sp = synth();
    if (!sp || !g.SpeechSynthesisUtterance) return { ok: false, missing: [], unsupported: true };
    const voices = await allVoices();
    if (thisRequest !== requestId) return { ok: false, missing: [], cancelled: true };
    const parts = (Array.isArray(texts) ? texts : [texts]).map((t) => String(t || '').trim()).filter(Boolean);
    const missing = [];
    const items = [];
    for (const text of parts) {
      const lang = langOf(text);
      const voice = pickVoice(lang, settings, voices);
      if (!voice) {
        if (!missing.includes(lang)) missing.push(lang);
        continue;
      }
      for (const piece of chunks(text, isLocal(voice) ? MAX_CHUNK : MAX_CHUNK_ONLINE)) items.push({ piece, voice, lang });
    }
    if (!items.length) return { ok: false, missing, empty: !parts.length };
    const session = { onEnd: hooks.onEnd, onFallback: hooks.onFallback, rate: rateOf(settings), voices, keep: null };
    current = session;
    try {
      if (sp.paused) sp.resume();
    } catch (e) {}
    const online = items.some((x) => !isLocal(x.voice));
    if (online) {
      session.keep = setInterval(() => {
        try {
          if (sp.speaking && !sp.paused) {
            sp.pause();
            sp.resume();
          }
        } catch (e) {}
      }, KEEPALIVE_MS);
    }
    play(session, items, 0);
    if (hooks.onStart) hooks.onStart();
    return { ok: true, missing, online };
  }

  HN.speech = {
    RATES,
    MAX_CHUNK_ONLINE,
    langOf,
    chunks,
    allVoices,
    localVoices,
    isLocal,
    onlineAllowed,
    voicesFor,
    pickVoice,
    speak,
    stop,
    speaking: () => !!current,
    supported: () => !!(synth() && g.SpeechSynthesisUtterance),
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);

/* Optional: let Claude add tags and a one-line summary to a note.
 * Only runs after the user turns it on in Settings and enters their own API key; otherwise nothing goes online.
 */
import { Anthropic, betaJSONSchemaOutputFormat } from './anthropic-sdk.js';

const t = (...a) => (globalThis.HN && globalThis.HN.t ? globalThis.HN.t(...a) : a[0]);

const SCHEMA = {
  type: 'object',
  properties: {
    tags: { type: 'array', items: { type: 'string' }, description: '2 to 4 short topic tags, in the language of the note' },
    summary: { type: 'string', description: 'One sentence summing up the note: at most 40 Chinese characters or 25 English words' },
  },
  required: ['tags', 'summary'],
  additionalProperties: false,
};

function client(apiKey) {
  // This runs inside the user's own browser extension; the key lives only in chrome.storage.local and goes straight to Anthropic.
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });
}

/**
 * @param {string} lang 'en' | 'zh_CN' — the interface language, used when the note's own language is unclear
 */
export async function aiOrganize(apiKey, model, note, lang) {
  const content = [
    `Page title: ${note.pageTitle || ''}`,
    `URL: ${note.url}`,
    note.type === 'ink' ? `Text circled with the pen: ${note.text || '(none)'}` : `Highlighted text: ${note.text}`,
    note.note ? `My note: ${note.note}` : '',
    (note.tags || []).length ? `Existing tags: ${note.tags.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const fallbackLang = lang === 'en' ? 'English' : 'Simplified Chinese';
  const response = await client(apiKey).beta.messages.parse({
    model: model || 'claude-opus-5-6',
    max_tokens: 2000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: betaJSONSchemaOutputFormat(SCHEMA) },
    system:
      'You help the user organise passages they highlighted while reading on the web. From the content given, produce topic tags that will help them find this note again later ' +
      '(specific subject words, not generic ones such as "note" or "article") and a one-sentence summary. Use only the content given. ' +
      `Write the tags and summary in the same language as the highlighted text; if that is unclear or mixed, use ${fallbackLang}.`,
    messages: [{ role: 'user', content }],
  });

  if (response.stop_reason === 'refusal') throw new Error(t('errRefusal'));
  if (response.stop_reason !== 'end_turn' || !response.parsed_output) {
    throw new Error(t('errNoResult', response.stop_reason));
  }
  const out = response.parsed_output;
  return {
    tags: (out.tags || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 4),
    summary: String(out.summary || '').trim(),
  };
}

/** Used by the Settings page to check that a key works */
export async function aiPing(apiKey, model, lang) {
  const sample =
    lang === 'en'
      ? { pageTitle: 'Test', text: 'Spaced repetition is a study method that schedules reviews around the forgetting curve.' }
      : { pageTitle: '测试', text: '间隔重复是一种利用遗忘曲线安排复习的学习方法。' };
  return aiOrganize(apiKey, model, Object.assign({ url: 'https://example.com', note: '' }, sample), lang);
}

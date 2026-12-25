/* Optional AI organisation. Calls only the provider and key selected by the user. */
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

const DEFAULT_MODELS = { anthropic: 'claude-opus-5-6', openai: 'gpt-6-luna' };

function client(apiKey) {
  // This runs inside the user's browser extension; the key stays in local browser storage.
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });
}

function noteContent(note) {
  return [
    `Page title: ${note.pageTitle || ''}`,
    `URL: ${note.url}`,
    note.type === 'ink' ? `Text circled with the pen: ${note.text || '(none)'}` : `Highlighted text: ${note.text}`,
    note.note ? `My note: ${note.note}` : '',
    (note.tags || []).length ? `Existing tags: ${note.tags.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function instructions(lang) {
  const fallbackLang = lang === 'en' ? 'English' : 'Simplified Chinese';
  return (
    'You help the user organise passages they highlighted while reading on the web. From the content given, produce topic tags that will help them find this note again later ' +
    '(specific subject words, not generic ones such as "note" or "article") and a one-sentence summary. Use only the content given. ' +
    `Write the tags and summary in the same language as the highlighted text; if that is unclear or mixed, use ${fallbackLang}.`
  );
}

function normalizeResult(out) {
  if (!out || !Array.isArray(out.tags) || typeof out.summary !== 'string') {
    throw new Error(t('errNoResult', 'invalid JSON result'));
  }
  return {
    tags: out.tags.map((x) => String(x).trim()).filter(Boolean).slice(0, 4),
    summary: out.summary.trim(),
  };
}

async function anthropicOrganize(apiKey, model, content, lang) {
  const response = await client(apiKey).beta.messages.parse({
    model: model || DEFAULT_MODELS.anthropic,
    max_tokens: 2000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: betaJSONSchemaOutputFormat(SCHEMA) },
    system: instructions(lang),
    messages: [{ role: 'user', content }],
  });

  if (response.stop_reason === 'refusal') throw new Error(t('errRefusal'));
  if (response.stop_reason !== 'end_turn' || !response.parsed_output) {
    throw new Error(t('errNoResult', response.stop_reason));
  }
  return normalizeResult(response.parsed_output);
}

async function openAiOrganize(apiKey, model, content, lang) {
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: model || DEFAULT_MODELS.openai,
      store: false,
      instructions: instructions(lang),
      input: content,
      max_output_tokens: 500,
      text: {
        format: {
          type: 'json_schema',
          name: 'note_organization',
          strict: true,
          schema: SCHEMA,
        },
      },
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error?.message || `OpenAI API request failed (${response.status})`);
  }
  const parts = (data.output || []).flatMap((item) => item.content || []);
  if (parts.some((part) => part.type === 'refusal')) throw new Error(t('errRefusal'));
  const text = parts.find((part) => part.type === 'output_text')?.text;
  if (!text) throw new Error(t('errNoResult', data.status || 'empty response'));
  try {
    return normalizeResult(JSON.parse(text));
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error(t('errNoResult', 'invalid JSON result'));
    throw error;
  }
}

/**
 * @param {string} provider 'anthropic' | 'openai'
 * @param {string} apiKey provider-specific key
 * @param {string} lang 'en' | 'zh_CN' — the interface language, used when the note's own language is unclear
 */
export async function aiOrganize(provider, apiKey, model, note, lang) {
  const content = noteContent(note);
  if (provider === 'openai') return openAiOrganize(apiKey, model, content, lang);
  if (provider !== 'anthropic') throw new Error(`Unsupported AI provider: ${provider}`);
  return anthropicOrganize(apiKey, model, content, lang);
}

/** Used by the Settings page to check that a provider key works */
export async function aiPing(provider, apiKey, model, lang) {
  const sample =
    lang === 'en'
      ? { pageTitle: 'Test', text: 'Spaced repetition is a study method that schedules reviews around the forgetting curve.' }
      : { pageTitle: '测试', text: '间隔重复是一种利用遗忘曲线安排复习的学习方法。' };
  return aiOrganize(provider, apiKey, model, Object.assign({ url: 'https://example.com', note: '' }, sample), lang);
}

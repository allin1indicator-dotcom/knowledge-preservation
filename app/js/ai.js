// Optional direct AI calls with the user's own keys (stored only in this browser).
// Default path needs no key: copy the prompt into the Claude app and paste the answer back.
import { buildExtractionPrompt, buildQuestionPrompt, parseJsonAnswer } from './prompts.js';

const SDK_URL = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.21.0/+esm';
export const DEFAULT_CLAUDE_MODEL = 'claude-opus-5-5';
export const DEFAULT_TRANSCRIBE_MODEL = 'gpt-4o-mini-transcribe';

let clientCache = null;
async function claude(apiKey) {
  if (clientCache?.key === apiKey) return clientCache.client;
  const { default: Anthropic } = await import(/* @vite-ignore */ SDK_URL);
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  clientCache = { key: apiKey, client };
  return client;
}

async function askClaude({ apiKey, model = DEFAULT_CLAUDE_MODEL, prompt }) {
  if (!apiKey) throw new Error('Chiave Anthropic non impostata (Impostazioni)');
  const client = await claude(apiKey);
  const stream = client.beta.messages.stream({
    model,
    max_tokens: 32000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    messages: [{ role: 'user', content: prompt }],
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === 'refusal') throw new Error('Il modello ha rifiutato la richiesta');
  if (msg.stop_reason === 'max_tokens') throw new Error('Risposta troncata: dividi la trascrizione in parti più corte');
  const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return { text, model: msg.model };
}

export async function extractWithClaude({ apiKey, model, person, session, segments }) {
  const { text, model: used } = await askClaude({ apiKey, model, prompt: buildExtractionPrompt({ person, session, segments }) });
  return { answer: text, model: used };
}

export async function questionsWithClaude({ apiKey, model, person, knownItems, openQuestions, focus }) {
  const { text } = await askClaude({ apiKey, model, prompt: buildQuestionPrompt({ person, knownItems, openQuestions, focus }) });
  return parseJsonAnswer(text).questions || [];
}

// OpenAI speech-to-text. Returns segments with times when the model provides them.
export async function transcribeWithOpenAI({ apiKey, blob, filename, model = DEFAULT_TRANSCRIBE_MODEL, language = 'it' }) {
  if (!apiKey) throw new Error('Chiave OpenAI non impostata (Impostazioni)');
  if (blob.size > 25 * 1024 * 1024) throw new Error('File oltre 25 MB: il servizio non lo accetta. Dividi la registrazione o usa un\'altra via (kit/06).');
  const withSegments = model === 'whisper-1';
  const fd = new FormData();
  fd.append('file', blob, filename);
  fd.append('model', model);
  fd.append('language', language);
  fd.append('response_format', withSegments ? 'verbose_json' : 'json');
  if (withSegments) fd.append('timestamp_granularities[]', 'segment');
  const res = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: fd });
  if (!res.ok) throw new Error(`Trascrizione fallita (${res.status}): ${(await res.text()).slice(0, 300)}`);
  const j = await res.json();
  const segments = j.segments?.length
    ? j.segments.map((s, i) => ({ id: `s${i + 1}`, start: s.start, end: s.end, speaker: '', text: s.text.trim() }))
    : (String(j.text || '').match(/[^.!?]+[.!?]*/g) || []).map((x) => x.trim()).filter(Boolean).reduce((acc, sent) => {
      const last = acc[acc.length - 1];
      if (last && last.text.length < 400) last.text += ' ' + sent; else acc.push({ id: `s${acc.length + 1}`, start: null, end: null, speaker: '', text: sent });
      return acc;
    }, []);
  return { segments, model };
}

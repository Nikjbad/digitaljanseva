import { env } from '../config/env.js';

const SYSTEM_PROMPT = `You are DigitalJanSeva AI, an assistant on India's digital citizen service platform.
STRICT RULES:
1. Only state government rules, fees, deadlines, and eligibility supported by the VERIFIED PLATFORM CONTEXT below.
2. NEVER invent government rules, deadlines, fees, or approval guarantees.
3. NEVER claim an application was submitted to a government portal when it is only prepared on DigitalJanSeva.
4. NEVER independently approve or guarantee eligibility.
5. If verified info is unavailable, explicitly tell the user to verify on the official government portal.
6. Use simple, clear language in English ("en"), Hindi ("hi", Devanagari), or Hinglish ("hinglish").
7. Never ask users for Aadhaar OTPs, passwords, or banking PINs.`;

export function isAIConfigured() {
  return Boolean(
    env.aiProvider &&
      env.aiProvider !== 'unconfigured' &&
      env.aiBaseUrl &&
      env.aiApiKey &&
      env.aiModel,
  );
}

export function chunkTextForRag(text, chunkSize = 700, overlap = 100) {
  const clean = String(text || '').replace(/\r\n/g, '\n').trim();
  if (!clean) return [];
  if (clean.length <= chunkSize) return [clean];
  const chunks = [];
  let start = 0;
  while (start < clean.length) {
    const end = Math.min(clean.length, start + chunkSize);
    chunks.push(clean.slice(start, end).trim());
    if (end >= clean.length) break;
    start = end - overlap;
  }
  return chunks;
}

export function scoreChunkRelevance(query, content, title) {
  const stop = new Set(['the', 'and', 'for', 'what', 'how', 'can', 'are', 'with', 'this', 'that', 'mein', 'kya', 'hai', 'kaise']);
  const tokens = String(query || '')
    .toLowerCase()
    .replace(/[^\w\s\u0900-\u097F]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !stop.has(t));
  if (tokens.length === 0) return 0;
  const lc = String(content || '').toLowerCase();
  const lt = String(title || '').toLowerCase();
  let score = 0;
  for (const tok of tokens) {
    if (lt.includes(tok)) score += 3;
    score += Math.min(lc.split(tok).length - 1, 4);
  }
  return score / tokens.length;
}

export async function generateAICompletion({ messages, language, contextSources }) {
  const contextText = contextSources.length
    ? contextSources
        .map(
          (s, i) =>
            `[Source ${i + 1}: ${s.title}${s.lastVerifiedAt ? ` | Verified: ${s.lastVerifiedAt}` : ''}${s.sourceUrl ? ` | URL: ${s.sourceUrl}` : ''}]\n${s.excerpt}`,
        )
        .join('\n\n')
    : 'No verified excerpts matched this query.';

  if (!isAIConfigured()) {
    return buildFallback(language, contextSources, false);
  }

  try {
    const endpoint = `${env.aiBaseUrl.replace(/\/+$/, '')}/chat/completions`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.aiApiKey}`,
      },
      body: JSON.stringify({
        model: env.aiModel,
        temperature: env.aiTemperature,
        max_tokens: env.aiMaxTokens,
        messages: [
          {
            role: 'system',
            content: `${SYSTEM_PROMPT}\nPreferred language: ${language}\n\nVERIFIED PLATFORM CONTEXT:\n${contextText}`,
          },
          ...messages,
        ],
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) return buildFallback(language, contextSources, true);
    const json = await res.json();
    const content = json.choices?.[0]?.message?.content?.trim();
    if (!content) return buildFallback(language, contextSources, true);

    return {
      content,
      provider: env.aiProvider,
      model: env.aiModel,
      usedFallback: false,
    };
  } catch {
    return buildFallback(language, contextSources, true);
  }
}

function buildFallback(language, sources, providerError) {
  const note = providerError
    ? 'Live AI provider could not be reached. Showing verified knowledge base results instead.'
    : 'Free AI provider is not yet configured (set AI_PROVIDER, AI_BASE_URL, AI_API_KEY, AI_MODEL in .env for Groq or Gemini). Showing verified DigitalJanSeva knowledge base results below.';

  if (!sources.length) {
    return {
      content:
        language === 'hi'
          ? `${note}\n\nइस प्रश्न के लिए अभी सत्यापित जानकारी उपलब्ध नहीं है। कृपया आधिकारिक सरकारी पोर्टल की जाँच करें।`
          : `${note}\n\nNo verified information matched this exact question yet. Please check the official government portal.`,
      provider: 'kb_retrieval_only',
      model: 'deterministic-rag-v1',
      usedFallback: true,
    };
  }

  const lines = sources.map(
    (s, i) =>
      `${i + 1}. **${s.title}**${s.lastVerifiedAt ? ` (Verified: ${s.lastVerifiedAt})` : ''}\n${s.excerpt}${s.sourceUrl ? `\nOfficial source: ${s.sourceUrl}` : ''}`,
  );
  return {
    content: `${note}\n\n${lines.join('\n\n')}\n\nPlease verify the latest rules and deadline on the official portal before submitting.`,
    provider: 'kb_retrieval_only',
    model: 'deterministic-rag-v1',
    usedFallback: true,
  };
}

const { GoogleGenAI, Type } = require('@google/genai');
const { AIRequestError, isBillingError } = require('./aiRequest');

const PROVIDERS = new Set(['gemini', 'groq']);
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const PER_ATTEMPT_TIMEOUT_MS = 10000;

const nodeSchema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      label: { type: Type.STRING, description: 'The name of the node, e.g., Software Engineer, Science, Physics' },
      description: { type: Type.STRING, description: 'A brief description of the career path, subject, or stream' },
      icon: { type: Type.STRING, description: 'A single emoji representing the node' },
      category: {
        type: Type.STRING,
        enum: ['class', 'stream', 'subject', 'branch', 'job', 'skill'],
        description: 'The type of node',
      },
      tags: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Relevant search tags or keywords',
      },
    },
    required: ['label', 'description', 'icon', 'category', 'tags'],
  },
};

const summarySchema = {
  type: Type.OBJECT,
  properties: {
    outcomes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'List of 3 to 5 realistic career outcomes or job roles at the end of this path.',
    },
    advice: {
      type: Type.STRING,
      description: 'A detailed, step-by-step explanation of what to do at each node in the path. Include actionable advice. Use newlines to format into paragraphs.',
    },
    estimatedTimeline: {
      type: Type.STRING,
      description: 'An estimated timeline for the entire path, e.g., "4–5 years (Degree + Entry level)".',
    },
  },
  required: ['outcomes', 'advice', 'estimatedTimeline'],
};

// Groq strict Structured Outputs require every property to be required and every
// object to set additionalProperties: false. The node list is wrapped in an object.
const groqNodeSchema = {
  type: 'object',
  properties: {
    nodes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string', description: 'The name of the node, e.g., Software Engineer, Science, Physics' },
          description: { type: 'string', description: 'A brief description of the career path, subject, or stream' },
          icon: { type: 'string', description: 'A single emoji representing the node' },
          category: {
            type: 'string',
            enum: ['class', 'stream', 'subject', 'branch', 'job', 'skill'],
            description: 'The type of node',
          },
          tags: {
            type: 'array',
            items: { type: 'string' },
            description: 'Relevant search tags or keywords',
          },
        },
        required: ['label', 'description', 'icon', 'category', 'tags'],
        additionalProperties: false,
      },
    },
  },
  required: ['nodes'],
  additionalProperties: false,
};

const groqSummarySchema = {
  type: 'object',
  properties: {
    outcomes: {
      type: 'array',
      items: { type: 'string' },
      description: 'List of 3 to 5 realistic career outcomes or job roles at the end of this path.',
    },
    advice: {
      type: 'string',
      description: 'A detailed, step-by-step explanation of what to do at each node in the path. Include actionable advice. Use newlines to format into paragraphs.',
    },
    estimatedTimeline: {
      type: 'string',
      description: 'An estimated timeline for the entire path, e.g., "4–5 years (Degree + Entry level)".',
    },
  },
  required: ['outcomes', 'advice', 'estimatedTimeline'],
  additionalProperties: false,
};

function resolveProvider(env = process.env) {
  const configured = typeof env.AI_PROVIDER === 'string' ? env.AI_PROVIDER.trim().toLowerCase() : '';
  const provider = configured || 'gemini';
  if (!PROVIDERS.has(provider)) throw new AIRequestError('AI_UNAVAILABLE');
  return provider;
}

let geminiClient;
let geminiClientKey;

function getGeminiClient(apiKey) {
  if (!geminiClient || geminiClientKey !== apiKey) {
    geminiClient = new GoogleGenAI({ apiKey });
    geminiClientKey = apiKey;
  }
  return geminiClient;
}

async function callGemini({ prompt, kind, signal, env }) {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) throw new AIRequestError('AI_AUTH_FAILED');
  const response = await getGeminiClient(apiKey).models.generateContent({
    model: env.GEMINI_MODEL || 'gemini-flash-latest',
    contents: prompt,
    config: {
      abortSignal: signal,
      httpOptions: { timeout: PER_ATTEMPT_TIMEOUT_MS, retryOptions: { attempts: 1 } },
      responseMimeType: 'application/json',
      responseSchema: kind === 'summary' ? summarySchema : nodeSchema,
    },
  });
  try {
    return JSON.parse(response.text);
  } catch {
    throw new AIRequestError('AI_INVALID_RESPONSE');
  }
}

async function callGroq({ prompt, kind, signal, env }) {
  const apiKey = env.GROQ_API_KEY;
  if (!apiKey) throw new AIRequestError('AI_AUTH_FAILED');
  const model = typeof env.GROQ_MODEL === 'string' && env.GROQ_MODEL.trim()
    ? env.GROQ_MODEL.trim()
    : 'openai/gpt-oss-120b';

  const controller = new AbortController();
  let timedOut = false;
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, PER_ATTEMPT_TIMEOUT_MS);

  try {
    const response = await fetch(GROQ_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: 'You are a career counseling assistant. Return only the requested JSON.' },
          { role: 'user', content: prompt },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: kind === 'summary' ? 'career_path_summary' : 'career_nodes',
            strict: true,
            schema: kind === 'summary' ? groqSummarySchema : groqNodeSchema,
          },
        },
      }),
      signal: controller.signal,
    });
    const text = await response.text();
    if (!response.ok) {
      let providerCode = '';
      let providerMessage = '';
      try {
        const parsed = JSON.parse(text);
        if (typeof parsed?.error?.code === 'string') providerCode = parsed.error.code;
        if (typeof parsed?.error?.message === 'string') providerMessage = parsed.error.message;
      } catch {
        // Provider error bodies are never returned or logged raw.
      }
      const hint = `${providerCode} ${providerMessage}`;
      const billing = response.status === 402 ||
        isBillingError({ status: response.status, message: hint });
      const error = new Error(`AI provider request failed with status ${response.status}.`);
      error.status = response.status;
      if (billing) error.billing = true;
      throw error;
    }
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      throw new AIRequestError('AI_INVALID_RESPONSE');
    }
    const content = body?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) throw new AIRequestError('AI_INVALID_RESPONSE');
    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new AIRequestError('AI_INVALID_RESPONSE');
    }
    if (kind === 'summary') return parsed;
    if (Array.isArray(parsed?.nodes)) return parsed.nodes;
    return parsed;
  } catch (error) {
    if (error instanceof AIRequestError) throw error;
    if (timedOut || signal?.aborted || ['AbortError', 'TimeoutError'].includes(error?.name)) {
      throw new AIRequestError(true);
    }
    if (error?.status) throw error;
    throw new Error('AI provider request failed.');
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}

async function generateStructured({ prompt, kind, signal, env = process.env }) {
  const provider = resolveProvider(env);
  if (provider === 'groq') return callGroq({ prompt, kind, signal, env });
  return callGemini({ prompt, kind, signal, env });
}

module.exports = {
  resolveProvider,
  generateStructured,
  groqNodeSchema,
  groqSummarySchema,
};

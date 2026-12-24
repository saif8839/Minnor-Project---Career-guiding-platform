const { GoogleGenAI, Type } = require('@google/genai');
const { AIRequestError, isBillingError } = require('./aiRequest');

const PROVIDERS = new Set(['gemini', 'groq']);
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const SHORT_ATTEMPT_TIMEOUT_MS = 10000;
const LONG_FORM_ATTEMPT_TIMEOUT_MS = 25000;

function providerTimeout(kind) {
  return kind === 'summary' || kind === 'translation'
    ? LONG_FORM_ATTEMPT_TIMEOUT_MS
    : SHORT_ATTEMPT_TIMEOUT_MS;
}

// Diagnostics are structural metadata only: never provider text or content.
function invalidResponse(stage, detail = {}) {
  const error = new AIRequestError('AI_INVALID_RESPONSE');
  error.diagnostics = { stage, ...detail };
  return error;
}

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

// One language-neutral spec feeds both providers so Gemini and Groq never drift.
const summarySpec = {
  type: 'object',
  properties: {
    essentialSkills: {
      type: 'object',
      properties: {
        technicalSkills: {
          type: 'array', items: { type: 'string' },
          description: 'Technical skills relevant to the selected path.',
        },
        transferableSkills: {
          type: 'array', items: { type: 'string' },
          description: 'Transferable skills such as communication, analysis and teamwork.',
        },
        learningPriorities: {
          type: 'array', items: { type: 'string' },
          description: 'Learning priorities appropriate to the selected path.',
        },
      },
      required: ['technicalSkills', 'transferableSkills', 'learningPriorities'],
    },
    roadmap: {
      type: 'array',
      description: 'Ordered educational and practical milestones for the selected path.',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short milestone title.' },
          stage: { type: 'string', description: 'Stage such as foundation, education, practical experience or career entry.' },
          milestones: {
            type: 'array', items: { type: 'string' },
            description: 'Ordered actions or milestones for this stage.',
          },
          institutions: {
            type: 'array', items: { type: 'string' },
            description: 'Institution or programme types such as public university or community college. Name a specific institution only when reliably known; never invent names, admission cutoffs, fees, rankings or official requirements.',
          },
          entranceExams: {
            type: 'array', items: { type: 'string' },
            description: 'Entrance exam names only when reliably known. Otherwise describe what must be verified with official admissions sources.',
          },
          eligibility: {
            type: 'array', items: { type: 'string' },
            description: 'Eligibility criteria only when reliably known. Otherwise state that official verification is required.',
          },
          qualifications: {
            type: 'array', items: { type: 'string' },
            description: 'Recognised qualifications or prerequisites only when reliably known. Otherwise state that verification is required.',
          },
          verificationNotes: {
            type: 'array', items: { type: 'string' },
            description: 'Specific details the reader must verify with official sources.',
          },
        },
        required: ['title', 'stage', 'milestones', 'institutions', 'entranceExams', 'eligibility', 'qualifications', 'verificationNotes'],
      },
    },
    careerSummary: {
      type: 'object',
      properties: {
        overview: { type: 'string', description: 'Concise explanation of the selected career pathway.' },
        nextActions: {
          type: 'array', items: { type: 'string' },
          description: 'Practical next actions the reader can take.',
        },
        alternativeDirections: {
          type: 'array', items: { type: 'string' },
          description: 'Alternative directions where relevant.',
        },
      },
      required: ['overview', 'nextActions', 'alternativeDirections'],
    },
    estimatedTimeline: {
      type: 'string',
      description: 'An estimated timeline for the entire path, e.g., "4–5 years (Degree + entry level)".',
    },
  },
  required: ['essentialSkills', 'roadmap', 'careerSummary', 'estimatedTimeline'],
};

const skillDiscoverySpec = {
  type: 'object',
  properties: {
    storedMatches: {
      type: 'array',
      description: 'Up to 5 supplied stored jobs that fit the selected skills.',
      items: {
        type: 'object',
        properties: {
          jobId: { type: 'string', description: 'Exact ID of one supplied stored job candidate.' },
          reasons: {
            type: 'array', items: { type: 'string' },
            description: 'One to three reasons based on skill fit and gaps.',
          },
        },
        required: ['jobId', 'reasons'],
      },
    },
    newCareers: {
      type: 'array',
      description: 'Up to 3 new career ideas not already present in the supplied stored jobs.',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Career title.' },
          summary: { type: 'string', description: 'Short explanation of the career.' },
          matchingSkills: {
            type: 'array', items: { type: 'string' },
            description: 'Only labels from the selected skills list.',
          },
          additionalSkills: {
            type: 'array', items: { type: 'string' },
            description: 'Skills to explore, not confirmed professional requirements.',
          },
          reasons: {
            type: 'array', items: { type: 'string' },
            description: 'One to three reasons for the suggestion.',
          },
        },
        required: ['title', 'summary', 'matchingSkills', 'additionalSkills', 'reasons'],
      },
    },
  },
  required: ['storedMatches', 'newCareers'],
};

const translationSpec = {
  type: 'object',
  properties: {
    translations: {
      type: 'array',
      description: 'One translated string for every supplied string, in the same order.',
      items: { type: 'string' },
    },
  },
  required: ['translations'],
};

function geminiSchema(spec) {
  if (spec.type === 'array') {
    return { type: Type.ARRAY, items: geminiSchema(spec.items), ...(spec.description && { description: spec.description }) };
  }
  if (spec.type === 'object') {
    return {
      type: Type.OBJECT,
      properties: Object.fromEntries(Object.entries(spec.properties).map(([name, value]) => [name, geminiSchema(value)])),
      required: spec.required,
      ...(spec.description && { description: spec.description }),
    };
  }
  return { type: Type.STRING, ...(spec.description && { description: spec.description }) };
}

function groqSchema(spec) {
  if (spec.type === 'array') {
    return { type: 'array', items: groqSchema(spec.items), ...(spec.description && { description: spec.description }) };
  }
  if (spec.type === 'object') {
    return {
      type: 'object',
      properties: Object.fromEntries(Object.entries(spec.properties).map(([name, value]) => [name, groqSchema(value)])),
      required: spec.required,
      additionalProperties: false,
      ...(spec.description && { description: spec.description }),
    };
  }
  return { type: 'string', ...(spec.description && { description: spec.description }) };
}

const summarySchema = geminiSchema(summarySpec);
const skillDiscoverySchema = geminiSchema(skillDiscoverySpec);
const translationSchema = geminiSchema(translationSpec);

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

const groqSummarySchema = groqSchema(summarySpec);
const groqSkillDiscoverySchema = groqSchema(skillDiscoverySpec);
const groqTranslationSchema = groqSchema(translationSpec);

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

async function callGemini({ system, user, kind, signal, env }) {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) throw new AIRequestError('AI_AUTH_FAILED');
  const response = await getGeminiClient(apiKey).models.generateContent({
    model: env.GEMINI_MODEL || 'gemini-flash-latest',
    // Provider-level role separation: instructions stay in systemInstruction,
    // untrusted stored/user data stays in contents.
    contents: user,
    config: {
      abortSignal: signal,
      systemInstruction: system,
      httpOptions: { timeout: providerTimeout(kind), retryOptions: { attempts: 1 } },
      responseMimeType: 'application/json',
      responseSchema: kind === 'summary' ? summarySchema
        : kind === 'translation' ? translationSchema
          : kind === 'skillDiscovery' ? skillDiscoverySchema : nodeSchema,
    },
  });
  try {
    return JSON.parse(response.text);
  } catch {
    throw invalidResponse('json_parse', {
      provider: 'gemini',
      textLength: typeof response.text === 'string' ? response.text.length : null,
    });
  }
}

async function callGroq({ system, user, kind, signal, env }) {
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
  }, providerTimeout(kind));

  try {
    const response = await fetch(GROQ_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        ...(kind === 'translation' && { max_completion_tokens: 8192 }),
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: kind === 'summary' ? 'career_path_summary'
              : kind === 'translation' ? 'career_path_translation'
                : kind === 'skillDiscovery' ? 'skill_discovery' : 'career_nodes',
            strict: true,
            schema: kind === 'summary' ? groqSummarySchema
              : kind === 'translation' ? groqTranslationSchema
                : kind === 'skillDiscovery' ? groqSkillDiscoverySchema : groqNodeSchema,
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
      throw invalidResponse('provider_body_parse', { provider: 'groq', bodyLength: text.length });
    }
    const content = body?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      throw invalidResponse('empty_content', {
        provider: 'groq',
        finishReason: body?.choices?.[0]?.finish_reason ?? null,
      });
    }
    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw invalidResponse('json_parse', {
        provider: 'groq',
        contentLength: content.length,
        finishReason: body?.choices?.[0]?.finish_reason ?? null,
        completionTokens: body?.usage?.completion_tokens ?? null,
      });
    }
    if (kind === 'summary' || kind === 'translation' || kind === 'skillDiscovery') return parsed;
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

const DEFAULT_SYSTEM = 'You are a career counseling assistant. Return only the requested JSON.';

async function generateStructured({ system, user, prompt, kind, signal, env = process.env }) {
  const provider = resolveProvider(env);
  const safeSystem = typeof system === 'string' && system.trim() ? system : DEFAULT_SYSTEM;
  const safeUser = typeof user === 'string' ? user : String(prompt ?? '');
  if (provider === 'groq') return callGroq({ system: safeSystem, user: safeUser, kind, signal, env });
  return callGemini({ system: safeSystem, user: safeUser, kind, signal, env });
}

module.exports = {
  resolveProvider,
  generateStructured,
  providerTimeout,
  groqNodeSchema,
  groqSummarySchema,
  groqSkillDiscoverySchema,
  groqTranslationSchema,
};

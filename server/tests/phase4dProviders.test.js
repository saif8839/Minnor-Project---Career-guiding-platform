const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { getDatabaseUri } = require('../config/database');
const { requestAI, AIRequestError, AI_REQUEST_DEADLINE_MS } = require('../utils/aiRequest');
const { validateSuggestions, validateReport } = require('../utils/aiOutput');

const realFetch = global.fetch;

// Replace the provider SDK and fetch before loading the adapter: no real network calls.
const genai = require('@google/genai');
let geminiOptions;
let geminiCalls = [];
let geminiHandler = async () => { throw new Error('unconfigured Gemini call'); };
genai.GoogleGenAI = class FakeGoogleGenAI {
  constructor(options) {
    geminiOptions = options;
    this.models = {
      generateContent: async (request) => {
        geminiCalls.push(request);
        return geminiHandler(request);
      },
    };
  }
};

const { resolveProvider, generateStructured, providerTimeout } = require('../utils/aiProvider');
const ai = require('../utils/ai');
const { createApp } = require('../app');
const Node = require('../models/Node');
const Summary = require('../models/Summary');

const GROQ_SECRET = 'test-groq-key-sentinel-123';
const GEMINI_SECRET = 'test-gemini-key-sentinel-456';
const RAW_SENTINEL = 'raw-provider-body-sentinel';

let fetchCalls = [];
let groqHandler = async () => { throw new Error('unconfigured Groq call'); };

function groqReply(content, status = 200) {
  const body = {
    choices: [{
      message: {
        content: typeof content === 'string' ? content : JSON.stringify(content),
      },
    }],
  };
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  };
}

function groqFailure(status, error = {}) {
  return {
    ok: false,
    status,
    text: async () => JSON.stringify({ error }),
  };
}

function requestBody(call) {
  return JSON.parse(call.options.body);
}

const nodeSuggestion = (overrides = {}) => ({
  label: 'Sustainable Fashion Designer',
  category: 'job',
  description: 'Design ethical and sustainable clothing.',
  icon: '👗',
  tags: ['fashion', 'design'],
  ...overrides,
});

const summaryReply = (overrides = {}) => ({
  essentialSkills: {
    technicalSkills: ['Sustainable materials', 'Pattern making'],
    transferableSkills: ['Visual communication', 'Research'],
    learningPriorities: ['Build a design portfolio', 'Study circular production'],
  },
  roadmap: [{
    title: 'Design foundation',
    stage: 'Education',
    milestones: ['Complete a design foundation programme.'],
    institutions: ['Public university', 'Community college'],
    entranceExams: ['Verify current entrance requirements with each institution.'],
    eligibility: ['Confirm eligibility with official admissions sources.'],
    qualifications: ['Verify recognised programme qualifications.'],
    verificationNotes: ['Verify fees, cutoffs and deadlines before applying.'],
  }],
  careerSummary: {
    overview: 'Build a strong design portfolio.\n\nStudy sustainable materials and production.',
    nextActions: ['Create a portfolio project.', 'Speak with a practitioner.'],
    alternativeDirections: ['Textile innovation lead', 'Circular design consultant'],
  },
  estimatedTimeline: '3–4 years (Degree + portfolio)',
  ...overrides,
});

process.env.JWT_SECRET = process.env.JWT_SECRET || 'isolated-phase4d-jwt-secret';

let mongo;
let server;
let base;
let app;

before(async () => {
  mongo = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  const testUri = getDatabaseUri({ NODE_ENV: 'test' }, { testUri: mongo.getUri('phase4d_test') });
  await mongoose.connect(testUri);
  await Promise.all([Node.init(), Summary.init()]);
  app = createApp({ NODE_ENV: 'test', AI_RATE_LIMIT: '1000' });
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  global.fetch = realFetch;
  if (server) await new Promise(resolve => server.close(resolve));
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

beforeEach(async () => {
  await Node.deleteMany({});
  await Summary.deleteMany({});
  process.env.AI_PROVIDER = 'groq';
  process.env.GROQ_API_KEY = GROQ_SECRET;
  process.env.GROQ_MODEL = 'openai/gpt-oss-120b';
  process.env.GEMINI_API_KEY = GEMINI_SECRET;
  delete process.env.GEMINI_MODEL;
  fetchCalls = [];
  geminiCalls = [];
  geminiOptions = undefined;
  geminiHandler = async () => { throw new Error('unconfigured Gemini call'); };
  groqHandler = async () => { throw new Error('unconfigured Groq call'); };
  global.fetch = async (url, options) => {
    fetchCalls.push({ url, options });
    return groqHandler(url, options);
  };
});

async function post(path, body, headers = {}) {
  const response = await realFetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
}

async function get(path, headers = {}) {
  const response = await realFetch(base + path, { headers });
  const text = await response.text();
  return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
}

test('provider resolution uses only the configured provider and defaults to Gemini', () => {
  assert.equal(resolveProvider({}), 'gemini');
  assert.equal(resolveProvider({ AI_PROVIDER: '  GROQ  ' }), 'groq');
  assert.equal(resolveProvider({ AI_PROVIDER: 'gemini' }), 'gemini');
  assert.throws(() => resolveProvider({ AI_PROVIDER: 'openai' }), { code: 'AI_UNAVAILABLE' });
});

test('Groq is used when configured, with strict structured outputs and no Gemini fallback', async () => {
  groqHandler = async () => groqReply({ nodes: [nodeSuggestion()] });
  const nodes = await ai.generateSearchNodes('sustainable fashion');
  assert.deepEqual(nodes, [nodeSuggestion()]);
  assert.equal(fetchCalls.length, 1);
  assert.equal(geminiCalls.length, 0);
  const call = fetchCalls[0];
  assert.equal(call.url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(call.options.method, 'POST');
  assert.equal(call.options.headers.Authorization, `Bearer ${GROQ_SECRET}`);
  assert.equal(call.options.headers['Content-Type'], 'application/json');
  const body = requestBody(call);
  assert.equal(body.model, 'openai/gpt-oss-120b');
  assert.equal(body.messages[0].role, 'system');
  assert.match(body.messages[1].content, /sustainable fashion/);
  assert.equal(body.response_format.type, 'json_schema');
  assert.equal(body.response_format.json_schema.name, 'career_nodes');
  assert.equal(body.response_format.json_schema.strict, true);
  assert.deepEqual(body.response_format.json_schema.schema.required, ['nodes']);
  assert.equal(body.response_format.json_schema.schema.additionalProperties, false);
  assert.equal(body.response_format.json_schema.schema.properties.nodes.items.additionalProperties, false);
  assert.deepEqual(
    body.response_format.json_schema.schema.properties.nodes.items.properties.category.enum,
    ['class', 'stream', 'subject', 'branch', 'job', 'skill'],
  );

  process.env.GROQ_MODEL = 'custom-groq-model';
  groqHandler = async () => groqReply(summaryReply());
  const report = await ai.generatePathSummary([
    { category: 'job', label: 'Designer', description: 'Design work' },
  ]);
  assert.deepEqual(report, summaryReply());
  const summaryBody = requestBody(fetchCalls[1]);
  assert.equal(summaryBody.model, 'custom-groq-model');
  assert.equal(summaryBody.response_format.json_schema.name, 'career_path_summary');
  assert.equal(summaryBody.response_format.json_schema.strict, true);
  assert.deepEqual(summaryBody.response_format.json_schema.schema.required, [
    'essentialSkills', 'roadmap', 'careerSummary', 'estimatedTimeline',
  ]);
  assert.equal(summaryBody.response_format.json_schema.schema.additionalProperties, false);
  assert.deepEqual(
    summaryBody.response_format.json_schema.schema.properties.essentialSkills.required,
    ['technicalSkills', 'transferableSkills', 'learningPriorities'],
  );
  assert.equal(
    summaryBody.response_format.json_schema.schema.properties.roadmap.items.additionalProperties,
    false,
  );
  assert.deepEqual(
    summaryBody.response_format.json_schema.schema.properties.careerSummary.required,
    ['overview', 'nextActions', 'alternativeDirections'],
  );

  groqHandler = async () => groqReply({ storedMatches: [], newCareers: [] });
  await ai.generateSkillCareers(
    [{ _id: 'a'.repeat(24), label: 'React', category: 'skill' }],
    [{ _id: 'b'.repeat(24), label: 'Software Engineer', description: 'Build apps', skills: [{ _id: 'c'.repeat(24), label: 'React' }] }],
  );
  const discoveryBody = requestBody(fetchCalls[2]);
  assert.equal(discoveryBody.response_format.json_schema.name, 'skill_discovery');
  assert.equal(discoveryBody.response_format.json_schema.strict, true);
  assert.deepEqual(discoveryBody.response_format.json_schema.schema.required, ['storedMatches', 'newCareers']);
  assert.equal(discoveryBody.response_format.json_schema.schema.additionalProperties, false);
  assert.equal(discoveryBody.response_format.json_schema.schema.properties.newCareers.items.additionalProperties, false);

  groqHandler = async () => groqReply({ translations: [{ id: '0', text: 'हिन्दी' }] });
  await ai.generateReportTranslation({
    essentialSkills: { technicalSkills: ['React'], transferableSkills: [], learningPriorities: [] },
    roadmap: [],
    careerSummary: { overview: 'Study.', nextActions: [], alternativeDirections: [] },
    estimatedTimeline: '1 year',
  }, 'hi');
  const translationBody = requestBody(fetchCalls[3]);
  assert.equal(translationBody.response_format.json_schema.name, 'career_path_translation');
  assert.equal(translationBody.response_format.json_schema.strict, true);
  assert.deepEqual(translationBody.response_format.json_schema.schema.required, ['translations']);
  assert.equal(translationBody.response_format.json_schema.schema.additionalProperties, false);
  assert.equal(translationBody.response_format.json_schema.schema.properties.translations.items.type, 'string');
  assert.equal(translationBody.max_completion_tokens, 8192);
  assert.equal(geminiCalls.length, 0);
});

test('Gemini remains available when explicitly configured and does not call Groq', async () => {
  process.env.AI_PROVIDER = 'gemini';
  geminiHandler = async () => ({ text: JSON.stringify([nodeSuggestion()]) });
  const nodes = await ai.generateSearchNodes('design');
  assert.deepEqual(nodes, [nodeSuggestion()]);
  assert.equal(fetchCalls.length, 0);
  assert.equal(geminiCalls.length, 1);
  assert.equal(geminiOptions.apiKey, GEMINI_SECRET);
  assert.equal(geminiCalls[0].model, 'gemini-flash-latest');
  assert.equal(geminiCalls[0].config.responseMimeType, 'application/json');
  assert.equal(geminiCalls[0].config.httpOptions.timeout, 10000);
  assert.equal(geminiCalls[0].config.httpOptions.retryOptions.attempts, 1);

  process.env.GEMINI_MODEL = 'gemini-custom';
  geminiHandler = async () => ({ text: JSON.stringify(summaryReply()) });
  const report = await ai.generatePathSummary([
    { category: 'job', label: 'Designer', description: 'Design work' },
  ]);
  assert.deepEqual(report, summaryReply());
  assert.equal(geminiCalls[1].model, 'gemini-custom');
});

test('provider timeouts are operation-specific and fit inside the backend deadline', () => {
  for (const kind of ['search', 'expansion', 'skillDiscovery']) assert.equal(providerTimeout(kind), 10000);
  for (const kind of ['summary', 'translation']) assert.equal(providerTimeout(kind), 25000);
  assert.ok(providerTimeout('translation') < AI_REQUEST_DEADLINE_MS);
});

test('an unsupported provider or missing configured key never falls back to another provider', async () => {
  process.env.AI_PROVIDER = 'openai';
  await assert.rejects(ai.generateSearchNodes('design'), { code: 'AI_UNAVAILABLE' });
  assert.equal(fetchCalls.length, 0);
  assert.equal(geminiCalls.length, 0);

  process.env.AI_PROVIDER = 'groq';
  delete process.env.GROQ_API_KEY;
  await assert.rejects(ai.generateSearchNodes('design'), { code: 'AI_AUTH_FAILED' });
  assert.equal(fetchCalls.length, 0);
  assert.equal(geminiCalls.length, 0);
});

test('invalid Groq responses are rejected as AI_INVALID_RESPONSE without retrying', async () => {
  const invalidCases = [
    () => groqReply('{not json'),
    () => groqReply(''),
    () => ({ ok: true, status: 200, text: async () => 'not-json' }),
    () => ({ ok: true, status: 200, text: async () => JSON.stringify({}) }),
  ];
  for (const reply of invalidCases) {
    fetchCalls = [];
    groqHandler = reply;
    await assert.rejects(ai.generateSearchNodes('design'), error => {
      assert.equal(error.code, 'AI_INVALID_RESPONSE');
      assert.ok(error.diagnostics?.stage);
      assert.equal(JSON.stringify(error.diagnostics).includes('not json'), false);
      return true;
    });
    assert.equal(fetchCalls.length, 1);
  }

  // A valid JSON response that violates the shared schema is rejected by output validation.
  fetchCalls = [];
  groqHandler = () => groqReply({ nodes: [{ label: 'Missing fields' }] });
  const value = await ai.generateSearchNodes('design');
  assert.deepEqual(value, [{ label: 'Missing fields' }]);
  assert.throws(() => validateSuggestions(value), { code: 'AI_INVALID_RESPONSE' });
  assert.equal(fetchCalls.length, 1);

  groqHandler = async () => groqReply({ essentialSkills: {}, roadmap: [], careerSummary: {}, estimatedTimeline: 'y' });
  const report = await ai.generatePathSummary([
    { category: 'job', label: 'Designer', description: 'Design work' },
  ]);
  assert.throws(() => validateReport(report), { code: 'AI_INVALID_RESPONSE' });
});

test('Groq failures classify auth, billing, rate limits, timeouts and unavailability', async () => {
  let calls = 0;
  groqHandler = async () => { calls++; return groqFailure(401, { message: `bad key ${GROQ_SECRET}` }); };
  await assert.rejects(ai.generateSearchNodes('design'), { code: 'AI_AUTH_FAILED' });
  assert.equal(calls, 1);

  calls = 0;
  groqHandler = async () => { calls++; return groqFailure(402, { message: `payment required ${RAW_SENTINEL}` }); };
  await assert.rejects(ai.generateSearchNodes('design'), { code: 'AI_BILLING_REQUIRED' });
  assert.equal(calls, 1);

  calls = 0;
  groqHandler = async () => {
    calls++;
    return groqFailure(403, { code: 'billing_not_active', message: `billing required ${RAW_SENTINEL}` });
  };
  await assert.rejects(ai.generateSearchNodes('design'), { code: 'AI_BILLING_REQUIRED' });
  assert.equal(calls, 1);

  calls = 0;
  groqHandler = async () => { calls++; return groqFailure(403, { message: `forbidden ${RAW_SENTINEL}` }); };
  await assert.rejects(ai.generateSearchNodes('design'), { code: 'AI_AUTH_FAILED' });
  assert.equal(calls, 1);

  for (const [status, code] of [[429, 'AI_RATE_LIMITED'], [503, 'AI_UNAVAILABLE']]) {
    calls = 0;
    groqHandler = async () => { calls++; return groqFailure(status, { message: RAW_SENTINEL }); };
    await assert.rejects(
      requestAI(signal => generateStructured({
        prompt: 'design', kind: 'search', signal, env: process.env,
      }), { retryDelayMs: 1 }),
      { code },
    );
    assert.equal(calls, 3, `status ${status}`);
  }

  calls = 0;
  groqHandler = async () => { calls++; return groqFailure(408, { message: RAW_SENTINEL }); };
  await assert.rejects(ai.generateSearchNodes('design'), { code: 'AI_TIMEOUT' });
  assert.equal(calls, 1);

  calls = 0;
  groqHandler = async () => { calls++; throw new TypeError('network down'); };
  await assert.rejects(ai.generateSearchNodes('design'), { code: 'AI_UNAVAILABLE' });
  assert.equal(calls, 1);

  let aborted = false;
  groqHandler = (url, options) => new Promise((resolve, reject) => {
    options.signal.addEventListener('abort', () => {
      aborted = true;
      reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    });
  });
  await assert.rejects(
    requestAI(signal => generateStructured({
      prompt: 'design', kind: 'search', signal, env: process.env,
    }), { timeoutMs: 20 }),
    { code: 'AI_TIMEOUT' },
  );
  assert.equal(aborted, true);
});

test('Gemini billing restrictions are distinguished from invalid credentials', async () => {
  process.env.AI_PROVIDER = 'gemini';
  geminiHandler = async () => {
    throw Object.assign(
      new Error('The Gemini API free tier is not available for this project. Please set up billing to upgrade to the paid tier.'),
      { status: 403 },
    );
  };
  await assert.rejects(ai.generateSearchNodes('design'), { code: 'AI_BILLING_REQUIRED' });
  assert.equal(geminiCalls.length, 1);

  geminiHandler = async () => { throw Object.assign(new Error('forbidden provider detail'), { status: 403 }); };
  await assert.rejects(ai.generateSearchNodes('design'), { code: 'AI_AUTH_FAILED' });
  assert.equal(geminiCalls.length, 2);
});

test('AI failure diagnostics are sanitized and never log credentials or raw provider text', async () => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => { warnings.push(args.map(String).join(' ')); };
  try {
    groqHandler = async () => groqFailure(401, { message: `${RAW_SENTINEL} ${GROQ_SECRET}` });
    await assert.rejects(ai.generateSearchNodes('private-query-sentinel'), { code: 'AI_AUTH_FAILED' });
  } finally {
    console.warn = originalWarn;
  }
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /AI_AUTH_FAILED/);
  assert.match(warnings[0], /"provider":"groq"/);
  assert.match(warnings[0], /"operation":"search"/);
  assert.match(warnings[0], /"providerStatus":401/);
  for (const sensitive of [GROQ_SECRET, GEMINI_SECRET, RAW_SENTINEL, 'private-query-sentinel']) {
    assert.equal(warnings[0].includes(sensitive), false);
  }
});

test('dynamic search persists deduplicated Groq nodes, explores branches, shares and summarizes as a guest', async () => {
  const stored = await Node.create({
    label: 'Design Foundation', category: 'branch', description: 'Stored design foundation',
    icon: '📌', tags: ['design', 'Bachelor of Design in Sustainable Fashion'],
  });
  groqHandler = async (url, options) => {
    const body = JSON.parse(options.body);
    const name = body.response_format.json_schema.name;
    assert.equal(body.messages[0].role, 'system');
    const instructions = body.messages[0].content;
    const prompt = body.messages[1].content;
    if (name === 'career_nodes' && instructions.includes('searched for')) {
      return groqReply({
        nodes: [
          nodeSuggestion({ label: '  Sustainable   Fashion Designer ', category: 'job' }),
          nodeSuggestion({ label: 'sustainable fashion designer', category: 'skill', description: 'duplicate' }),
          nodeSuggestion({ label: 'Textile Innovation Specialist', category: 'job' }),
        ],
      });
    }
    if (name === 'career_nodes' && instructions.includes('looking at a stored career node')) {
      return groqReply({
        nodes: [
          nodeSuggestion({ label: 'Circular Materials', category: 'skill' }),
          nodeSuggestion({ label: 'circular materials', category: 'skill', description: 'duplicate' }),
        ],
      });
    }
    if (name === 'career_path_summary') return groqReply(summaryReply());
    throw new Error(`Unexpected Groq request: ${name}`);
  };

  // Stored-only browsing works without calling the configured provider.
  const storedSearch = await get('/search?q=Design');
  assert.equal(storedSearch.status, 200);
  assert.ok(storedSearch.body.some(node => node.label === 'Design Foundation'));
  const storedRoots = await get('/nodes');
  assert.equal(storedRoots.status, 200);
  assert.ok(storedRoots.body.some(node => node.label === 'Design Foundation'));
  assert.equal(fetchCalls.length, 0);

  // Explicit arbitrary degree/course query: stored results stay first, generated nodes are validated and persisted.
  const generated = await post('/search/generate', { q: 'Bachelor of Design in Sustainable Fashion' });
  assert.equal(generated.status, 200);
  const nodeAccess = generated.headers.get('x-node-access');
  const accessHeaders = nodeAccess ? { 'X-Node-Access': nodeAccess } : {};
  assert.equal(fetchCalls.length, 1);
  assert.equal(generated.body[0]._id, String(stored._id));
  const generatedRoots = generated.body.filter(node => node._id !== String(stored._id));
  assert.deepEqual(generatedRoots.map(node => node.label).sort(), [
    'Sustainable Fashion Designer', 'Textile Innovation Specialist',
  ]);
  assert.equal(generatedRoots.every(node => node.origin === 'search' && node.parentId === null), true);
  assert.equal(await Node.countDocuments({ origin: 'search' }), 2);

  const chosen = generatedRoots.find(node => node.label === 'Sustainable Fashion Designer');
  const rootsAfter = await get('/nodes');
  assert.equal(rootsAfter.body.some(node => node._id === chosen._id), false);

  // Pending generated nodes are not publicly listed/searchable by ID alone (B1 policy).
  const storedAfter = await get(`/search?q=${encodeURIComponent('Sustainable Fashion')}`);
  assert.equal(storedAfter.status, 200);
  assert.equal(storedAfter.body.some(node => node._id === chosen._id), false);
  assert.equal(fetchCalls.length, 1);

  // Scoped capability allows reading pending generated node for exploration workflow.
  const single = await get(`/nodes/single/${chosen._id}`, accessHeaders);
  assert.equal(single.status, 200, JSON.stringify({nodeAccess, chosen: chosen?._id, headers: Object.fromEntries([...generated.headers.entries()])}));
  assert.equal(single.body.label, 'Sustainable Fashion Designer');

  // Explicit branch generation stores validated, deduplicated children with the right parent link.
  const childResult = await post(`/nodes/${chosen._id}/generate`, {}, accessHeaders);
  assert.equal(childResult.status, 200);
  const childAccess = [nodeAccess, childResult.headers.get('x-node-access')].filter(Boolean).join(',');
  const childHeaders = childAccess ? { 'X-Node-Access': childAccess } : {};
  assert.equal(fetchCalls.length, 2);
  assert.equal(childResult.body.length, 1);
  assert.equal(childResult.body[0].label, 'Circular Materials');
  assert.equal(childResult.body[0].parentId, chosen._id);
  assert.equal(childResult.body[0].origin, 'expansion');
  const storedChildren = await get(`/nodes/${chosen._id}`, childHeaders);
  assert.equal(storedChildren.status, 200);
  assert.equal(storedChildren.headers.get('x-can-generate'), 'false');
  assert.deepEqual(storedChildren.body.map(node => node._id), [childResult.body[0]._id]);
  assert.equal(fetchCalls.length, 2);

  // Guest summary uses AI once, stores ownership as null and has no fallback code.
  const child = childResult.body[0];
  const summary = await post('/summary', { nodeIds: [chosen._id, child._id] }, childHeaders);
  assert.equal(summary.status, 200);
  assert.equal(fetchCalls.length, 3);
  assert.equal(summary.body.fallback, undefined);
  assert.deepEqual(summary.body.careerSummary, summaryReply().careerSummary);
  assert.deepEqual(summary.body.essentialSkills, summaryReply().essentialSkills);
  assert.deepEqual(summary.body.roadmap, summaryReply().roadmap);
  const saved = await Summary.findById(summary.body.summaryId);
  assert.equal(saved.userId, null);
  assert.deepEqual(saved.essentialSkills.technicalSkills, summaryReply().essentialSkills.technicalSkills);
  assert.deepEqual(saved.careerSummary.alternativeDirections, summaryReply().careerSummary.alternativeDirections);
});

test('route failures with Groq invalid output and billing restrictions stay sanitized and fall back safely', async () => {
  const parent = await Node.create({
    label: 'Billing Test Job', category: 'job', description: 'Fixture parent',
    icon: '📌', tags: ['fixture'],
  });

  groqHandler = async () => groqReply('{not-json');
  let response = await post('/search/generate', { q: 'Absent Invalid Groq Query' });
  assert.equal(response.status, 502);
  assert.deepEqual(response.body, {
    error: new AIRequestError('AI_INVALID_RESPONSE').message,
    code: 'AI_INVALID_RESPONSE',
  });
  assert.equal(await Node.countDocuments({ origin: 'search' }), 0);
  assert.equal(fetchCalls.length, 1);

  groqHandler = async () => groqReply({
    nodes: [{ label: 'Recovered Groq Career', category: 'job', description: 'Recovered', icon: '💼', tags: ['recovered'] }],
  });
  response = await post('/search/generate', { q: 'Absent Invalid Groq Query' });
  assert.equal(response.status, 200);
  assert.equal(response.body[0].label, 'Recovered Groq Career');
  assert.equal(fetchCalls.length, 2);

  groqHandler = async () => groqFailure(402, { message: `payment required ${RAW_SENTINEL}` });
  response = await post(`/nodes/${parent._id}/generate`, {});
  assert.equal(response.status, 503);
  assert.deepEqual(response.body, {
    error: new AIRequestError('AI_BILLING_REQUIRED').message,
    code: 'AI_BILLING_REQUIRED',
  });
  assert.equal(JSON.stringify(response.body).includes(RAW_SENTINEL), false);
  assert.equal(await Node.countDocuments({ parentId: parent._id }), 0);
  assert.equal(fetchCalls.length, 3);

  response = await post('/summary', { nodeIds: [parent.id] });
  assert.equal(response.status, 200);
  assert.equal(response.body.fallback, 'AI_BILLING_REQUIRED');
  assert.equal(response.body.error, undefined);
  assert.ok(response.body.essentialSkills.technicalSkills.length > 0);
  assert.ok(response.body.roadmap.length > 0);
  assert.ok(response.body.careerSummary.overview.length > 0);
  assert.ok(response.body.estimatedTimeline.length > 0);
  assert.equal(fetchCalls.length, 4);
});

test('summary guidance is normalized to plain text and legacy cached summaries are handled safely', async () => {
  const normalized = validateReport({
    outcomes: ['**Designer**', '<b>Researcher</b>'],
    advice: '# Plan\n\n**Step 1:** Build a [portfolio](https://example.test).\n- Learn `tools`\n<script>alert("x")</script>',
    estimatedTimeline: '__2–3 years__',
  });
  assert.deepEqual(normalized.careerSummary.alternativeDirections, ['Designer', 'Researcher']);
  assert.equal(normalized.estimatedTimeline, '2–3 years');
  assert.equal(normalized.careerSummary.overview, 'Plan\n\nStep 1: Build a portfolio.\n• Learn tools');
  assert.equal(/[*#`<>]/.test(normalized.careerSummary.overview), false);
  assert.deepEqual(normalized.essentialSkills, { technicalSkills: [], transferableSkills: [], learningPriorities: [] });
  assert.deepEqual(normalized.roadmap, []);
  assert.equal(normalized.legacyFormat, true);

  const root = await Node.create({
    label: 'Legacy Root', category: 'class', description: 'Legacy root description',
    icon: '📌', tags: ['legacy'],
  });
  const child = await Node.create({
    label: 'Legacy Stream', category: 'stream', description: 'Legacy stream description',
    icon: '📌', tags: ['legacy'], parentId: root._id,
  });
  const key = `summary:${JSON.stringify([
    [String(root._id), root.label, root.category, root.description],
    [String(child._id), child.label, child.category, child.description],
  ])}`;
  // Simulate a summary cached by an older version before plain-text normalization.
  const legacyReport = {
    outcomes: ['**Legacy Designer**', '<img src=x onerror=alert(1)>Researcher'],
    advice: '## Guidance\n\n**First step:** Choose a [course](https://example.test).\n1. Study `materials`\n<script>alert("x")</script>',
    estimatedTimeline: '**3 years**',
  };
  await app.locals.generate(key, async () => legacyReport);

  const response = await post('/summary', { nodeIds: [String(root._id), String(child._id)] });
  assert.equal(response.status, 200);
  assert.equal(response.body.fallback, undefined);
  assert.equal(fetchCalls.length, 0);
  assert.equal(response.body.legacyFormat, true);
  assert.deepEqual(response.body.careerSummary.alternativeDirections, ['Legacy Designer', 'Researcher']);
  assert.equal(response.body.estimatedTimeline, '3 years');
  assert.equal(response.body.careerSummary.overview, 'Guidance\n\nFirst step: Choose a course.\n1. Study materials');
  assert.equal(/[*#`<>]/.test(response.body.careerSummary.overview), false);
  assert.equal(response.body.careerSummary.overview.includes('alert'), false);

  const saved = await Summary.findById(response.body.summaryId).lean();
  assert.equal(saved.careerSummary.overview, response.body.careerSummary.overview);
  assert.deepEqual(saved.careerSummary.alternativeDirections, response.body.careerSummary.alternativeDirections);
  assert.equal(saved.estimatedTimeline, response.body.estimatedTimeline);
  assert.equal(saved.legacyFormat, true);

  // The legacy cache entry is still normalized on subsequent cache hits without an AI call.
  const second = await post('/summary', { nodeIds: [String(root._id), String(child._id)] });
  assert.equal(second.status, 200);
  assert.equal(second.body.legacyFormat, true);
  assert.equal(second.body.careerSummary.overview, response.body.careerSummary.overview);
  assert.equal(fetchCalls.length, 0);
});

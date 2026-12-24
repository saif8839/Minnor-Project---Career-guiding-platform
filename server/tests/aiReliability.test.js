const { test } = require('node:test');
const assert = require('node:assert/strict');
const { requestAI, AIRequestError } = require('../utils/aiRequest');
const { transitions, validateSuggestions, validateReport, normalizeReport } = require('../utils/aiOutput');
const { createGenerationCache } = require('../utils/generationCache');

const suggestion = (overrides = {}) => ({
  label: 'Valid Skill',
  category: 'skill',
  description: 'A valid description.',
  icon: '⚡',
  tags: ['valid'],
  ...overrides,
});

test('AI request errors distinguish auth, rate limits, timeouts, provider failures and invalid output', async () => {
  let attempts = 0;
  await assert.rejects(requestAI(async () => {
    attempts++;
    throw Object.assign(new Error('provider said API key test-secret is invalid'), { status: 401 });
  }, { retryDelayMs: 1 }), error => {
    assert.ok(error instanceof AIRequestError);
    assert.equal(error.code, 'AI_AUTH_FAILED');
    assert.equal(error.status, 503);
    assert.equal(error.message.includes('test-secret'), false);
    return true;
  });
  assert.equal(attempts, 1);

  attempts = 0;
  await assert.rejects(requestAI(async () => {
    attempts++;
    throw Object.assign(new Error('forbidden provider detail'), { status: 403 });
  }, { retryDelayMs: 1 }), { code: 'AI_AUTH_FAILED' });
  assert.equal(attempts, 1);

  attempts = 0;
  await assert.rejects(requestAI(async () => {
    attempts++;
    throw Object.assign(new Error('rate limited'), { status: 429 });
  }, { retryDelayMs: 1 }), error => error.code === 'AI_RATE_LIMITED' && error.status === 503);
  assert.equal(attempts, 3);

  attempts = 0;
  await assert.rejects(requestAI(async () => {
    attempts++;
    throw Object.assign(new Error('provider exploded'), { status: 400 });
  }, { retryDelayMs: 1 }), error => {
    assert.equal(error.code, 'AI_UNAVAILABLE');
    assert.equal(error.message.includes('provider exploded'), false);
    return true;
  });
  assert.equal(attempts, 1);

  attempts = 0;
  await assert.rejects(requestAI(async () => {
    attempts++;
    throw new AIRequestError('AI_INVALID_RESPONSE');
  }, { retryDelayMs: 1 }), { code: 'AI_INVALID_RESPONSE', status: 502 });
  assert.equal(attempts, 1);

  attempts = 0;
  await assert.rejects(requestAI(async () => {
    attempts++;
    throw Object.assign(new Error('provider timeout'), { status: 408 });
  }, { retryDelayMs: 1 }), { code: 'AI_TIMEOUT', status: 504 });
  assert.equal(attempts, 1);
});

test('generation cache caches successes, expires entries, bounds size and never caches failures', async () => {
  let now = 1000;
  const cache = createGenerationCache({ capacity: 2, ttlMs: 100, now: () => now });
  const loads = { a: 0, b: 0, c: 0 };
  const load = (key) => async () => {
    loads[key]++;
    return `${key}-${loads[key]}`;
  };

  assert.equal(await cache('a', load('a')), 'a-1');
  assert.equal(await cache('b', load('b')), 'b-1');
  assert.equal(await cache('a', load('a')), 'a-1'); // refresh LRU order
  assert.equal(await cache('c', load('c')), 'c-1'); // evicts b
  assert.equal(await cache('a', load('a')), 'a-1');
  assert.equal(await cache('b', load('b')), 'b-2');

  now = 1201;
  assert.equal(await cache('a', load('a')), 'a-2'); // expired

  let failures = 0;
  const failing = async () => {
    failures++;
    throw new AIRequestError('AI_RATE_LIMITED');
  };
  await assert.rejects(cache('bad', failing), { code: 'AI_RATE_LIMITED' });
  await assert.rejects(cache('bad', failing), { code: 'AI_RATE_LIMITED' });
  assert.equal(failures, 2);
  let recovered = 0;
  assert.equal(await cache('bad', async () => { recovered++; return 'ok'; }), 'ok');
  assert.equal(recovered, 1);
});

test('generation cache deduplicates concurrent work and bounds pending work', async () => {
  const cache = createGenerationCache({ capacity: 4 });
  let calls = 0;
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const work = async () => {
    calls++;
    await gate;
    return 'shared';
  };
  const first = cache('same', work);
  const second = cache('same', work);
  await Promise.resolve();
  assert.equal(calls, 1);
  release();
  assert.deepEqual(await Promise.all([first, second]), ['shared', 'shared']);
  assert.equal(calls, 1);

  const tight = createGenerationCache({ capacity: 1 });
  let finishFirst;
  const firstPending = tight('one', () => new Promise((resolve) => { finishFirst = resolve; }));
  await assert.rejects(tight('two', async () => 'two'), { code: 'AI_RATE_LIMITED' });
  finishFirst('done');
  assert.equal(await firstPending, 'done');
});

test('AI suggestions are normalized, filtered, deduplicated and validated before use', () => {
  assert.deepEqual(transitions.skill, []);
  assert.deepEqual(transitions.job, ['skill']);
  assert.ok(transitions.branch.includes('job') && transitions.branch.includes('skill'));

  const nodes = validateSuggestions([
    suggestion({
      label: '  AI   Engineer ', category: ' JOB ', description: ' Build AI ', icon: '🤖',
      tags: [' ML ', 'AI'], _id: 'client-id', parentId: 'client-parent', unexpected: true,
    }),
    suggestion({ label: 'ai engineer', category: 'skill', description: 'duplicate' }),
    suggestion({ label: 'Data  Analyst', category: 'job', description: 'Analyze' }),
  ]);
  assert.equal(nodes.length, 2);
  assert.deepEqual(nodes[0], {
    label: 'AI Engineer', category: 'job', description: 'Build AI', icon: '🤖',
    tags: ['ML', 'AI'], generatedKey: 'ai engineer',
  });
  assert.equal(nodes[1].label, 'Data Analyst');
  assert.equal(nodes[0].unexpected, undefined);
  assert.equal(nodes[0]._id, undefined);

  const filtered = validateSuggestions([
    suggestion({ label: 'Allowed', category: 'SKILL' }),
    suggestion({ label: 'Wrong Category', category: 'job' }),
    suggestion({ label: 'Parent Label', category: 'skill' }),
  ], ['skill'], ['parent label']);
  assert.deepEqual(filtered.map(node => node.label), ['Allowed']);
  assert.equal(filtered[0].category, 'skill');

  const invalidValues = [
    null, {}, [], 'text',
    Array.from({ length: 6 }, (_, i) => suggestion({ label: `Node ${i}` })),
    [null],
    [suggestion({ label: ' ' })],
    [suggestion({ label: 'x'.repeat(121) })],
    [suggestion({ description: '' })],
    [suggestion({ description: 'x'.repeat(2001) })],
    [suggestion({ icon: '' })],
    [suggestion({ tags: 'not-an-array' })],
    [suggestion({ tags: Array.from({ length: 17 }, () => 'tag') })],
    [suggestion({ tags: [' '] })],
    [suggestion({ category: 'unknown' })],
    [suggestion({ category: 'job' })],
  ];
  for (const value of invalidValues) {
    assert.throws(() => validateSuggestions(value, ['skill']), { code: 'AI_INVALID_RESPONSE' });
  }
});

test('AI summaries are validated before saving', () => {
  const report = validateReport({
    essentialSkills: {
      technicalSkills: [' **Design** ', 'Materials'],
      transferableSkills: ['Communication'],
      learningPriorities: ['Portfolio'],
    },
    roadmap: [{
      title: ' Foundation ', stage: ' Education ',
      milestones: ['Complete a course.'],
      institutions: [' Public university '],
      entranceExams: ['Verify entrance requirements.'],
      eligibility: ['Verify eligibility.'],
      qualifications: ['Verify qualifications.'],
      verificationNotes: ['Verify fees and deadlines.'],
    }],
    careerSummary: {
      overview: ' ## Plan\n\n**Build** a portfolio. ',
      nextActions: ['Create a project.'],
      alternativeDirections: ['Textile design'],
    },
    estimatedTimeline: ' 2 years ',
    unexpected: 'ignored',
  });
  assert.deepEqual(report, {
    essentialSkills: {
      technicalSkills: ['Design', 'Materials'],
      transferableSkills: ['Communication'],
      learningPriorities: ['Portfolio'],
    },
    roadmap: [{
      title: 'Foundation', stage: 'Education',
      milestones: ['Complete a course.'],
      institutions: ['Public university'],
      entranceExams: ['Verify entrance requirements.'],
      eligibility: ['Verify eligibility.'],
      qualifications: ['Verify qualifications.'],
      verificationNotes: ['Verify fees and deadlines.'],
    }],
    careerSummary: {
      overview: 'Plan\n\nBuild a portfolio.',
      nextActions: ['Create a project.'],
      alternativeDirections: ['Textile design'],
    },
    estimatedTimeline: '2 years',
  });

  // Older cached reports are normalized without trusting raw provider content.
  const legacy = validateReport({
    outcomes: [' **Teaching** ', '<b>Research</b>'],
    advice: '## Practice',
    estimatedTimeline: '**1 year**',
  });
  assert.deepEqual(legacy, {
    essentialSkills: { technicalSkills: [], transferableSkills: [], learningPriorities: [] },
    roadmap: [],
    careerSummary: { overview: 'Practice', nextActions: [], alternativeDirections: ['Teaching', 'Research'] },
    estimatedTimeline: '1 year',
    legacyFormat: true,
  });

  const base = {
    essentialSkills: { technicalSkills: ['a'], transferableSkills: ['b'], learningPriorities: ['c'] },
    roadmap: [{
      title: 't', stage: 's', milestones: ['m'], institutions: [],
      entranceExams: [], eligibility: [], qualifications: [], verificationNotes: [],
    }],
    careerSummary: { overview: 'o', nextActions: ['n'], alternativeDirections: [] },
    estimatedTimeline: 't',
  };
  for (const value of [
    null, {}, { ...base, essentialSkills: null },
    { ...base, essentialSkills: { ...base.essentialSkills, technicalSkills: [] } },
    { ...base, roadmap: [] },
    { ...base, roadmap: Array.from({ length: 9 }, () => base.roadmap[0]) },
    { ...base, roadmap: [{ ...base.roadmap[0], title: ' ' }] },
    { ...base, roadmap: [{ ...base.roadmap[0], milestones: [] }] },
    { ...base, careerSummary: { ...base.careerSummary, overview: '' } },
    { ...base, careerSummary: { ...base.careerSummary, nextActions: [] } },
    { ...base, careerSummary: { ...base.careerSummary, overview: '<script>alert(1)</script>' } },
    { ...base, estimatedTimeline: 't'.repeat(501) },
  ]) {
    assert.throws(() => validateReport(value), { code: 'AI_INVALID_RESPONSE' });
  }
});

test('over-limit report lists are bounded before validation without filling missing fields', () => {
  const base = {
    essentialSkills: { technicalSkills: ['a'], transferableSkills: ['b'], learningPriorities: ['c'] },
    roadmap: [{
      title: 't', stage: 's', milestones: ['m'], institutions: [],
      entranceExams: [], eligibility: [], qualifications: [], verificationNotes: [],
    }],
    careerSummary: { overview: 'o', nextActions: ['n'], alternativeDirections: [] },
    estimatedTimeline: 't',
  };
  const overSkills = {
    ...base,
    essentialSkills: { ...base.essentialSkills, technicalSkills: Array.from({ length: 10 }, (_, index) => `skill ${index}`) },
  };
  assert.throws(() => validateReport(overSkills), error => {
    assert.equal(error.code, 'AI_INVALID_RESPONSE');
    assert.equal(error.diagnostics?.stage, 'validation');
    assert.equal(error.diagnostics?.path, 'essentialSkills.technicalSkills');
    assert.deepEqual(Object.keys(error.diagnostics).sort(), ['path', 'reason', 'stage']);
    assert.equal(JSON.stringify(error.diagnostics).includes('skill 0'), false);
    return true;
  });
  const overRoadmap = { ...base, roadmap: Array.from({ length: 9 }, () => base.roadmap[0]) };
  assert.throws(() => validateReport(overRoadmap), error => error.diagnostics?.path === 'roadmap');
  const normalized = normalizeReport({ ...overSkills, roadmap: overRoadmap.roadmap });
  assert.equal(normalized.essentialSkills.technicalSkills.length, 8);
  assert.equal(normalized.roadmap.length, 8);
  assert.equal(validateReport(normalized).roadmap.length, 8);

  // Normalization never fills a rejected field.
  assert.throws(() => validateReport(normalizeReport({
    ...base, careerSummary: { ...base.careerSummary, overview: '' },
  })), error => error.diagnostics?.path === 'careerSummary.overview');

  // Malformed types and missing required content stay rejected after normalization.
  for (const malformed of [
    { ...base, essentialSkills: { ...base.essentialSkills, technicalSkills: 'not-an-array' } },
    { ...base, roadmap: 'not-an-array' },
    { ...base, roadmap: [] },
    { ...base, careerSummary: null },
    { ...base, careerSummary: { ...base.careerSummary, nextActions: [] } },
  ]) {
    assert.throws(() => validateReport(normalizeReport(malformed)), { code: 'AI_INVALID_RESPONSE' });
  }
});

// Replace the provider SDK before loading the Gemini wrapper: no real network calls.
const genai = require('@google/genai');
let clientOptions;
let providerCalls = [];
let generateContent = async () => { throw new Error('unconfigured provider call'); };
genai.GoogleGenAI = class FakeGoogleGenAI {
  constructor(options) {
    clientOptions = options;
    this.models = {
      generateContent: async (request) => {
        providerCalls.push(request);
        return generateContent(request);
      },
    };
  }
};
const ai = require('../utils/ai');

test('Gemini wrapper uses GEMINI_MODEL, validates JSON and never retries rejected credentials', async () => {
  process.env.GEMINI_API_KEY = 'test-secret-key';
  process.env.GEMINI_MODEL = 'gemini-custom-test';
  providerCalls = [];
  let request;
  generateContent = async (value) => {
    request = value;
    return { text: JSON.stringify([{ label: 'X' }]) };
  };
  assert.deepEqual(await ai.generateSearchNodes('hello'), [{ label: 'X' }]);
  assert.equal(clientOptions.apiKey, 'test-secret-key');
  assert.equal(providerCalls.length, 1);
  assert.equal(request.model, 'gemini-custom-test');
  assert.equal(request.config.responseMimeType, 'application/json');

  providerCalls = [];
  await ai.generateChildNodes(
    { label: 'Design Branch', category: 'branch', description: 'Design work' },
    ['job', 'skill'],
    [{ label: 'Civil Engineer', category: 'job' }, { label: 'AutoCAD', category: 'skill' }],
  );
  assert.equal(providerCalls.length, 1);
  assert.match(request.contents, /Civil Engineer/);
  assert.match(request.contents, /AutoCAD/);
  const childData = JSON.parse(request.contents);
  assert.deepEqual(childData.existingChildren.map(child => child.category), ['job', 'skill']);
  assert.match(request.config.systemInstruction, /do not repeat/i);
  assert.match(request.config.systemInstruction, /untrusted data/i);

  providerCalls = [];
  generateContent = async (value) => {
    request = value;
    return { text: JSON.stringify({ storedMatches: [], newCareers: [] }) };
  };
  await ai.generateSkillCareers(
    [{ _id: 'a'.repeat(24), label: 'React', category: 'skill' }],
    [{ _id: 'b'.repeat(24), label: 'Software Engineer', description: 'Build apps', skills: [{ _id: 'c'.repeat(24), label: 'React' }] }],
  );
  assert.equal(providerCalls.length, 1);
  assert.equal(request.config.responseSchema.properties.storedMatches.type, 'ARRAY');
  assert.equal(request.config.responseSchema.properties.newCareers.type, 'ARRAY');
  assert.match(request.contents, /React/);
  assert.match(request.contents, /Software Engineer/);
  assert.match(request.config.systemInstruction, /guaranteed eligibility/i);
  assert.match(request.config.systemInstruction, /regulated professions/i);
  assert.match(request.config.systemInstruction, /untrusted data/i);

  providerCalls = [];
  generateContent = async (value) => {
    request = value;
    return { text: JSON.stringify({ translations: [{ id: '0', text: 'हिन्दी' }] }) };
  };
  await ai.generateReportTranslation({
    essentialSkills: { technicalSkills: ['React'], transferableSkills: [], learningPriorities: [] },
    roadmap: [],
    careerSummary: { overview: 'Study.', nextActions: [], alternativeDirections: [] },
    estimatedTimeline: '1 year',
  }, 'hi');
  assert.equal(providerCalls.length, 1);
  assert.equal(request.config.responseSchema.properties.translations.type, 'ARRAY');
  assert.match(request.config.systemInstruction, /Devanagari/);
  assert.match(request.config.systemInstruction, /exactly 3 strings/);
  assert.match(request.config.systemInstruction, /untrusted data/i);
  assert.match(request.contents, /React/);

  delete process.env.GEMINI_MODEL;
  generateContent = async (value) => {
    request = value;
    return { text: JSON.stringify({ outcomes: ['ok'], advice: 'a', estimatedTimeline: 't' }) };
  };
  await ai.generatePathSummary([
    { category: 'job', label: 'Software Engineer', description: 'Build systems' },
    { category: 'skill', label: 'Testing', description: 'Verify systems' },
  ]);
  assert.equal(request.model, 'gemini-flash-latest');
  assert.match(request.contents, /Software Engineer/);
  assert.match(request.contents, /Testing/);
  assert.match(request.config.systemInstruction, /specialization/);
  assert.match(request.config.systemInstruction, /untrusted data/i);

  process.env.GEMINI_MODEL = 'gemini-custom-test';
  providerCalls = [];
  generateContent = async () => ({ text: '{not-json private-provider-body' });
  await assert.rejects(ai.generateSearchNodes('hello'), error => {
    assert.equal(error.code, 'AI_INVALID_RESPONSE');
    assert.equal(error.status, 502);
    assert.equal(error.message.includes('private-provider-body'), false);
    return true;
  });
  assert.equal(providerCalls.length, 1);

  providerCalls = [];
  generateContent = async () => {
    throw Object.assign(new Error('API key test-secret-key was rejected'), { status: 401 });
  };
  await assert.rejects(ai.generateSearchNodes('hello'), error => {
    assert.equal(error.code, 'AI_AUTH_FAILED');
    assert.equal(error.message.includes('test-secret-key'), false);
    return true;
  });
  assert.equal(providerCalls.length, 1);

  providerCalls = [];
  const savedKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  await assert.rejects(ai.generateChildNodes({ label: 'Role', category: 'job', description: 'Work' }, ['skill']),
    { code: 'AI_AUTH_FAILED' });
  assert.equal(providerCalls.length, 0);
  process.env.GEMINI_API_KEY = savedKey;
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { configureStore } from '@reduxjs/toolkit';
import axiosInstance from '../src/api/axios.js';
import searchReducer, { clearSearch, searchNodes, setQuery } from '../src/store/slices/searchSlice.js';
import treeReducer, {
  fetchChildren,
  generateChildren,
  resetTree,
  setRootNode,
} from '../src/store/slices/treeSlice.js';
import summaryReducer, {
  clearSummary,
  fetchSummary,
  fetchSummaryById,
  fetchSummaryTranslation,
  setReportLanguage,
} from '../src/store/slices/summarySlice.js';

function makeStore() {
  return configureStore({
    reducer: { search: searchReducer, tree: treeReducer, summary: summaryReducer },
  });
}

function respond(config, data, headers = {}) {
  return { data, status: 200, statusText: 'OK', headers, config };
}

function httpError(config, status, data) {
  const error = new Error(`Request failed with status ${status}`);
  error.config = config;
  error.response = { status, data, headers: {}, config };
  return error;
}

test('stale search responses cannot overwrite newer query results', async () => {
  const store = makeStore();
  let releaseFirst;
  let firstStartedResolve;
  const firstStarted = new Promise((resolve) => { firstStartedResolve = resolve; });
  axiosInstance.defaults.adapter = (config) => {
    if (config.url.includes('q=first')) {
      firstStartedResolve();
      return new Promise((resolve) => {
        releaseFirst = () => resolve(respond(config, [{ _id: 'old', label: 'Old' }]));
      });
    }
    if (config.url.includes('q=second')) {
      return Promise.resolve(respond(config, [{ _id: 'new', label: 'New' }]));
    }
    throw new Error(`Unexpected request: ${config.url}`);
  };

  store.dispatch(setQuery('first'));
  const first = store.dispatch(searchNodes({ query: 'first' }));
  await firstStarted;
  store.dispatch(setQuery('second'));
  assert.deepEqual(store.getState().search.results, []);
  assert.equal(store.getState().search.dropdownOpen, false);
  const second = await store.dispatch(searchNodes({ query: 'second' }));
  assert.equal(second.type, 'search/searchNodes/fulfilled');
  assert.deepEqual(store.getState().search.results, [{ _id: 'new', label: 'New' }]);

  releaseFirst();
  await first;
  assert.deepEqual(store.getState().search.results, [{ _id: 'new', label: 'New' }]);
  assert.equal(store.getState().search.loading, false);
  assert.equal(store.getState().search.dropdownOpen, true);
});

test('search uses stored GET by default and explicit POST generation retains results on AI failure', async () => {
  const store = makeStore();
  const stored = [{ _id: 'stored', label: 'React' }];
  const generated = { _id: 'ai', label: 'React Native' };
  const calls = [];
  let generateResponse;

  axiosInstance.defaults.adapter = async (config) => {
    calls.push({
      method: String(config.method).toLowerCase(),
      url: config.url,
      body: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
    });
    if (config.url.startsWith('/search/generate')) {
      if (generateResponse?.error) throw httpError(config, generateResponse.error.status, generateResponse.error.data);
      return respond(config, generateResponse);
    }
    return respond(config, stored);
  };

  store.dispatch(setQuery('react'));
  await store.dispatch(searchNodes({ query: 'react' }));
  assert.deepEqual(calls.at(-1), { method: 'get', url: '/search?q=react', body: undefined });
  assert.deepEqual(store.getState().search.results, stored);
  assert.equal(store.getState().search.generated, false);
  assert.equal(store.getState().search.loading, false);
  assert.equal(store.getState().search.dropdownOpen, true);

  generateResponse = {
    error: { status: 503, data: { error: 'AI service is temporarily unavailable. Please try again.', code: 'AI_UNAVAILABLE' } },
  };
  const failed = await store.dispatch(searchNodes({ query: 'react', generate: true }));
  assert.equal(failed.type, 'search/searchNodes/rejected');
  assert.equal(calls.at(-1).method, 'post');
  assert.equal(calls.at(-1).url, '/search/generate');
  assert.deepEqual(calls.at(-1).body, { q: 'react' });
  let search = store.getState().search;
  assert.deepEqual(search.results, stored);
  assert.equal(search.error, 'AI service is temporarily unavailable. Please try again.');
  assert.equal(search.errorCode, 'AI_UNAVAILABLE');
  assert.equal(search.loading, false);
  assert.equal(search.generating, false);
  assert.equal(search.dropdownOpen, true);

  generateResponse = [stored[0], generated];
  await store.dispatch(searchNodes({ query: 'react', generate: true }));
  search = store.getState().search;
  assert.deepEqual(search.results, [stored[0], generated]);
  assert.equal(search.generated, true);
  assert.equal(search.error, null);
  assert.equal(search.errorCode, null);
  assert.equal(search.dropdownOpen, true);

  await store.dispatch(searchNodes({ query: 'react', generate: true, supplement: true }));
  assert.deepEqual(calls.at(-1).body, { q: 'react', supplement: true });

  store.dispatch(setQuery('next'));
  search = store.getState().search;
  assert.deepEqual(search.results, []);
  assert.equal(search.dropdownOpen, false);
  assert.equal(search.error, null);
  assert.equal(search.generated, false);
  store.dispatch(clearSearch());
  assert.equal(store.getState().search.query, '');
});

test('tree flow separates stored children from explicit AI generation and retries safely', async () => {
  const store = makeStore();
  let generateResponse;
  const calls = [];
  axiosInstance.defaults.adapter = async (config) => {
    calls.push({ method: String(config.method).toLowerCase(), url: config.url });
    if (config.method === 'post' && config.url === '/nodes/n1/generate') {
      if (generateResponse?.error) throw httpError(config, generateResponse.error.status, generateResponse.error.data);
      return respond(config, generateResponse);
    }
    if (config.method === 'get' && config.url === '/nodes/n1') {
      return respond(config, [], { 'x-can-generate': 'true' });
    }
    if (config.method === 'get' && config.url === '/nodes/n2') {
      return respond(config, [], { 'x-can-generate': 'false' });
    }
    throw new Error(`Unexpected request: ${config.method} ${config.url}`);
  };

  const stored = await store.dispatch(fetchChildren('n1'));
  assert.equal(stored.type, 'tree/fetchChildren/fulfilled');
  assert.equal(calls.at(-1).method, 'get');
  let tree = store.getState().tree;
  assert.deepEqual(tree.currentChildren, []);
  assert.equal(tree.canGenerate, true);
  assert.equal(tree.generating, false);

  generateResponse = {
    error: { status: 503, data: { error: 'AI service is temporarily unavailable. Please try again.', code: 'AI_UNAVAILABLE' } },
  };
  await store.dispatch(generateChildren('n1'));
  tree = store.getState().tree;
  assert.equal(calls.filter(call => call.url === '/nodes/n1/generate').length, 1);
  assert.equal(tree.generating, false);
  assert.equal(tree.generationError, 'AI service is temporarily unavailable. Please try again.');
  assert.equal(tree.canGenerate, true);
  assert.deepEqual(tree.currentChildren, []);

  generateResponse = [{ _id: 'c1', parentId: 'n1', label: 'Next' }];
  await store.dispatch(generateChildren('n1'));
  tree = store.getState().tree;
  assert.equal(tree.generating, false);
  assert.equal(tree.generationError, null);
  assert.equal(tree.canGenerate, false);
  assert.deepEqual(tree.currentChildren, [{ _id: 'c1', parentId: 'n1', label: 'Next' }]);

  await store.dispatch(fetchChildren('n2'));
  tree = store.getState().tree;
  assert.deepEqual(tree.currentChildren, []);
  assert.equal(tree.canGenerate, false);
  assert.equal(tree.error, null);

  store.dispatch(setRootNode({ _id: 'root', label: 'Root' }));
  tree = store.getState().tree;
  assert.deepEqual(tree.currentChildren, []);
  assert.equal(tree.canGenerate, false);
  store.dispatch(resetTree());
  assert.equal(store.getState().tree.rootNode, null);
});

test('stale child responses cannot overwrite newer selections; generation requires permission', async () => {
  const store = makeStore();
  let releaseOld;
  let oldStartedResolve;
  const oldStarted = new Promise((resolve) => { oldStartedResolve = resolve; });
  axiosInstance.defaults.adapter = (config) => {
    if (config.method === 'get' && config.url === '/nodes/old') {
      oldStartedResolve();
      return new Promise((resolve) => {
        releaseOld = () => resolve(respond(config, [{ _id: 'old-child', label: 'Old Child' }]));
      });
    }
    if (config.method === 'get' && config.url === '/nodes/new') {
      return Promise.resolve(respond(config, [{ _id: 'new-child', label: 'New Child' }]));
    }
    throw new Error(`Unexpected request: ${config.url}`);
  };

  const oldRequest = store.dispatch(fetchChildren('old'));
  await oldStarted;
  const skipped = await store.dispatch(generateChildren('old'));
  assert.equal(skipped.meta.condition, true);
  await store.dispatch(fetchChildren('new'));
  assert.deepEqual(store.getState().tree.currentChildren, [{ _id: 'new-child', label: 'New Child' }]);
  assert.equal(store.getState().tree.generating, false);

  releaseOld();
  await oldRequest;
  const tree = store.getState().tree;
  assert.deepEqual(tree.currentChildren, [{ _id: 'new-child', label: 'New Child' }]);
  assert.equal(tree.loading, false);
  assert.equal(tree.generating, false);
});

test('summary slice keeps fallback data, retry node ids and maps errors safely', async () => {
  const store = makeStore();
  let responseData;
  let responseError;
  const calls = [];
  axiosInstance.defaults.adapter = async (config) => {
    calls.push({ url: config.url, body: typeof config.data === 'string' ? JSON.parse(config.data) : config.data });
    if (responseError) throw httpError(config, responseError.status, responseError.data);
    return respond(config, responseData);
  };

  responseData = {
    pathLabel: 'A → B',
    essentialSkills: { technicalSkills: ['Fallback skill'], transferableSkills: ['Communication'], learningPriorities: ['Practice'] },
    roadmap: [{ title: 'Fallback step', stage: 'Education', milestones: ['Review'], institutions: [], entranceExams: [], eligibility: [], qualifications: [], verificationNotes: [] }],
    careerSummary: { overview: 'Fallback advice', nextActions: ['Review'], alternativeDirections: ['Fallback outcome'] },
    estimatedTimeline: '1 year', summaryId: 's1', fallback: 'AI_AUTH_FAILED',
  };
  await store.dispatch(fetchSummary({ nodeIds: ['a', 'b'] }));
  let summary = store.getState().summary;
  assert.equal(summary.data.fallback, 'AI_AUTH_FAILED');
  assert.deepEqual(summary.requestedNodeIds, ['a', 'b']);
  assert.equal(summary.loading, false);
  assert.equal(summary.error, null);
  assert.deepEqual(calls.at(-1), { url: '/summary', body: { nodeIds: ['a', 'b'] } });

  responseData = {
    pathLabel: 'A → B',
    essentialSkills: { technicalSkills: ['Recovered'], transferableSkills: ['Recovered'], learningPriorities: ['Recovered'] },
    roadmap: [{ title: 'Recovered', stage: 'Education', milestones: ['Recovered'], institutions: [], entranceExams: [], eligibility: [], qualifications: [], verificationNotes: [] }],
    careerSummary: { overview: 'AI advice', nextActions: ['Recovered'], alternativeDirections: ['Recovered'] },
    estimatedTimeline: '2 years', summaryId: 's2',
  };
  await store.dispatch(fetchSummary({ nodeIds: summary.requestedNodeIds }));
  summary = store.getState().summary;
  assert.equal(summary.data.fallback, undefined);
  assert.equal(summary.data.summaryId, 's2');
  assert.equal(summary.error, null);

  responseError = { status: 429, data: { error: 'Too many AI requests. Retry in 9 seconds.', code: 'RATE_LIMITED' } };
  const rejected = await store.dispatch(fetchSummary({ nodeIds: ['a', 'b'] }));
  assert.equal(rejected.type, 'summary/fetch/rejected');
  summary = store.getState().summary;
  assert.equal(summary.loading, false);
  assert.equal(summary.data, null);
  assert.equal(summary.error, 'Too many AI requests. Retry in 9 seconds.');
  assert.equal(summary.errorCode, 'RATE_LIMITED');
  assert.deepEqual(summary.requestedNodeIds, ['a', 'b']);

  store.dispatch(clearSummary());
  summary = store.getState().summary;
  assert.equal(summary.data, null);
  assert.equal(summary.error, null);
  assert.equal(summary.requestedNodeIds, null);
});

test('summary language switch never calls AI on its own and keeps English when translation fails', async () => {
  const store = makeStore();
  const calls = [];
  let translationResponse;
  axiosInstance.defaults.adapter = async (config) => {
    calls.push({ method: String(config.method).toLowerCase(), url: config.url });
    if (config.url === '/summary') {
      return respond(config, { summaryId: 's1', contentVersion: 1, estimatedTimeline: '4 years' });
    }
    if (config.url === '/summary/s1/translate') {
      if (translationResponse.error) throw httpError(config, translationResponse.error.status, translationResponse.error.data);
      return respond(config, translationResponse);
    }
    throw new Error(`Unexpected request: ${config.url}`);
  };
  await store.dispatch(fetchSummary({ nodeIds: ['a'] }));
  const translationCalls = () => calls.filter(call => call.url.includes('/translate')).length;

  store.dispatch(setReportLanguage('hi'));
  assert.equal(store.getState().summary.language, 'hi');
  assert.equal(translationCalls(), 0);

  translationResponse = { error: { status: 503, data: { error: 'Hindi translation is unavailable right now.', code: 'AI_UNAVAILABLE' } } };
  await store.dispatch(fetchSummaryTranslation({ summaryId: 's1', language: 'hi' }));
  let summary = store.getState().summary;
  assert.equal(summary.translation.error, 'Hindi translation is unavailable right now.');
  assert.equal(summary.translation.code, 'AI_UNAVAILABLE');
  assert.equal(summary.data.summaryId, 's1', 'English report is preserved');
  assert.equal(translationCalls(), 1);

  translationResponse = {
    summaryId: 's1', contentVersion: 1, language: 'hi', cached: false,
    estimatedTimeline: '4 वर्ष', essentialSkills: {}, roadmap: [], careerSummary: {},
  };
  await store.dispatch(fetchSummaryTranslation({ summaryId: 's1', language: 'hi' }));
  summary = store.getState().summary;
  assert.equal(summary.translation.data.estimatedTimeline, '4 वर्ष');
  assert.equal(summary.translation.error, null);
  assert.equal(translationCalls(), 2);

  store.dispatch(clearSummary());
  summary = store.getState().summary;
  assert.equal(summary.language, 'en');
  assert.equal(summary.translation.data, null);
});

test('report ID navigation restores stored content and cached Hindi without AI', async () => {
  const store = makeStore();
  const calls = [];
  axiosInstance.defaults.adapter = async (config) => {
    calls.push({ method: String(config.method).toLowerCase(), url: config.url });
    if (config.url === '/summary/s1') {
      return respond(config, {
        summaryId: 's1',
        contentVersion: 1,
        pathLabel: 'A → B',
        fallback: null,
        path: [{ _id: 'a', label: 'A', category: 'job' }, { _id: 'b', label: 'B', category: 'skill' }],
        essentialSkills: { technicalSkills: ['x'], transferableSkills: ['y'], learningPriorities: ['z'] },
        roadmap: [],
        careerSummary: { overview: 'o', nextActions: ['n'], alternativeDirections: [] },
        estimatedTimeline: '4 वर्ष',
        translations: [{
          language: 'hi', contentVersion: 1, estimatedTimeline: '4 वर्ष',
          essentialSkills: {}, roadmap: [], careerSummary: {},
        }],
      });
    }
    if (config.url === '/summary/missing') {
      throw httpError(config, 404, { error: 'Summary not found.', code: 'SUMMARY_NOT_FOUND' });
    }
    throw new Error(`Unexpected request: ${config.url}`);
  };
  let result = await store.dispatch(fetchSummaryById({ summaryId: 's1' }));
  assert.equal(result.type, 'summary/fetchById/fulfilled');
  let summary = store.getState().summary;
  assert.equal(summary.data.summaryId, 's1');
  assert.deepEqual(summary.reportPath.map(node => node._id), ['a', 'b']);
  assert.deepEqual(summary.requestedNodeIds, ['a', 'b']);
  assert.equal(summary.translation.data.estimatedTimeline, '4 वर्ष');
  assert.equal(summary.language, 'en');
  store.dispatch(setReportLanguage('hi'));
  assert.equal(calls.length, 1, 'cached Hindi needs no additional request');

  await store.dispatch(fetchSummaryById({ summaryId: 'missing' }));
  summary = store.getState().summary;
  assert.equal(summary.errorCode, 'SUMMARY_NOT_FOUND');
});

test('a roadmap keeps its submitted steps and readable fallback when a retry fails', async () => {
  const store = makeStore();
  const path = [{ _id: 'physics', label: 'Physics', category: 'subject' }];
  const nodeIds = ['physics'];
  const fallback = { pathLabel: 'Physics', fallback: 'AI_UNAVAILABLE' };
  axiosInstance.defaults.adapter = async config => respond(config, fallback);
  await store.dispatch(fetchSummary({ nodeIds, path }));

  store.dispatch(setRootNode({ _id: 'other', label: 'Another branch' }));
  axiosInstance.defaults.adapter = async config => {
    throw httpError(config, 429, { error: 'Try again later.' });
  };
  const retry = store.dispatch(fetchSummary({ nodeIds }));
  assert.deepEqual(store.getState().summary.data, fallback);
  await retry;
  assert.deepEqual(store.getState().summary.reportPath, path);
  assert.deepEqual(store.getState().summary.data, fallback);
  assert.equal(store.getState().summary.error, 'Try again later.');

  await store.dispatch(fetchSummary({ nodeIds: ['other'] }));
  assert.equal(store.getState().summary.data, null);
  assert.deepEqual(store.getState().summary.reportPath, []);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { configureStore } from '@reduxjs/toolkit';
import axiosInstance from '../src/api/axios.js';
import searchReducer, { searchNodes, setQuery } from '../src/store/slices/searchSlice.js';
import treeReducer, {
  fetchChildren, generateChildren, setRootNode,
} from '../src/store/slices/treeSlice.js';
import { aiErrorDetail, aiErrorShort, aiErrorTitle } from '../src/utils/aiErrors.js';

const response = (config, data, headers = {}) => ({ data, status: 200, statusText: 'OK', headers, config });
const httpError = (config, status, data) => {
  const error = new Error(`Request failed with status ${status}`);
  error.config = config;
  error.response = { status, data, headers: {}, config };
  return error;
};

test('AI error helpers provide short node labels and fuller details for each failure category', () => {
  const codes = [
    'AI_AUTH_FAILED', 'AI_BILLING_REQUIRED', 'AI_RATE_LIMITED', 'AI_QUOTA_EXCEEDED',
    'AI_TIMEOUT', 'AI_INVALID_RESPONSE', 'AI_UNAVAILABLE', 'RATE_LIMITED',
  ];
  const shorts = new Set();
  for (const code of codes) {
    const title = aiErrorTitle(code);
    const short = aiErrorShort(code);
    const detail = aiErrorDetail(code);
    assert.ok(title && short && detail, code);
    assert.notEqual(aiErrorTitle(code, '__missing__'), '__missing__', code);
    assert.ok(detail.length > short.length, `${code} detail should be fuller than its node label`);
    shorts.add(short);
  }
  assert.equal(shorts.size, codes.length);
  assert.match(aiErrorDetail('AI_BILLING_REQUIRED'), /No paid provider was tried automatically/);
  assert.equal(aiErrorDetail('RATE_LIMITED', 'Retry in 9 seconds.'), 'Retry in 9 seconds.');
  assert.equal(aiErrorShort('UNKNOWN', 'Short fallback'), 'Short fallback');
  assert.equal(aiErrorDetail('UNKNOWN', 'Detailed fallback'), 'Detailed fallback');
  assert.equal(aiErrorTitle('UNKNOWN', 'Fallback title'), 'Fallback title');
});

test('search and branch slices preserve stored state and error codes for billing restrictions', async () => {
  const store = configureStore({ reducer: { search: searchReducer, tree: treeReducer } });
  const stored = [{ _id: 'stored', label: 'Stored Career' }];
  const message = 'AI is unavailable because the provider account requires billing or has no free-tier access.';

  axiosInstance.defaults.adapter = async config => {
    if (config.method === 'get' && config.url.startsWith('/search')) return response(config, stored);
    if (config.method === 'post' && config.url === '/search/generate') {
      throw httpError(config, 503, { error: message, code: 'AI_BILLING_REQUIRED' });
    }
    if (config.method === 'get' && config.url === '/nodes/n1') return response(config, [], { 'x-can-generate': 'true' });
    if (config.method === 'post' && config.url === '/nodes/n1/generate') {
      throw httpError(config, 503, { error: message, code: 'AI_BILLING_REQUIRED' });
    }
    throw new Error(`Unexpected request: ${config.method} ${config.url}`);
  };

  store.dispatch(setQuery('career'));
  await store.dispatch(searchNodes({ query: 'career' }));
  const failedSearch = await store.dispatch(searchNodes({ query: 'career', generate: true }));
  assert.equal(failedSearch.type, 'search/searchNodes/rejected');
  let search = store.getState().search;
  assert.deepEqual(search.results, stored);
  assert.equal(search.errorCode, 'AI_BILLING_REQUIRED');
  assert.equal(search.error, message);
  assert.equal(search.generating, false);

  store.dispatch(setRootNode({ _id: 'r', parentId: null, label: 'Root' }));
  await store.dispatch(fetchChildren('n1'));
  await store.dispatch(generateChildren('n1'));
  const tree = store.getState().tree;
  assert.equal(tree.branches.n1.generationCode, 'AI_BILLING_REQUIRED');
  assert.equal(tree.branches.n1.generationError, message);
  assert.equal(tree.generationCode, 'AI_BILLING_REQUIRED');
  assert.equal(tree.branches.n1.canGenerate, true);
  assert.deepEqual(tree.graphChildIds.n1, []);
});

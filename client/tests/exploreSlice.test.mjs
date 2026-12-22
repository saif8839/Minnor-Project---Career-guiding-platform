import test from 'node:test';
import assert from 'node:assert/strict';
import { configureStore } from '@reduxjs/toolkit';
import axiosInstance from '../src/api/axios.js';
import exploreReducer, {
  fetchInterests, fetchStartingPoints, selectCategory, selectInterest,
} from '../src/store/slices/exploreSlice.js';
import { startingPointContext } from '../src/utils/startingPoint.js';

const makeStore = () => configureStore({ reducer: { explore: exploreReducer } });
const response = (config, data) => ({ data, headers: {}, config, status: 200 });

const item = (id, label = `Node ${id}`) => ({ _id: id, label, category: 'skill', parent: null });

test('category and interest selection reset stored results without making a request', () => {
  const store = makeStore();
  store.dispatch(selectCategory('skills'));
  assert.equal(store.getState().explore.category, 'skills');
  store.dispatch(selectInterest('technology'));
  assert.equal(store.getState().explore.category, 'interests');
  assert.equal(store.getState().explore.interest, 'technology');
  assert.deepEqual(store.getState().explore.items, []);
});

test('stored starting points replace or append with stable deduplication', async () => {
  const store = makeStore();
  const requests = [];
  axiosInstance.defaults.adapter = async config => {
    requests.push(config.url);
    const page = Number(new URL(`http://x${config.url}`).searchParams.get('page'));
    return response(config, {
      category: 'skills', interest: null, page, limit: 6, total: 3, hasMore: page === 1,
      items: page === 1 ? [item('a'), item('b')] : [item('b'), item('c')],
    });
  };
  await store.dispatch(fetchStartingPoints({ category: 'skills', page: 1 }));
  assert.deepEqual(store.getState().explore.items.map(entry => entry._id), ['a', 'b']);
  await store.dispatch(fetchStartingPoints({ category: 'skills', page: 2, append: true }));
  assert.deepEqual(store.getState().explore.items.map(entry => entry._id), ['a', 'b', 'c']);
  assert.equal(store.getState().explore.hasMore, false);
  assert.equal(requests.length, 2);

  await store.dispatch(fetchStartingPoints({ category: 'careers', page: 1 }));
  assert.equal(store.getState().explore.page, 1);
});

test('stale responses and failures cannot overwrite a newer filter', async () => {
  const store = makeStore();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  axiosInstance.defaults.adapter = async config => {
    if (config.url.includes('category=skills')) {
      await gate;
      return response(config, { category: 'skills', page: 1, total: 1, hasMore: false, items: [item('old')] });
    }
    return response(config, { category: 'careers', page: 1, total: 1, hasMore: false, items: [item('new')] });
  };
  const oldRequest = store.dispatch(fetchStartingPoints({ category: 'skills', page: 1 }));
  store.dispatch(selectCategory('careers'));
  await store.dispatch(fetchStartingPoints({ category: 'careers', page: 1 }));
  release();
  await oldRequest;
  assert.deepEqual(store.getState().explore.items.map(entry => entry._id), ['new']);

  axiosInstance.defaults.adapter = async config => {
    const error = new Error('offline');
    error.config = config;
    error.response = { status: 503, data: { error: 'Unavailable', code: 'AI_UNAVAILABLE' }, headers: {}, config };
    throw error;
  };
  await store.dispatch(fetchStartingPoints({ category: 'subjects', page: 1 }));
  assert.equal(store.getState().explore.error, 'Unavailable');
  assert.equal(store.getState().explore.code, 'AI_UNAVAILABLE');
});

test('starting point context distinguishes roots, parents and orphans', () => {
  assert.equal(startingPointContext({ parentId: null, parent: null }), 'Top level');
  assert.equal(startingPointContext({ parentId: 'p1', parent: { label: 'Software Engineer', category: 'job' } }), 'Software Engineer · job');
  assert.equal(startingPointContext({ parentId: 'missing', parent: null }), 'Parent unavailable');
  assert.equal(startingPointContext(null), '');
});

test('interest areas load from the bounded explore endpoint', async () => {
  const store = makeStore();
  axiosInstance.defaults.adapter = async config =>
    response(config, [{ id: 'technology', label: 'Technology & Computers' }]);
  await store.dispatch(fetchInterests());
  assert.deepEqual(store.getState().explore.interests, [{ id: 'technology', label: 'Technology & Computers' }]);
  assert.equal(store.getState().explore.interestsLoading, false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { configureStore } from '@reduxjs/toolkit';
import axiosInstance from '../src/api/axios.js';
import expertReducer, {
  clearUploadStatus,
  fetchExperts,
  resetExperts,
  uploadExpert,
} from '../src/store/slices/expertSlice.js';

function makeStore() {
  return configureStore({ reducer: { experts: expertReducer } });
}

function respond(config, data, status = 200) {
  return { data, status, statusText: 'OK', headers: {}, config };
}

function httpError(config, status, data) {
  const error = new Error(`Request failed with status ${status}`);
  error.config = config;
  error.response = { status, data, headers: {}, config };
  return error;
}

test('directory loading and upload status are tracked separately', async () => {
  const store = makeStore();
  const existing = { _id: 'demo-1', name: 'Dr. Priya Sharma', field: 'Data Science & AI' };
  let mode = 'list';

  axiosInstance.defaults.adapter = async (config) => {
    if (config.url === '/experts') return respond(config, [existing]);
    if (config.url === '/experts/upload') {
      if (mode === 'fail') throw httpError(config, 422, { error: 'Enter a supported YouTube link or video ID.' });
      return respond(config, { _id: 'new-1', ...JSON.parse(config.data), isMentorUpload: true }, 201);
    }
    throw new Error(`Unexpected request: ${config.url}`);
  };

  await store.dispatch(fetchExperts());
  assert.deepEqual(store.getState().experts.experts, [existing]);
  assert.equal(store.getState().experts.loading, false);
  assert.equal(store.getState().experts.error, null);

  mode = 'fail';
  const failed = await store.dispatch(uploadExpert({ name: 'Mentor', field: 'Careers', videoUrl: 'bad' }));
  assert.equal(failed.type, 'experts/upload/rejected');
  assert.equal(store.getState().experts.loading, false);
  assert.equal(store.getState().experts.uploading, false);
  assert.equal(store.getState().experts.uploadStatus, 'error');
  assert.equal(store.getState().experts.uploadError, 'Enter a supported YouTube link or video ID.');
  assert.deepEqual(store.getState().experts.experts, [existing]);

  mode = 'ok';
  const uploaded = await store.dispatch(uploadExpert({ name: 'New Mentor', field: 'Careers', videoUrl: 'https://youtu.be/ua-CiDNNj30' }));
  assert.equal(uploaded.type, 'experts/upload/fulfilled');
  assert.equal(store.getState().experts.uploadStatus, 'success');
  assert.equal(store.getState().experts.uploadError, null);
  assert.equal(store.getState().experts.experts[0]._id, 'new-1');

  store.dispatch(clearUploadStatus());
  assert.equal(store.getState().experts.uploadStatus, null);

  axiosInstance.defaults.adapter = async (config) => {
    throw httpError(config, 503, { error: 'Mentor directory unavailable.' });
  };
  await store.dispatch(fetchExperts());
  assert.equal(store.getState().experts.loading, false);
  assert.equal(store.getState().experts.error, 'Mentor directory unavailable.');

  store.dispatch(resetExperts());
  assert.deepEqual(store.getState().experts.experts, []);
  assert.equal(store.getState().experts.error, null);
  assert.equal(store.getState().experts.uploadStatus, null);
  assert.equal(store.getState().experts.uploadError, null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { configureStore } from '@reduxjs/toolkit';
import axiosInstance from '../src/api/axios.js';
import treeReducer, { resetTree, setRootNode } from '../src/store/slices/treeSlice.js';
import skillSetReducer, {
  clearSkills, discoverSkillCareers, findStoredMatches, MAX_SELECTED_SKILLS,
  removeSkill, toggleSkill,
} from '../src/store/slices/skillSetSlice.js';

const makeStore = () => configureStore({ reducer: { skillSet: skillSetReducer } });
const skill = (id, label = 'React') => ({ _id: id, label, category: 'skill' });
const response = (config, data) => ({ data, headers: {}, config, status: 200 });

test('selected skills are a separate collection, deduplicated by ID and capped', () => {
  const store = makeStore();
  const sameLabelA = skill('a', 'Communication');
  const sameLabelB = skill('b', 'Communication');
  store.dispatch(toggleSkill(sameLabelA));
  store.dispatch(toggleSkill(sameLabelB));
  // Equivalent labels under different branches remain distinct stored records.
  assert.deepEqual(store.getState().skillSet.selected.map(item => item._id), ['a', 'b']);
  store.dispatch(toggleSkill(sameLabelA));
  assert.deepEqual(store.getState().skillSet.selected.map(item => item._id), ['b']);
  assert.equal(store.getState().skillSet.selected[0].label, 'Communication');

  for (let index = 0; index < MAX_SELECTED_SKILLS + 2; index++) {
    store.dispatch(toggleSkill(skill(`s${index}`, `Skill ${index}`)));
  }
  assert.equal(store.getState().skillSet.selected.length, MAX_SELECTED_SKILLS);
  store.dispatch(removeSkill('s1'));
  assert.equal(store.getState().skillSet.selected.length, MAX_SELECTED_SKILLS - 1);
  store.dispatch(clearSkills());
  assert.deepEqual(store.getState().skillSet.selected, []);
});

test('skill selection survives changing or resetting the career path', () => {
  const store = configureStore({ reducer: { skillSet: skillSetReducer, tree: treeReducer } });
  store.dispatch(toggleSkill(skill('a', 'Communication')));
  store.dispatch(setRootNode({ _id: 'root', label: 'Root' }));
  store.dispatch(resetTree());
  assert.deepEqual(store.getState().skillSet.selected.map(item => item._id), ['a']);
});

test('selecting skills never starts stored matching or AI discovery', async () => {
  const store = makeStore();
  let calls = 0;
  axiosInstance.defaults.adapter = async config => { calls++; return response(config, {}); };
  store.dispatch(toggleSkill(skill('a')));
  store.dispatch(toggleSkill(skill('b')));
  store.dispatch(removeSkill('a'));
  store.dispatch(clearSkills());
  const state = store.getState().skillSet;
  assert.equal(calls, 0);
  assert.equal(state.stored.requestId, null);
  assert.equal(state.ai.requestId, null);
  assert.equal(state.stored.data, null);
  assert.equal(state.ai.data, null);
});

test('discovery responses are stored, duplicate dispatches are skipped and stale responses are ignored', async () => {
  const store = makeStore();
  let calls = 0;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  axiosInstance.defaults.adapter = async config => {
    calls++;
    if (config.url === '/skills/matches') return response(config, { source: 'stored', matches: [] });
    await gate;
    return response(config, { source: 'ai', storedMatches: [], newCareers: [] });
  };
  store.dispatch(toggleSkill(skill('a')));
  let result = await store.dispatch(findStoredMatches(['a']));
  assert.equal(result.type, 'skillSet/findStoredMatches/fulfilled');
  assert.equal(store.getState().skillSet.stored.data.source, 'stored');
  assert.equal(calls, 1);

  const first = store.dispatch(discoverSkillCareers(['a']));
  const duplicate = await store.dispatch(discoverSkillCareers(['a']));
  assert.equal(duplicate.meta.condition, true);
  store.dispatch(clearSkills());
  release();
  await first;
  const state = store.getState().skillSet;
  assert.equal(calls, 2);
  assert.equal(state.ai.data, null);
  assert.equal(state.ai.requestId, null);
});

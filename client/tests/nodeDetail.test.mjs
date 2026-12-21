import test from 'node:test';
import assert from 'node:assert/strict';
import { branchViewState, isAiSuggested, storedNextSteps } from '../src/utils/nodeDetail.js';

const node = { _id: 'a', label: 'Stored node', category: 'branch' };
const child = { _id: 'b', label: 'Stored child', parentId: 'a' };

test('AI attribution uses only supported stored origin values', () => {
  assert.equal(isAiSuggested({ ...node, origin: 'search' }), true);
  assert.equal(isAiSuggested({ ...node, origin: 'expansion' }), true);
  assert.equal(isAiSuggested(node), false);
  assert.equal(isAiSuggested({ ...node, origin: 'unknown' }), false);
});

test('detail next steps require stored parentId links', () => {
  assert.deepEqual(storedNextSteps(node, [child, { ...child, _id: 'unrelated', parentId: 'other' }]), [child]);
  assert.deepEqual(storedNextSteps(null, [child]), []);
});

test('detail states distinguish unloaded, loading, failed, terminal and explicit suggestions', () => {
  assert.equal(branchViewState(null, false, {}, []), 'empty');
  assert.equal(branchViewState(node, false, {}, []), 'unloaded');
  assert.equal(branchViewState(node, false, { loading: true }, []), 'loading');
  assert.equal(branchViewState(node, false, { error: 'Offline' }, []), 'error');
  assert.equal(branchViewState(node, true, {}, []), 'terminal');
  assert.equal(branchViewState(node, true, { canGenerate: true }, []), 'suggestible');
  assert.equal(branchViewState(node, true, { generating: true, canGenerate: true }, []), 'generating');
  assert.equal(branchViewState(node, true, {}, [child]), 'available');
});

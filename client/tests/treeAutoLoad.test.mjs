import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldAutoLoadBranch } from '../src/utils/treeAutoLoad.js';

const base = {
  view: 'list',
  branchId: 'root',
  graphChildren: {},
  branches: {},
  pathRestorePending: false,
  restoreError: false,
};

test('auto-loads stored children for root in graph mode', () => {
  assert.equal(shouldAutoLoadBranch({ ...base, view: 'graph', branchId: 'root' }), true);
});

test('auto-loads stored children for non-root branches in list view', () => {
  assert.equal(shouldAutoLoadBranch({ ...base, view: 'list', branchId: 'degree-1' }), true);
  assert.equal(shouldAutoLoadBranch({ ...base, view: 'list', branchId: 'job-1' }), true);
  assert.equal(shouldAutoLoadBranch({ ...base, view: 'list', branchId: 'skill-1' }), true);
});

test('does not auto-load non-root graph branches because graph expansion controls them', () => {
  assert.equal(shouldAutoLoadBranch({ ...base, view: 'graph', branchId: 'degree-1' }), false);
});

test('waits for shared-path restoration before loading the active branch', () => {
  assert.equal(shouldAutoLoadBranch({ ...base, branchId: 'skill-1', pathRestorePending: true }), false);
});

test('does not retry automatically after a restore or branch error', () => {
  assert.equal(shouldAutoLoadBranch({ ...base, branchId: 'skill-1', restoreError: true }), false);
  assert.equal(shouldAutoLoadBranch({ ...base, branchId: 'skill-1', branches: { 'skill-1': { error: 'boom' } } }), false);
});

test('skips cached, loading and missing-branch states to prevent duplicate requests', () => {
  assert.equal(shouldAutoLoadBranch({ ...base, branchId: 'degree-1', graphChildren: { 'degree-1': [] } }), false);
  assert.equal(shouldAutoLoadBranch({ ...base, branchId: 'degree-1', branches: { 'degree-1': { loading: true } } }), false);
  assert.equal(shouldAutoLoadBranch({ ...base, branchId: null }), false);
});

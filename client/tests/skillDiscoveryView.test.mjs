import test from 'node:test';
import assert from 'node:assert/strict';
import { coverageLabel, groupByCoverage, isVerifiedStoredRelationship } from '../src/utils/skillDiscovery.js';

const item = (id, level, matched, total = 3) => ({ id, coverage: { level, matched, total } });

test('coverage labels describe selected-skill coverage', () => {
  assert.equal(coverageLabel({ matched: 2, total: 3 }), '2 of 3 selected skills');
  assert.equal(coverageLabel({ matched: 1, total: 1 }), '1 of 1 selected skill');
  assert.equal(coverageLabel(null), '');
});

test('verified relationship badges require an actual stored link', () => {
  assert.equal(isVerifiedStoredRelationship({ relationship: 'stored-link' }), true);
  assert.equal(isVerifiedStoredRelationship({ relationship: 'label-only' }), false);
  assert.equal(isVerifiedStoredRelationship(null), false);
});

test('results group into strong, combined and partial matches in that order', () => {
  const groups = groupByCoverage([
    item('partial', 'partial', 1),
    item('strong', 'strong', 3),
    item('combined', 'combined', 2),
    item('other', undefined, 0),
    item('combined-2', 'combined', 2),
  ]);
  assert.deepEqual(groups.map(group => group.id), ['strong', 'combined', 'partial', 'other']);
  assert.deepEqual(groups[0].items.map(entry => entry.id), ['strong']);
  assert.deepEqual(groups[1].items.map(entry => entry.id), ['combined', 'combined-2']);
  assert.deepEqual(groups[2].items.map(entry => entry.id), ['partial']);
  assert.deepEqual(groups[3].items.map(entry => entry.id), ['other']);
});

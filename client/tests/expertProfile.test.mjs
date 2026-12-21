import test from 'node:test';
import assert from 'node:assert/strict';
import {
  expertInitials,
  expertProfileLabel,
  expertProfileSource,
} from '../src/utils/expertProfile.js';
import {
  isApprovedExpert,
  isPendingExpert,
  isRejectedExpert,
} from '../src/utils/expertAccess.js';

test('mentor initials use stored short avatars, then fall back to name initials', () => {
  assert.equal(expertInitials({ avatar: 'ps', name: 'Dr. Priya Sharma' }), 'PS');
  assert.equal(expertInitials({ avatar: 'https://example.test/photo.jpg', name: 'Arjun Mehta' }), 'AM');
  assert.equal(expertInitials({ avatar: '', name: 'Sneha Patel' }), 'SP');
  assert.equal(expertInitials({ name: '' }), 'M');
});

test('profiles are labelled from reliable server-provided origin data only', () => {
  const demo = { name: 'Dr. Priya Sharma', field: 'Data Science & AI' };
  const uploaded = { name: 'New Mentor', isMentorUpload: true };

  assert.equal(expertProfileSource(demo), 'demo');
  assert.equal(expertProfileLabel(demo), 'Demonstration profile');
  assert.equal(expertProfileSource({ ...demo, userId: 'internal-account-id' }), 'demo');
  assert.equal(expertProfileSource(uploaded), 'mentor');
  assert.equal(expertProfileLabel(uploaded), 'Approved mentor upload');
});

test('expert access helpers keep approval explicit for legacy and rejected accounts', () => {
  assert.equal(isApprovedExpert({ role: 'expert', expertStatus: 'approved' }), true);
  assert.equal(isApprovedExpert({ role: 'expert' }), false);
  assert.equal(isApprovedExpert({ role: 'student', expertStatus: 'approved' }), false);
  assert.equal(isApprovedExpert(null), false);

  assert.equal(isPendingExpert({ expertStatus: 'pending' }), true);
  assert.equal(isPendingExpert({ expertStatus: 'none' }), false);
  assert.equal(isRejectedExpert({ expertStatus: 'rejected' }), true);
  assert.equal(isRejectedExpert({ expertStatus: 'pending' }), false);
});

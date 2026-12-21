import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLogin, validateSignup } from '../src/utils/authValidation.js';

test('login validation mirrors required email format and non-empty password', () => {
  assert.deepEqual(validateLogin({ email: 'student@example.com', password: 'x' }), {});
  assert.equal(validateLogin({ email: '', password: '' }).email, 'Email is required.');
  assert.equal(validateLogin({ email: 'not-an-email', password: 'x' }).email, 'Enter a valid email address.');
  assert.equal(validateLogin({ email: 'student@example.com', password: '' }).password, 'Password is required.');
});

test('signup validation matches the server rules for name, email and password', () => {
  assert.deepEqual(
    validateSignup({ name: 'Arjun Sharma', email: 'arjun@example.com', password: 'PathFinder1' }),
    {},
  );

  assert.equal(validateSignup({ name: ' ', email: 'a@b.co', password: 'PathFinder1' }).name, 'Name is required.');
  assert.equal(validateSignup({ name: 'A', email: 'a@b.co', password: 'PathFinder1' }).name, 'Name must be between 2 and 80 characters.');
  assert.equal(validateSignup({ name: 'A\u0000B', email: 'a@b.co', password: 'PathFinder1' }).name, 'Name contains invalid characters.');
  assert.equal(validateSignup({ name: 'Arjun', email: 'arjun@', password: 'PathFinder1' }).email, 'Enter a valid email address.');

  assert.equal(validateSignup({ name: 'Arjun', email: 'a@b.co', password: '' }).password, 'Password is required.');
  assert.equal(validateSignup({ name: 'Arjun', email: 'a@b.co', password: 'short1' }).password, 'Password must be at least 8 characters.');
  assert.equal(validateSignup({ name: 'Arjun', email: 'a@b.co', password: 'abcdefgh' }).password, 'Password must include at least one letter and one number.');
  assert.equal(validateSignup({ name: 'Arjun', email: 'a@b.co', password: '1'.repeat(8) }).password, 'Password must include at least one letter and one number.');
  assert.equal(validateSignup({ name: 'Arjun', email: 'a@b.co', password: `a1${'x'.repeat(71)}` }).password, 'Password must be at most 72 bytes.');
  assert.equal(validateSignup({ name: 'Arjun', email: 'a@b.co', password: `a1${'x'.repeat(70)}` }).password, undefined);
});

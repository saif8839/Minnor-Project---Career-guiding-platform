import test from 'node:test';
import assert from 'node:assert/strict';
import { REPORT_COPY, REPORT_LANGUAGES, reportCopy } from '../src/utils/reportLanguage.js';

const flatten = (value, prefix = '') => Object.entries(value).flatMap(([key, item]) =>
  item && typeof item === 'object'
    ? flatten(item, `${prefix}${key}.`)
    : [`${prefix}${key}`]);

const DEVANAGARI = /[\u0900-\u097F]/;

test('English and Hindi report copy expose the same keys', () => {
  assert.deepEqual(flatten(REPORT_COPY.hi).sort(), flatten(REPORT_COPY.en).sort());
  assert.deepEqual(REPORT_LANGUAGES.map(language => language.id), ['en', 'hi']);
});

test('Hindi copy covers every report section heading in Devanagari', () => {
  const hindi = reportCopy('hi');
  for (const value of [
    hindi.tabs.summary, hindi.tabs.skills, hindi.tabs.roadmap,
    hindi.careerSummary, hindi.essentialSkills, hindi.roadmap,
    hindi.estimatedTimeline, hindi.eligibility, hindi.verifyBefore,
  ]) {
    assert.match(value, DEVANAGARI);
  }
});

test('English remains the default for unknown languages', () => {
  assert.equal(reportCopy('en'), REPORT_COPY.en);
  assert.equal(reportCopy('unknown'), REPORT_COPY.en);
});

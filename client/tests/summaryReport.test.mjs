import test from 'node:test';
import assert from 'node:assert/strict';
import { nextReportTab, REPORT_TABS } from '../src/utils/reportTabs.js';

test('report tabs expose the three sections and wrap keyboard navigation', () => {
  assert.deepEqual(REPORT_TABS.map(tab => tab.label), ['Summary', 'Skills', 'Roadmap & Institutes']);
  assert.equal(nextReportTab('summary', 'ArrowRight'), 'skills');
  assert.equal(nextReportTab('skills', 'ArrowRight'), 'roadmap');
  assert.equal(nextReportTab('roadmap', 'ArrowRight'), 'summary');
  assert.equal(nextReportTab('summary', 'ArrowLeft'), 'roadmap');
  assert.equal(nextReportTab('roadmap', 'ArrowLeft'), 'skills');
  assert.equal(nextReportTab('skills', 'Home'), 'summary');
  assert.equal(nextReportTab('skills', 'End'), 'roadmap');
  assert.equal(nextReportTab('summary', 'Enter'), null);
  assert.equal(nextReportTab('missing', 'ArrowRight'), null);
});

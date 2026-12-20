import test from 'node:test';
import assert from 'node:assert/strict';
import { mentorEmbedUrl } from '../src/utils/mentorVideo.js';

test('mentor cards only use canonical YouTube embed URLs as iframe sources', () => {
  const valid = 'https://www.youtube.com/embed/ua-CiDNNj30';
  assert.equal(mentorEmbedUrl(valid), valid);
  for (const invalid of [undefined, {}, '', 'https://example.test/embed/ua-CiDNNj30',
    'https://www.youtube.com.example.test/embed/ua-CiDNNj30', `${valid}/other`, `${valid}?extra=1`]) {
    assert.equal(mentorEmbedUrl(invalid), null);
  }
});

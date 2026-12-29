import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_PAULA_AVATAR_VIDEO_COUNT,
  addPaulaAvatarVideoUrls,
  getPaulaAvatarVideoUrls,
  removePaulaAvatarVideoUrl,
} from '../src/lib/paulaAvatarMedia.js';

const A = 'https://media.example.com/a.mp4';
const B = 'https://media.example.com/b.mp4';
const C = 'https://media.example.com/c.mp4';

test('reads the new collection and includes a legacy URL without duplicates', () => {
  assert.deepEqual(getPaulaAvatarVideoUrls({
    paula_avatar_video_urls: [A, B, A],
    paula_avatar_video_url: B,
  }), [A, B]);
});

test('migrates a legacy-only setting into a one-item read result', () => {
  assert.deepEqual(getPaulaAvatarVideoUrls({ paula_avatar_video_url: A }), [A]);
});

test('ignores malformed, insecure and credential-bearing URLs', () => {
  assert.deepEqual(getPaulaAvatarVideoUrls({
    paula_avatar_video_urls: [null, 'javascript:alert(1)', 'http://example.com/a.mp4', 'https://u:p@example.com/a.mp4', A],
  }), [A]);
});

test('adds multiple valid videos while preserving order and legacy compatibility', () => {
  const original = { theme: 'dark', paula_avatar_video_url: A };
  const result = addPaulaAvatarVideoUrls(original, [B, C, B]);
  assert.deepEqual(result.paula_avatar_video_urls, [A, B, C]);
  assert.equal(result.paula_avatar_video_url, A);
  assert.equal(result.theme, 'dark');
  assert.deepEqual(original, { theme: 'dark', paula_avatar_video_url: A });
});

test('does not duplicate an existing URL', () => {
  assert.deepEqual(addPaulaAvatarVideoUrls({ paula_avatar_video_urls: [A] }, [A]), {
    paula_avatar_video_urls: [A],
    paula_avatar_video_url: A,
  });
});

test('rejects an empty batch and invalid URLs', () => {
  assert.throws(() => addPaulaAvatarVideoUrls({}, []), TypeError);
  assert.throws(() => addPaulaAvatarVideoUrls({}, ['http://example.com/video.mp4']), TypeError);
  assert.throws(() => addPaulaAvatarVideoUrls({}, ['not-a-url']), TypeError);
});

test('caps the collection at the configured maximum', () => {
  const urls = Array.from({ length: MAX_PAULA_AVATAR_VIDEO_COUNT }, (_, index) => `https://media.example.com/${index}.mp4`);
  const full = addPaulaAvatarVideoUrls({}, urls);
  assert.equal(full.paula_avatar_video_urls.length, MAX_PAULA_AVATAR_VIDEO_COUNT);
  assert.throws(() => addPaulaAvatarVideoUrls(full, ['https://media.example.com/extra.mp4']), RangeError);
});

test('removes one video and promotes the next URL to the legacy field', () => {
  const result = removePaulaAvatarVideoUrl({
    paula_avatar_video_urls: [A, B, C],
    paula_avatar_video_url: A,
  }, A);
  assert.deepEqual(result.paula_avatar_video_urls, [B, C]);
  assert.equal(result.paula_avatar_video_url, B);
});

test('clears the legacy field after removing the last video', () => {
  const result = removePaulaAvatarVideoUrl({ paula_avatar_video_url: A }, A);
  assert.deepEqual(result.paula_avatar_video_urls, []);
  assert.equal(result.paula_avatar_video_url, '');
});

test('rejects removal with an invalid URL', () => {
  assert.throws(() => removePaulaAvatarVideoUrl({ paula_avatar_video_url: A }, 'javascript:alert(1)'), TypeError);
});

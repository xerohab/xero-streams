import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePlaybackMediaUrl as resolve } from '../src/lib/playbackMediaUrl.js';

test('hosted movie and TV MKV links resolve to same-name streaming MP4 companions', () => {
  assert.equal(resolve('https://vids2.hab-lounge.com/movies/a%20b/Film.MKV'), 'https://vids2.hab-lounge.com/movies/a%20b/Film.mp4');
  assert.equal(resolve('https://vids2.hab-lounge.com/tvshows/season/episode.mkv#t=20'), 'https://vids2.hab-lounge.com/tvshows/season/episode.mp4#t=20');
});

test('other hosts, signed URLs, non-media paths and existing media types remain untouched', () => {
  for (const url of [
    'https://other.example/movies/a.mkv',
    'https://vids2.hab-lounge.com.evil.example/movies/a.mkv',
    'https://vids2.hab-lounge.com/movies/a.mkv?token=abc',
    'https://vids2.hab-lounge.com/subtitles/a.mkv',
    'https://vids2.hab-lounge.com/movies/a.mp4',
    'https://vids2.hab-lounge.com/movies/a.m3u8',
    'https://vids2.hab-lounge.com/movies/a.webm',
    'http://vids2.hab-lounge.com/movies/a.mkv',
    'https://user@vids2.hab-lounge.com/movies/a.mkv',
    'https://youtu.be/example',
    null,
  ]) assert.equal(resolve(url), url);
});

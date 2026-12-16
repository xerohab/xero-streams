import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Input, BlobSource, MP4 } from 'mediabunny';
import { isMkv, prepareVideoFile, uploadVideoFile, VIDEO_FILE_ACCEPT } from '../src/lib/videoUpload.js';

test('MKV selection works regardless of extension case or browser MIME type', () => {
  assert.match(VIDEO_FILE_ACCEPT, /\.mkv/);
  assert.equal(isMkv(new File(['x'], 'film.MKV')), true);
  assert.equal(isMkv(new File(['x'], 'film', { type: 'video/x-matroska' })), true);
  assert.equal(isMkv(new File(['x'], 'film.mp4', { type: 'video/mp4' })), false);
});

test('MKV with H.264 and AAC is converted and uploaded as a fast-start MP4', async () => {
  const file = new File([await readFile(new URL('./fixtures/mkv-avc-aac.mkv', import.meta.url))], 'Test.MKV');
  const stages = [];
  let uploaded;
  const url = await uploadVideoFile(file, async ({ file: prepared }) => {
    uploaded = prepared;
    return { file_url: 'https://example.test/test.mp4' };
  }, status => stages.push(status));
  assert.equal(url, 'https://example.test/test.mp4');
  assert.equal(uploaded.name, 'Test.mp4');
  assert.equal(uploaded.type, 'video/mp4');
  assert.ok(stages.some(status => status.startsWith('Converting MKV')));
  assert.equal(stages.at(-1), 'Uploading video…');

  const bytes = Buffer.from(await uploaded.arrayBuffer());
  assert.equal(bytes.toString('ascii', 4, 8), 'ftyp');
  const topLevelBoxes = [];
  for (let offset = 0; offset + 8 <= bytes.length;) {
    const size = bytes.readUInt32BE(offset);
    assert.ok(size >= 8 && offset + size <= bytes.length);
    topLevelBoxes.push(bytes.toString('ascii', offset + 4, offset + 8));
    offset += size;
  }
  assert.ok(topLevelBoxes.includes('moov'));
  assert.ok(topLevelBoxes.includes('mdat'));
  assert.ok(topLevelBoxes.indexOf('moov') < topLevelBoxes.indexOf('mdat'));
  const input = new Input({ source: new BlobSource(uploaded), formats: [MP4] });
  try {
    assert.equal(await (await input.getPrimaryVideoTrack()).getCodec(), 'avc');
    assert.equal(await (await input.getPrimaryAudioTrack()).getCodec(), 'aac');
    assert.ok(await input.computeDuration() >= 0.9);
  } finally { input.dispose(); }
});

test('existing MP4 uploads use the original file and validate upload response', async () => {
  const file = new File(['test'], 'film.mp4', { type: 'video/mp4' });
  assert.equal(await prepareVideoFile(file), file);
  await assert.rejects(uploadVideoFile(file, async payload => {
    assert.equal(payload.file, file);
    return {};
  }), /did not return a video URL/);
});

test('empty or invalid MKV cannot be published as a successful upload', async () => {
  let uploadCalls = 0;
  const upload = async () => { uploadCalls++; return { file_url: 'fake' }; };
  await assert.rejects(uploadVideoFile(new File([], 'empty.mkv'), upload), /empty/);
  await assert.rejects(uploadVideoFile(new File(['not a matroska file'], 'invalid.mkv'), upload));
  assert.equal(uploadCalls, 0);
});

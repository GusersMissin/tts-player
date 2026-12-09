const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { encodeWav } = require('../wav');
const settings = require('../settings');

test('encodeWav는 16bit mono WAV 헤더와 잘린(clamp) 샘플을 쓴다', () => {
  const buf = encodeWav(Float32Array.of(0, 1, -1, 2), 44100);
  assert.strictEqual(buf.toString('ascii', 0, 4), 'RIFF');
  assert.strictEqual(buf.toString('ascii', 8, 12), 'WAVE');
  assert.strictEqual(buf.readUInt16LE(22), 1);
  assert.strictEqual(buf.readUInt32LE(24), 44100);
  assert.strictEqual(buf.readUInt16LE(34), 16);
  assert.strictEqual(buf.readUInt32LE(40), 8);
  assert.deepStrictEqual([0, 1, 2, 3].map((i) => buf.readInt16LE(44 + i * 2)), [0, 32767, -32767, 32767]);
});

test('normalize는 빠지거나 잘못된 값을 기본값으로 채운다', () => {
  const s = settings.normalize({ engine: 'nope', supertonic: { steps: 999, speed: 'x' }, server: { url: '  http://a/b  ' } });
  assert.strictEqual(s.engine, 'supertonic');
  assert.strictEqual(s.supertonic.steps, 30);
  assert.strictEqual(s.supertonic.speed, 1.05);
  assert.strictEqual(s.server.url, 'http://a/b');
  assert.strictEqual(s.server.user, 'tts-player');
});

test('normalize: 가상 마이크는 기본으로 꺼져 있고, 잘못된 값은 기본값으로', () => {
  assert.deepStrictEqual(settings.normalize().mic, { enabled: false, device: '', monitor: true });
  const s = settings.normalize({ mic: { enabled: 'yes', device: ' CABLE Input ', monitor: false } });
  assert.deepStrictEqual(s.mic, { enabled: false, device: 'CABLE Input', monitor: false });
  assert.strictEqual(settings.normalize({ mic: { enabled: true } }).mic.enabled, true);
});

test('기본값에는 서버 주소가 없다', () => {
  assert.strictEqual(settings.DEFAULTS.server.url, '');
});

test('load/save: 파일이 없으면 firstRun, 저장 후에는 그대로 읽힌다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tts-settings-'));
  const file = path.join(dir, 'settings.json');
  try {
    assert.strictEqual(settings.load(file).firstRun, true);
    settings.save(file, { engine: 'server', server: { url: 'http://127.0.0.1:8100/api/tts' } });
    const { settings: s, firstRun } = settings.load(file);
    assert.strictEqual(firstRun, false);
    assert.strictEqual(s.engine, 'server');
    assert.strictEqual(s.server.url, 'http://127.0.0.1:8100/api/tts');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

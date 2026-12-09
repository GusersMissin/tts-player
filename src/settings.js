// 설정 파일(JSON) 읽기·쓰기. 위치: <userData>/settings.json
const fs = require('fs');

const ENGINES = ['supertonic', 'server', 'system'];

const DEFAULTS = Object.freeze({
  engine: 'supertonic',
  server: { url: '', user: 'tts-player' },
  supertonic: { voice: 'F1', lang: 'auto', steps: 8, speed: 1.05 },
  system: { voice: '', rate: 1 },
  // 가상 마이크: 가상 오디오 케이블(VB-CABLE, BlackHole 등)로 재생해 다른 앱에서 마이크처럼 쓴다
  mic: { enabled: false, device: '', monitor: true },
});

const clamp = (v, min, max, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const str = (v, fallback) => (typeof v === 'string' ? v.trim() : fallback);

// 잘못되었거나 빠진 값을 기본값으로 채운다
function normalize(raw = {}) {
  const d = DEFAULTS;
  const s = raw.server || {}, st = raw.supertonic || {}, sy = raw.system || {}, mic = raw.mic || {};
  return {
    engine: ENGINES.includes(raw.engine) ? raw.engine : d.engine,
    server: { url: str(s.url, d.server.url), user: str(s.user, d.server.user) || d.server.user },
    supertonic: {
      voice: str(st.voice, d.supertonic.voice) || d.supertonic.voice,
      lang: str(st.lang, d.supertonic.lang) || d.supertonic.lang,
      steps: Math.round(clamp(st.steps, 1, 30, d.supertonic.steps)),
      speed: clamp(st.speed, 0.7, 2.0, d.supertonic.speed),
    },
    system: { voice: str(sy.voice, d.system.voice), rate: clamp(sy.rate, 0.5, 2.0, d.system.rate) },
    mic: {
      enabled: typeof mic.enabled === 'boolean' ? mic.enabled : d.mic.enabled,
      device: str(mic.device, d.mic.device), // 장치 이름(label). deviceId는 바뀔 수 있어 이름으로 찾는다
      monitor: typeof mic.monitor === 'boolean' ? mic.monitor : d.mic.monitor,
    },
  };
}

function load(file) {
  try {
    return { settings: normalize(JSON.parse(fs.readFileSync(file, 'utf8'))), firstRun: false };
  } catch {
    return { settings: normalize(), firstRun: !fs.existsSync(file) };
  }
}

function save(file, settings) {
  const s = normalize(settings);
  fs.writeFileSync(file, JSON.stringify(s, null, 2), 'utf8');
  return s;
}

module.exports = { load, save, normalize, DEFAULTS, ENGINES };

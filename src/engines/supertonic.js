// Supertonic-3 로컬 엔진 (onnxruntime-node, CPU).
// 추론 순서는 공식 Python 패키지(supertonic 1.3.1)의 core.Supertonic 과 같다.
// Ported from supertonic-py, Copyright (c) 2025 Supertone Inc., MIT License.
// See THIRD_PARTY_NOTICES.md.
const fs = require('fs');
const path = require('path');
const { preprocess, chunkText, detectLang, toIds } = require('./supertonic-text');
const { encodeWav } = require('../wav');

const REPO = 'Supertone/supertonic-3';
const REVISION = '724fb5abbf5502583fb520898d45929e62f02c0b'; // Python 패키지 1.3.1 이 고정한 커밋
const VOICES = ['F1', 'F2', 'F3', 'F4', 'F5', 'M1', 'M2', 'M3', 'M4', 'M5'];
const FILES = [
  'LICENSE',
  'onnx/tts.json',
  'onnx/unicode_indexer.json',
  'onnx/duration_predictor.onnx',
  'onnx/text_encoder.onnx',
  'onnx/vector_estimator.onnx',
  'onnx/vocoder.onnx',
  ...VOICES.map((v) => `voice_styles/${v}.json`),
];
const SILENCE_SEC = 0.3;

let ort = null;
function loadOrt() {
  if (!ort) ort = require('onnxruntime-node'); // 지원하지 않는 플랫폼(예: Intel Mac)에서는 여기서 실패
  return ort;
}

function isSupported() {
  try { loadOrt(); return true; } catch { return false; }
}

class SupertonicEngine {
  constructor(modelDir) {
    this.modelDir = modelDir;
    this.model = null;      // 로드된 세션 (Promise)
    this.download = null;   // 진행 중인 다운로드 (Promise)
    this.styles = new Map();
  }

  isDownloaded() {
    return FILES.every((f) => fs.existsSync(path.join(this.modelDir, f)));
  }

  // 빠진 파일만 내려받는다. onProgress({ received, total })
  downloadModel(onProgress = () => {}) {
    if (this.download) return this.download;
    this.download = this.#download(onProgress).finally(() => { this.download = null; });
    return this.download;
  }

  async #download(onProgress) {
    const base = `https://huggingface.co/${REPO}/resolve/${REVISION}/`;
    const missing = FILES.filter((f) => !fs.existsSync(path.join(this.modelDir, f)));
    // 전체 크기를 먼저 알아 진행률을 낸다
    const sizes = await Promise.all(missing.map(async (f) => {
      const res = await fetch(base + f, { method: 'HEAD', redirect: 'follow' });
      if (!res.ok) throw new Error(`모델 파일 확인 실패 (${res.status}): ${f}`);
      return Number(res.headers.get('content-length')) || 0;
    }));
    const total = sizes.reduce((a, b) => a + b, 0);
    let received = 0;
    onProgress({ received, total });
    for (const f of missing) {
      const dest = path.join(this.modelDir, f);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const res = await fetch(base + f, { redirect: 'follow' });
      if (!res.ok) throw new Error(`모델 다운로드 실패 (${res.status}): ${f}`);
      const tmp = `${dest}.part`;
      const out = fs.createWriteStream(tmp);
      try {
        for await (const chunk of res.body) {
          if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
          received += chunk.length;
          // 작은 JSON 은 압축된 크기로 보고되기도 해서 total 을 살짝 넘을 수 있다
          onProgress({ received: Math.min(received, total), total });
        }
        await new Promise((resolve, reject) => out.end((err) => (err ? reject(err) : resolve())));
      } catch (err) {
        out.destroy();
        fs.rmSync(tmp, { force: true });
        throw err;
      }
      fs.renameSync(tmp, dest);
    }
  }

  deleteModel() {
    this.model = null;
    this.styles.clear();
    fs.rmSync(this.modelDir, { recursive: true, force: true });
  }

  load() {
    if (!this.model) {
      this.model = this.#load().catch((err) => { this.model = null; throw err; });
    }
    return this.model;
  }

  async #load() {
    const o = loadOrt();
    const p = (f) => path.join(this.modelDir, f);
    const readJson = (f) => JSON.parse(fs.readFileSync(p(f), 'utf8'));
    const cfg = readJson('onnx/tts.json');
    const opts = { executionProviders: ['cpu'], graphOptimizationLevel: 'all' };
    const [dp, textEnc, vectorEst, vocoder] = await Promise.all(
      ['duration_predictor', 'text_encoder', 'vector_estimator', 'vocoder']
        .map((n) => o.InferenceSession.create(p(`onnx/${n}.onnx`), opts)),
    );
    return {
      dp, textEnc, vectorEst, vocoder,
      indexer: readJson('onnx/unicode_indexer.json'),
      sampleRate: cfg.ae.sample_rate,
      chunkSize: cfg.ae.base_chunk_size * cfg.ttl.chunk_compress_factor,
      latentDim: cfg.ttl.latent_dim * cfg.ttl.chunk_compress_factor,
    };
  }

  #style(voice) {
    if (!VOICES.includes(voice)) throw new Error(`알 수 없는 목소리: ${voice}`);
    if (!this.styles.has(voice)) {
      const o = loadOrt();
      const json = JSON.parse(fs.readFileSync(path.join(this.modelDir, `voice_styles/${voice}.json`), 'utf8'));
      const tensor = (s) => new o.Tensor('float32', Float32Array.from(s.data.flat(Infinity)), s.dims);
      this.styles.set(voice, { ttl: tensor(json.style_ttl), dp: tensor(json.style_dp) });
    }
    return this.styles.get(voice);
  }

  // 한 덩어리(chunk) 합성 → Float32Array
  async #run(m, style, ids, steps, speed) {
    const o = loadOrt();
    const L = ids.length;
    const textIds = new o.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, L]);
    const textMask = new o.Tensor('float32', new Float32Array(L).fill(1), [1, 1, L]);

    const { [m.dp.outputNames[0]]: durOut } = await m.dp.run({ text_ids: textIds, style_dp: style.dp, text_mask: textMask });
    const duration = durOut.data[0] / speed;
    const { [m.textEnc.outputNames[0]]: textEmb } = await m.textEnc.run({ text_ids: textIds, style_ttl: style.ttl, text_mask: textMask });

    const wavLen = Math.floor(duration * m.sampleRate);
    const latentLen = Math.floor((duration * m.sampleRate + m.chunkSize - 1) / m.chunkSize);
    const validLen = Math.ceil(wavLen / m.chunkSize);
    const maskData = new Float32Array(latentLen);
    for (let i = 0; i < latentLen; i++) maskData[i] = i < validLen ? 1 : 0;
    const latentMask = new o.Tensor('float32', maskData, [1, 1, latentLen]);

    let xt = new Float32Array(m.latentDim * latentLen);
    for (let d = 0; d < m.latentDim; d++) {
      for (let i = 0; i < latentLen; i++) xt[d * latentLen + i] = randn() * maskData[i];
    }
    const totalStep = new o.Tensor('float32', Float32Array.of(steps), [1]);
    for (let step = 0; step < steps; step++) {
      const out = await m.vectorEst.run({
        noisy_latent: new o.Tensor('float32', xt, [1, m.latentDim, latentLen]),
        text_emb: textEmb,
        style_ttl: style.ttl,
        text_mask: textMask,
        latent_mask: latentMask,
        current_step: new o.Tensor('float32', Float32Array.of(step), [1]),
        total_step: totalStep,
      });
      xt = out[m.vectorEst.outputNames[0]].data;
    }
    const out = await m.vocoder.run({ latent: new o.Tensor('float32', xt, [1, m.latentDim, latentLen]) });
    const wav = out[m.vocoder.outputNames[0]].data;
    return wav.subarray(0, Math.min(wav.length, wavLen));
  }

  // text → WAV 바이트. opts: { voice, lang('auto'|코드), steps, speed }
  async synthesize(text, { voice = 'F1', lang = 'auto', steps = 8, speed = 1.05 } = {}) {
    if (!this.isDownloaded()) throw new Error('Supertonic 모델이 없습니다. 설정에서 내려받으세요.');
    const m = await this.load();
    const style = this.#style(voice);
    const effLang = lang === 'auto' ? detectLang(text) : lang;
    const chunks = chunkText(text, effLang === 'ko' ? 120 : 300);
    if (chunks.length === 0) throw new Error('읽을 내용이 없습니다');

    const parts = [];
    for (const chunk of chunks) {
      const { ids, dropped } = toIds(preprocess(chunk, effLang), m.indexer);
      if (dropped.length) console.warn('[supertonic] 지원하지 않는 글자 제외:', dropped.join(''));
      parts.push(await this.#run(m, style, ids, steps, speed));
    }
    const silence = Math.floor(SILENCE_SEC * m.sampleRate);
    const total = parts.reduce((n, p) => n + p.length, 0) + silence * (parts.length - 1);
    const all = new Float32Array(total);
    let offset = 0;
    parts.forEach((p, i) => {
      all.set(p, offset);
      offset += p.length + (i < parts.length - 1 ? silence : 0);
    });
    return encodeWav(all, m.sampleRate);
  }
}

// 표준정규분포 난수 (Box-Muller)
function randn() {
  let u = 0;
  while (u === 0) u = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
}

module.exports = { SupertonicEngine, isSupported, VOICES, FILES };

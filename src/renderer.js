const history = document.getElementById('history');
const empty = document.getElementById('empty');
const form = document.getElementById('composer');
const input = document.getElementById('input');
const stopBtn = document.getElementById('stop');
const engineLabel = document.getElementById('engine-label');

const audio = new Audio();        // 기본 스피커. 가상 마이크를 켜면 가상 오디오 장치
const monitorAudio = new Audio(); // 가상 마이크를 켰을 때 "내 스피커로도 듣기"
let playingItem = null;
let state = null; // settings:get 결과

// ───────── 가상 마이크 ─────────

// 가상 오디오 케이블 드라이버가 만드는 재생 장치 이름
const VIRTUAL_DEVICE = /CABLE|VB-Audio|Voicemeeter|BlackHole|Loopback|Soundflower/i;
// 여러 개면 보통 쓰는 장치를 먼저 (VB-CABLE은 "CABLE In 16ch"도 함께 생긴다)
const PREFERRED_DEVICE = /CABLE Input|BlackHole 2ch/i;
const micBtn = document.getElementById('mic-mode');
let virtualDevices = []; // [{ deviceId, label }]

async function refreshDevices() {
  try {
    const list = await navigator.mediaDevices.enumerateDevices();
    virtualDevices = list.filter((d) => d.kind === 'audiooutput'
      && !['default', 'communications'].includes(d.deviceId) && VIRTUAL_DEVICE.test(d.label))
      .sort((a, b) => PREFERRED_DEVICE.test(b.label) - PREFERRED_DEVICE.test(a.label));
  } catch {
    virtualDevices = [];
  }
  updateMicUi();
}
navigator.mediaDevices.addEventListener('devicechange', refreshDevices);

// 저장된 장치를 우선, 없으면 처음 찾은 가상 장치
function micDevice() {
  return virtualDevices.find((d) => d.label === state.settings.mic.device) || virtualDevices[0] || null;
}

function updateMicUi() {
  if (!state) return;
  const on = state.settings.mic.enabled;
  micBtn.setAttribute('aria-pressed', on);
  micBtn.title = !virtualDevices.length
    ? '가상 오디오 드라이버(VB-CABLE, BlackHole)를 설치하면 쓸 수 있습니다. 누르면 설정을 엽니다.'
    : on ? `가상 마이크 켜짐 → ${micDevice().label}` : 'TTS 소리를 가상 마이크로 보냅니다';
}

micBtn.addEventListener('click', async () => {
  // 목록은 devicechange로 갱신된다. 없을 때만 다시 찾는다 (드라이버를 막 설치한 경우)
  if (!virtualDevices.length) await refreshDevices();
  if (!virtualDevices.length) { // 드라이버가 없으면 켜지 않고 안내를 보여 준다
    openSettings();
    document.getElementById('mic-panel').scrollIntoView({ block: 'start' });
    return;
  }
  stop();
  const mic = state.settings.mic;
  state.settings = await window.tts.setSettings({
    ...state.settings, mic: { ...mic, enabled: !mic.enabled, device: mic.device || micDevice().label },
  });
  updateMicUi();
  input.focus();
});

// 재생 장치를 정한다. 반환값: 마이크 장치(없으면 null)
async function routeOutput() {
  const dev = state.settings.mic.enabled ? micDevice() : null;
  try {
    await audio.setSinkId(dev ? dev.deviceId : '');
    return dev;
  } catch {
    await audio.setSinkId('').catch(() => {});
    return null;
  }
}

// ───────── 기록 · 재생 ─────────

function setState(item, s, note = '') {
  item.dataset.state = s;
  item.querySelector('.note').textContent = note;
}

function stop() {
  audio.pause();
  monitorAudio.pause();
  if (playingItem) setState(playingItem, 'ready');
  playingItem = null;
}

async function play(item) {
  if (!item.audioUrl) return;
  stop();
  playingItem = item;
  setState(item, 'playing', '재생 중');
  const dev = await routeOutput();
  if (playingItem !== item) return; // 장치를 고르는 사이 다른 기록 재생·정지
  const monitor = dev && state.settings.mic.monitor;
  let note = '재생 중';
  if (dev) note = monitor ? '마이크로 보내는 중 · 스피커로도 재생' : '마이크로 보내는 중';
  else if (state.settings.mic.enabled) note = '가상 마이크 장치를 찾지 못해 스피커로 재생 중';
  setState(item, 'playing', note);
  audio.src = item.audioUrl;
  const plays = [audio.play()];
  if (monitor) {
    monitorAudio.src = item.audioUrl;
    plays.push(monitorAudio.play());
  }
  Promise.all(plays).catch((err) => {
    if (err.name === 'AbortError') return; // 다른 기록 재생·정지로 끊긴 것: 오류 아님
    if (playingItem === item) stop();
    setState(item, 'ready', `재생 실패: ${err.message}`);
  });
}

audio.addEventListener('ended', () => {
  if (playingItem) setState(playingItem, 'ready');
  playingItem = null;
});

function addItem(text) {
  empty.hidden = true;
  const item = document.createElement('button');
  item.type = 'button';
  item.className = 'item';
  const time = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  item.innerHTML = '<span class="text"></span><span class="meta"><span class="note"></span><time></time></span>';
  item.querySelector('.text').textContent = text;
  item.querySelector('time').textContent = time;
  item.addEventListener('click', () => {
    if (selecting) toggleSelected(item);
    else if (item.dataset.state === 'error') synthesize(item, text);
    else if (item.dataset.state === 'loading') return;
    else if (item === playingItem) stop();
    else play(item);
  });
  history.append(item);
  history.scrollTop = history.scrollHeight;
  updateSelectionUi();
  return item;
}

async function synthesize(item, text) {
  setState(item, 'loading', '음성 생성 중…');
  try {
    const bytes = await window.tts.synthesize(text);
    if (!item.isConnected) return; // 생성 중에 지운 기록
    item.audioUrl = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
    if (selecting) setState(item, 'ready');
    else play(item);
  } catch (err) {
    if (!item.isConnected) return;
    const msg = String(err.message).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
    setState(item, 'error', `${msg} · 눌러서 다시 시도`);
  }
}

// ───────── 선택 삭제 ─────────

const bar = document.getElementById('bar');
const selectModeBtn = document.getElementById('select-mode');
const selectCount = document.getElementById('select-count');
const selectAllBtn = document.getElementById('select-all');
const deleteSelectedBtn = document.getElementById('delete-selected');
let selecting = false;

const items = () => [...history.querySelectorAll('.item')];
const selectedItems = () => items().filter((i) => i.classList.contains('selected'));

function setSelecting(on) {
  selecting = on && items().length > 0;
  document.body.classList.toggle('selecting', selecting);
  bar.querySelector('.bar-normal').hidden = selecting;
  bar.querySelector('.bar-select').hidden = !selecting;
  if (selecting) stop();
  else for (const i of items()) i.classList.remove('selected');
  updateSelectionUi();
  if (!selecting) input.focus();
}

function toggleSelected(item) {
  item.classList.toggle('selected');
  item.setAttribute('aria-pressed', item.classList.contains('selected'));
  updateSelectionUi();
}

function updateSelectionUi() {
  const all = items().length;
  const n = selectedItems().length;
  selectModeBtn.disabled = all === 0;
  selectCount.textContent = `${n}개 선택`;
  deleteSelectedBtn.disabled = n === 0;
  deleteSelectedBtn.textContent = n ? `삭제 (${n})` : '삭제';
  selectAllBtn.textContent = n === all && all > 0 ? '선택 해제' : '전체 선택';
}

function removeItems(list) {
  for (const item of list) {
    if (item === playingItem) stop();
    if (item.audioUrl) URL.revokeObjectURL(item.audioUrl);
    item.remove();
  }
  empty.hidden = items().length > 0;
  if (items().length === 0) setSelecting(false);
  else updateSelectionUi();
}

selectModeBtn.addEventListener('click', () => setSelecting(true));
document.getElementById('select-done').addEventListener('click', () => setSelecting(false));
selectAllBtn.addEventListener('click', () => {
  const selectAll = selectedItems().length !== items().length;
  for (const i of items()) {
    i.classList.toggle('selected', selectAll);
    i.setAttribute('aria-pressed', selectAll);
  }
  updateSelectionUi();
});
deleteSelectedBtn.addEventListener('click', () => removeItems(selectedItems()));

document.addEventListener('keydown', (e) => {
  if (!selecting || document.getElementById('settings').open) return;
  if (e.key === 'Escape') setSelecting(false);
  if (e.key === 'Delete' && selectedItems().length) removeItems(selectedItems());
});

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  input.focus();
  synthesize(addItem(text), text);
});

input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    form.requestSubmit();
  }
});

stopBtn.addEventListener('click', () => {
  stop();
  input.focus();
});

// ───────── 설정 ─────────

const dialog = document.getElementById('settings');
const sForm = document.getElementById('settings-form');
const f = sForm.elements;
const modelStatus = document.getElementById('model-status');
const modelProgress = document.getElementById('model-progress');
const downloadBtn = document.getElementById('model-download');
const deleteBtn = document.getElementById('model-delete');

const ENGINE_NAMES = { supertonic: 'Supertonic', server: 'TTS 서버', system: 'OS 기본 음성' };
const VOICE_NAMES = { F: '여성', M: '남성' };
const LANGS = ['auto', 'ko', 'en', 'ja', 'ar', 'bg', 'cs', 'da', 'de', 'el', 'es', 'et', 'fi', 'fr', 'hi', 'hr',
  'hu', 'id', 'it', 'lt', 'lv', 'nl', 'pl', 'pt', 'ro', 'ru', 'sk', 'sl', 'sv', 'tr', 'uk', 'vi', 'na'];
const langName = new Intl.DisplayNames(['ko'], { type: 'language' });

const mb = (n) => `${Math.round(n / 1024 / 1024)}MB`;

function updateLabel() {
  const s = state.settings;
  let detail = '';
  if (s.engine === 'supertonic') detail = s.supertonic.voice;
  if (s.engine === 'server') {
    try { detail = new URL(s.server.url).host; } catch { detail = '주소 미설정'; }
  }
  if (s.engine === 'system') detail = s.system.voice || '시스템 기본';
  engineLabel.textContent = `${ENGINE_NAMES[s.engine]} · ${detail}`;
}

function showPanel() {
  const engine = f.engine.value;
  for (const p of sForm.querySelectorAll('.panel[data-engine]')) p.hidden = p.dataset.engine !== engine;
}

function updateModelStatus(progress) {
  const st = state.supertonic;
  if (!st.supported) {
    modelStatus.textContent = '이 기기에서는 지원하지 않습니다 (Windows x64/arm64, Apple Silicon Mac 지원)';
    downloadBtn.hidden = deleteBtn.hidden = true;
    return;
  }
  if (progress && !progress.done) {
    st.downloading = true;
    const ratio = progress.total ? progress.received / progress.total : 0;
    modelProgress.hidden = false;
    modelProgress.value = ratio;
    modelStatus.textContent = `내려받는 중 ${Math.floor(ratio * 100)}% (${mb(progress.received)} / ${mb(progress.total)})`;
  } else if (progress?.done) {
    st.downloading = false;
    st.downloaded = true;
    modelProgress.hidden = true;
  }
  if (!st.downloading) {
    modelStatus.textContent = st.downloaded ? '모델 준비됨' : '모델 없음 (약 385MB, 처음 재생할 때 자동으로 내려받음)';
  }
  downloadBtn.hidden = st.downloaded;
  downloadBtn.disabled = st.downloading;
  deleteBtn.hidden = !st.downloaded || st.downloading;
}

async function loadSystemVoices() {
  const select = document.getElementById('sy-voice');
  const hint = document.getElementById('sy-hint');
  if (!state.systemSupported) {
    hint.textContent = '이 운영체제에서는 지원하지 않습니다.';
    return;
  }
  hint.textContent = state.platform === 'darwin'
    ? '목소리 추가: 시스템 설정 → 손쉬운 사용 → 읽기 및 말하기'
    : '목소리 추가: 설정 → 시간 및 언어 → 음성';
  try {
    const voices = await window.tts.systemVoices();
    select.length = 1;
    for (const v of voices) select.add(new Option(`${v.name} (${v.lang})`, v.name));
    select.value = state.settings.system.voice;
  } catch (err) {
    hint.textContent = `목소리 목록을 불러오지 못했습니다: ${err.message}`;
  }
}

function fillForm() {
  const s = state.settings;
  f.engine.value = s.engine;
  f['st-voice'].value = s.supertonic.voice;
  f['st-lang'].value = s.supertonic.lang;
  f['st-steps'].value = s.supertonic.steps;
  f['st-speed'].value = s.supertonic.speed;
  f['sv-url'].value = s.server.url;
  f['sv-url'].setCustomValidity('');
  f['sv-user'].value = s.server.user;
  f['sy-voice'].value = s.system.voice;
  f['sy-rate'].value = s.system.rate;
  fillMicDevices();
  f['mic-monitor'].checked = s.mic.monitor;
  syncOutputs();
  showPanel();
  updateModelStatus();
}

function fillMicDevices() {
  const select = f['mic-device'];
  const hint = document.getElementById('mic-hint');
  select.length = 0;
  for (const d of virtualDevices) select.add(new Option(d.label, d.label));
  const found = virtualDevices.length > 0;
  if (!found) select.add(new Option('가상 오디오 장치 없음', ''));
  else select.value = micDevice().label;
  select.disabled = f['mic-monitor'].disabled = !found;
  hint.textContent = found
    ? '다른 앱의 마이크 입력은 짝이 되는 장치로 고르세요 (VB-CABLE: "CABLE Output", BlackHole: 같은 이름). 켜고 끄기는 위쪽 🎙 버튼.'
    : '가상 오디오 장치를 찾지 못했습니다. 드라이버를 설치한 뒤 이 창을 다시 여세요.';
}

function syncOutputs() {
  document.getElementById('st-speed-out').textContent = `${Number(f['st-speed'].value).toFixed(2)}×`;
  document.getElementById('sy-rate-out').textContent = `${Number(f['sy-rate'].value).toFixed(1)}×`;
}

function readForm() {
  return {
    engine: f.engine.value,
    server: { url: f['sv-url'].value, user: f['sv-user'].value },
    supertonic: {
      voice: f['st-voice'].value, lang: f['st-lang'].value,
      steps: Number(f['st-steps'].value), speed: Number(f['st-speed'].value),
    },
    system: { voice: f['sy-voice'].value, rate: Number(f['sy-rate'].value) },
    mic: {
      enabled: state.settings.mic.enabled, // 켜고 끄기는 헤더 버튼에서
      device: f['mic-device'].value || state.settings.mic.device,
      monitor: f['mic-monitor'].checked,
    },
  };
}

function isHttpUrl(value) {
  try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; }
}

function openSettings() {
  fillForm();
  loadSystemVoices();
  if (!dialog.open) dialog.showModal();
  refreshDevices().then(fillMicDevices); // 드라이버를 막 설치한 경우를 위해 다시 찾는다
}

async function init() {
  state = await window.tts.getSettings();
  const voiceSel = document.getElementById('st-voice');
  for (const v of state.supertonic.voices) {
    voiceSel.add(new Option(`${VOICE_NAMES[v[0]] || ''} ${v.slice(1)} (${v})`, v));
  }
  const langSel = document.getElementById('st-lang');
  for (const code of LANGS) {
    const label = code === 'auto' ? '자동 (글자로 판단)' : code === 'na' ? '기타 (언어 무관)' : `${langName.of(code)} (${code})`;
    langSel.add(new Option(label, code));
  }
  updateLabel();
  await refreshDevices();
  if (state.firstRun) openSettings();
}

document.getElementById('open-settings').addEventListener('click', openSettings);
document.getElementById('settings-cancel').addEventListener('click', () => dialog.close());
sForm.addEventListener('change', (e) => {
  if (e.target.name === 'engine') showPanel();
});
sForm.addEventListener('input', syncOutputs);
sForm.addEventListener('submit', async (e) => {
  const next = readForm();
  // 서버 엔진을 고른 경우에만 주소를 검사한다 (숨겨진 칸 때문에 저장이 막히지 않도록)
  if (next.engine === 'server' && !isHttpUrl(next.server.url)) {
    e.preventDefault();
    f['sv-url'].setCustomValidity('http:// 또는 https:// 로 시작하는 주소를 입력하세요');
    f['sv-url'].reportValidity();
    return;
  }
  state.settings = await window.tts.setSettings(next);
  state.firstRun = false;
  updateLabel();
  updateMicUi();
  input.focus();
});
f['sv-url'].addEventListener('input', () => f['sv-url'].setCustomValidity(''));

downloadBtn.addEventListener('click', async () => {
  downloadBtn.disabled = true;
  try {
    await window.tts.downloadModel();
  } catch (err) {
    state.supertonic.downloading = false;
    updateModelStatus();
    modelStatus.textContent = `다운로드 실패: ${String(err.message).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')}`;
    modelProgress.hidden = true;
  }
});
// 실수로 누르지 않게 두 번 눌러야 지운다
deleteBtn.addEventListener('click', async () => {
  if (!deleteBtn.dataset.confirm) {
    deleteBtn.dataset.confirm = '1';
    deleteBtn.textContent = '한 번 더 누르면 삭제';
    setTimeout(() => { delete deleteBtn.dataset.confirm; deleteBtn.textContent = '삭제'; }, 3000);
    return;
  }
  delete deleteBtn.dataset.confirm;
  deleteBtn.textContent = '삭제';
  await window.tts.deleteModel();
  state.supertonic.downloaded = false;
  updateModelStatus();
});
for (const a of document.querySelectorAll('a.external')) {
  a.addEventListener('click', (e) => {
    e.preventDefault();
    window.tts.openExternal(a.href);
  });
}

// 모델 다운로드 진행률: 설정 창과, 기다리는 기록에 함께 표시
window.tts.onModelProgress((p) => {
  updateModelStatus(p);
  if (p.done) return;
  const pct = p.total ? Math.floor((p.received / p.total) * 100) : 0;
  for (const item of history.querySelectorAll('.item[data-state="loading"]')) {
    item.querySelector('.note').textContent = `Supertonic 모델 내려받는 중 ${pct}%…`;
  }
});

init();

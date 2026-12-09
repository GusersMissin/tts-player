// OS 기본 음성. Windows: System.Speech(SAPI), macOS: say 명령
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const isWin = process.platform === 'win32';
const isMac = process.platform === 'darwin';

function run(cmd, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { windowsHide: true, timeout: 120_000, maxBuffer: 10 * 1024 * 1024, ...options },
      (err, stdout, stderr) => {
        if (err) reject(new Error((stderr || err.message).toString().trim().slice(0, 300)));
        else resolve(stdout.toString());
      });
  });
}

// 텍스트·경로는 환경변수로 넘긴다 (명령줄에 사용자 입력을 넣지 않기 위해)
const PS_SPEAK = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
if ($env:TTS_VOICE) { $s.SelectVoice($env:TTS_VOICE) }
$s.Rate = [int]$env:TTS_RATE
$s.SetOutputToWaveFile($env:TTS_OUT)
$s.Speak([IO.File]::ReadAllText($env:TTS_TEXT, [Text.Encoding]::UTF8))
$s.Dispose()
`;
const PS_VOICES = `
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.GetInstalledVoices() | Where-Object Enabled | ForEach-Object { $_.VoiceInfo.Name + '|' + $_.VoiceInfo.Culture.Name }
`;

function powershell(script, env = {}) {
  // -EncodedCommand 는 UTF-16LE base64
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  return run('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
    { env: { ...process.env, ...env } });
}

function isSupported() {
  return isWin || isMac;
}

// [{ name, lang }]
async function listVoices() {
  if (isWin) {
    const out = await powershell(PS_VOICES);
    return out.split(/\r?\n/).filter(Boolean).map((line) => {
      const [name, lang] = line.split('|');
      return { name, lang };
    });
  }
  if (isMac) {
    const out = await run('say', ['-v', '?']);
    // 예: "Yuna                ko_KR    # 안녕하세요. 제 이름은 유나입니다."
    return out.split('\n').map((line) => line.match(/^(.+?)\s+([a-z]{2,3}[_-][A-Za-z0-9]+)\s+#/))
      .filter(Boolean).map(([, name, lang]) => ({ name: name.trim(), lang: lang.replace('_', '-') }));
  }
  return [];
}

// rate: 0.5 ~ 2.0 배속
async function synthesize(text, { voice = '', rate = 1 } = {}) {
  if (!isSupported()) throw new Error('이 운영체제에서는 OS 음성을 지원하지 않습니다');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tts-player-'));
  const textFile = path.join(dir, 'input.txt');
  const outFile = path.join(dir, 'out.wav');
  try {
    fs.writeFileSync(textFile, text, 'utf8');
    if (isWin) {
      const sapiRate = Math.max(-10, Math.min(10, Math.round((rate - 1) * 10)));
      await powershell(PS_SPEAK, { TTS_VOICE: voice, TTS_RATE: String(sapiRate), TTS_OUT: outFile, TTS_TEXT: textFile });
    } else {
      const args = ['-o', outFile, '--file-format=WAVE', '--data-format=LEI16@22050', '-r', String(Math.round(175 * rate)), '-f', textFile];
      if (voice) args.unshift('-v', voice);
      await run('say', args);
    }
    return fs.readFileSync(outFile);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

module.exports = { isSupported, listVoices, synthesize };

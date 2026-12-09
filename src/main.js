const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const settingsStore = require('./settings');
const server = require('./engines/server');
const system = require('./engines/system');
const supertonic = require('./engines/supertonic');

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
let settings;
let firstRun = false;
let engine; // SupertonicEngine (모델은 처음 쓸 때 로드)
let win;

// 서버 호출·모델 실행은 main 프로세스에서 한다 (렌더러에서 직접 부르면 CORS에 막힌다)
ipcMain.handle('tts', async (_event, text) => {
  switch (settings.engine) {
    case 'server': return server.synthesize(text, settings.server);
    case 'system': return system.synthesize(text, settings.system);
    case 'supertonic':
      if (!supertonic.isSupported()) throw new Error('이 기기에서는 Supertonic을 쓸 수 없습니다. 설정에서 다른 엔진을 고르세요.');
      if (!engine.isDownloaded()) await downloadModel();
      return engine.synthesize(text, settings.supertonic);
    default: throw new Error(`알 수 없는 엔진: ${settings.engine}`);
  }
});

ipcMain.handle('settings:get', () => ({
  settings,
  firstRun,
  platform: process.platform,
  supertonic: {
    supported: supertonic.isSupported(),
    downloaded: engine.isDownloaded(),
    downloading: Boolean(engine.download),
    voices: supertonic.VOICES,
    modelDir: engine.modelDir,
  },
  systemSupported: system.isSupported(),
}));

ipcMain.handle('settings:set', (_event, next) => {
  settings = settingsStore.save(settingsFile(), next);
  firstRun = false;
  return settings;
});

ipcMain.handle('system:voices', () => system.listVoices());
ipcMain.handle('supertonic:download', () => downloadModel());
ipcMain.handle('supertonic:delete', () => engine.deleteModel());
ipcMain.handle('open-external', (_event, url) => {
  if (/^https:\/\//.test(url)) shell.openExternal(url);
});

// 다운로드 진행률을 화면에 알린다. 이미 받는 중이면 같은 작업을 기다린다
async function downloadModel() {
  let last = 0;
  await engine.downloadModel(({ received, total }) => {
    const now = Date.now();
    if (now - last < 200 && received !== total) return;
    last = now;
    win?.webContents.send('supertonic:progress', { received, total });
  });
  win?.webContents.send('supertonic:progress', { done: true });
}

function createWindow() {
  win = new BrowserWindow({
    width: 520,
    height: 680,
    minWidth: 360,
    minHeight: 400,
    title: 'TTS Player',
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  win.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(() => {
  ({ settings, firstRun } = settingsStore.load(settingsFile()));
  engine = new supertonic.SupertonicEngine(path.join(app.getPath('userData'), 'models', 'supertonic-3'));
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => app.quit());

// Arkivon PDF Editor desktop shell (Electron). Starts the bundled PDF engine (Java + Tesseract, see
// scripts/muc/package.ps1) on 127.0.0.1 and shows it in the app's own window, so users get an
// installed program instead of a browser tab. Hardening follows the MUC Tad build: no Node.js in
// the page, sandboxed renderer, no navigation away, no permissions, no spell-check downloads, and
// every request that is not to this laptop is cancelled.
const { app, BrowserWindow, WebContentsView, Menu, dialog, ipcMain, screen, session, shell } = require('electron');
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { presetBounds } = require('./windowSize');
const license = require('./license');
const { autoUpdater } = require('electron-updater');

const PORT = 8766; // must match -Dserver.port in package.ps1
const ENGINE_ORIGIN = `http://127.0.0.1:${PORT}`;
// development: ARKIVON_URL=http://127.0.0.1:5173 shows the dev server of dev.ps1 instead
const APP_URL = process.env.ARKIVON_URL || `${ENGINE_ORIGIN}/`;
const APP_ORIGIN = new URL(APP_URL).origin;
const STARTUP_TIMEOUT_MS = 180000;
const LOG_HINT = '%LOCALAPPDATA%\\Arkivon\\logs\\info.log';

// started "as administrator" by the licence unlock (see muc:unlock-licences): the elevation itself
// is the answer, so leave at once, before the instance lock, the engine or any window
const VERIFY_ADMIN = '--muc-verify-admin';
if (process.argv.includes(VERIFY_ADMIN)) {
  app.exit(0);
  return;
}

// profile (recent files, language, onboarding) under a fixed name, independent of the exe name
app.setPath('userData', path.join(app.getPath('appData'), 'Arkivon PDF Editor'));

let engine = null;
let mainWindow = null;
let appView = null; // the app page, below the title strip
let splash = null;
let quitting = false;

// window size: a preset from Settings > General, or the size the user dragged it to
const TITLEBAR_HEIGHT = 32;
const WINDOW_SIZES = ['4:3', '16:9', 'full'];
const stateFile = () => path.join(app.getPath('userData'), 'window-state.json');
let windowState = { size: '4:3' };

function readWindowState() {
  try {
    const saved = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    if (saved && [...WINDOW_SIZES, 'custom'].includes(saved.size)) windowState = saved;
  } catch { /* first launch or unreadable: the 4:3 default */ }
}

function saveWindowState() {
  try { fs.writeFileSync(stateFile(), JSON.stringify(windowState)); } catch { /* not critical */ }
}

// a remembered position is used only while it is still on one of the connected screens
function isOnScreen(b) {
  return screen.getAllDisplays().some(({ workArea: a }) =>
    b.x >= a.x - 40 && b.y >= a.y - 40 && b.x + b.width <= a.x + a.width + 40 && b.y + TITLEBAR_HEIGHT <= a.y + a.height);
}

function currentWindowSize() {
  return mainWindow && mainWindow.isMaximized() ? 'full' : windowState.size;
}

function applyWindowSize(size) {
  windowState = { size };
  if (size === 'full') {
    mainWindow.maximize();
  } else {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    mainWindow.setBounds(presetBounds(size, screen.getDisplayMatching(mainWindow.getBounds()).workArea));
  }
  saveWindowState();
}

function layoutAppView() {
  if (!mainWindow || !appView) return;
  const [width, height] = mainWindow.getContentSize();
  appView.setBounds({ x: 0, y: TITLEBAR_HEIGHT, width, height: Math.max(0, height - TITLEBAR_HEIGHT) });
}

// only the app page itself may change the window size, and only to a known preset
function fromAppPage(event) {
  if (!appView || event.sender !== appView.webContents) return false;
  try { return new URL(event.senderFrame.url).origin === APP_ORIGIN; } catch { return false; }
}

ipcMain.handle('muc:get-window-size', (event) => (fromAppPage(event) ? currentWindowSize() : null));
ipcMain.handle('muc:set-window-size', (event, size) => {
  if (!fromAppPage(event) || !WINDOW_SIZES.includes(size) || !mainWindow) return null;
  applyWindowSize(size);
  return currentWindowSize();
});

// About & licences: Windows' own "Run as administrator" prompt. Standard users type an
// administrator's password there (never into this app); an approved prompt starts this exe
// elevated with VERIFY_ADMIN, which exits at once. Cancelled or refused: the licences stay locked.
ipcMain.handle('muc:unlock-licences', (event) => {
  if (!fromAppPage(event)) return false;
  const quote = (s) => `'"${s.replace(/'/g, "''")}"'`;
  const args = (app.isPackaged ? [VERIFY_ADMIN] : [app.getAppPath(), VERIFY_ADMIN]).map(quote).join(',');
  const script =
    `try { Start-Process -FilePath ${quote(process.execPath)} -ArgumentList ${args} ` +
    '-Verb RunAs -WindowStyle Hidden -Wait -ErrorAction Stop; exit 0 } catch { exit 1 }';
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true }, (err) => resolve(!err));
  });
});

// Settings > Licence: the page asks, this process talks to the licence server (license.js)
ipcMain.handle('muc:license-activate', (event, key) => (fromAppPage(event) ? license.activate(String(key)) : null));
ipcMain.handle('muc:license-refresh', (event) => (fromAppPage(event) ? license.refresh() : null));
ipcMain.handle('muc:license-deactivate', (event) => (fromAppPage(event) ? license.deactivate() : null));

const isLocalHost = (host) => host === '127.0.0.1' || host === 'localhost' || host === '[::1]';

function engineAnswers() {
  return new Promise((resolve) => {
    const req = http.get(`${ENGINE_ORIGIN}/api/v1/info/status`, { timeout: 2000 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

async function startEngine() {
  if (process.env.ARKIVON_URL) return; // dev server already running
  // shortcut: an engine left on the port (e.g. after a crash) is reused; a different program on
  // port 8766 would be shown instead. Move to a per-launch port if that is ever reported.
  if (await engineAnswers()) return;
  const exe = path.join(process.resourcesPath, 'engine', 'Arkivon Engine.exe');
  engine = spawn(exe, [], { windowsHide: true, stdio: 'ignore' });
  engine.on('exit', (code) => {
    engine = null;
    if (!quitting) {
      dialog.showErrorBox('Arkivon PDF Editor', `The PDF engine stopped (code ${code}).\nMesin PDF berhenti.\n\nLog: ${LOG_HINT}`);
      app.quit();
    }
  });
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (!engine) return; // exited; the exit handler reports it
    if (await engineAnswers()) return;
    await new Promise((r) => setTimeout(r, 750));
  }
  throw new Error('timeout');
}

function stopEngine() {
  if (engine && engine.pid) {
    // the engine starts tesseract.exe children, so end the whole tree
    execFile('taskkill', ['/PID', String(engine.pid), '/T', '/F'], () => {});
  }
}

async function openExternally(url) {
  let parsed;
  try { parsed = new URL(url); } catch { return; }
  if (!['http:', 'https:', 'mailto:'].includes(parsed.protocol)) return;
  const { response } = await dialog.showMessageBox(mainWindow, {
    type: 'question',
    buttons: ['Open / Buka', 'Cancel / Batal'],
    defaultId: 1,
    cancelId: 1,
    title: 'Arkivon PDF Editor',
    message: 'Open this link in your web browser?\nBuka tautan ini di browser?',
    detail: url,
  });
  if (response === 0) shell.openExternal(url);
}

function harden() {
  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-navigate', (event, url) => {
      let origin = '';
      try { origin = new URL(url).origin; } catch { /* invalid url */ }
      if (origin !== APP_ORIGIN) {
        event.preventDefault();
        openExternally(url);
      }
    });
    contents.setWindowOpenHandler(({ url }) => {
      openExternally(url); // links in PDFs, tool links: the system browser, after confirmation
      return { action: 'deny' };
    });
    contents.on('will-attach-webview', (event) => event.preventDefault());
  });
}

// the session exists only once the app is ready
function hardenSession() {
  const ses = session.defaultSession;
  // copy-to-clipboard is the only browser permission the app needs
  ses.setPermissionRequestHandler((_wc, permission, callback) => callback(permission === 'clipboard-sanitized-write'));
  ses.setPermissionCheckHandler((_wc, permission) => permission === 'clipboard-sanitized-write');
  // Chromium would otherwise download spell-check dictionaries (found in the Tad build)
  ses.setSpellCheckerEnabled(false);
  // network lock: anything not addressed to this laptop is cancelled before it leaves
  ses.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (details, callback) => {
    let host = '';
    try { host = new URL(details.url).hostname; } catch { /* invalid url */ }
    callback({ cancel: !isLocalHost(host) });
  });
}

// Updates: electron-updater reads latest.yml from the server's /updates/win/ (package.json "publish"),
// downloads in the background and installs when the app closes. It uses its own network session,
// so the page's network lock stays as it is; that session trusts only the server's certificate.
const UPDATE_CHECK_MS = 6 * 3600 * 1000;
const pemBody = (pem) => String(pem || '').replace(/-----[^-]+-----|\s/g, '');

function setupUpdates() {
  // no feed for dev runs; desktop-test.ps1 sets ARKIVON_NO_UPDATE so the test makes no connection
  if (!app.isPackaged || process.env.ARKIVON_NO_UPDATE || !license.config.serverUrl) return;
  const serverHost = new URL(license.config.serverUrl).hostname;
  session.fromPartition('electron-updater', { cache: false }).setCertificateVerifyProc((req, callback) => {
    const trusted = req.hostname === serverHost && pemBody(req.certificate.data) === pemBody(license.config.serverCa);
    callback(trusted ? 0 : -2);
  });
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('error', () => { /* offline or server down: the next check tries again */ });
  autoUpdater.on('update-downloaded', async (info) => {
    if (!mainWindow) return;
    const { response } = await dialog.showMessageBox(mainWindow, {
      type: 'info',
      buttons: ['Restart now / Mulai ulang', 'Later / Nanti'],
      defaultId: 0,
      cancelId: 1,
      title: 'Arkivon PDF Editor',
      message: `Version ${info.version} is ready.\nVersi ${info.version} siap dipasang.`,
      detail: 'Otherwise it is installed when you close the app.\nJika tidak, versi baru dipasang saat aplikasi ditutup.',
    });
    if (response === 0) {
      quitting = true;
      stopEngine();
      autoUpdater.quitAndInstall();
    }
  });
  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  setTimeout(check, 30000);
  setInterval(check, UPDATE_CHECK_MS).unref();
}

function createSplash() {
  splash = new BrowserWindow({
    width: 440,
    height: 260,
    frame: false,
    resizable: false,
    show: true,
    backgroundColor: '#ffffff',
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, devTools: false },
  });
  splash.loadFile(path.join(__dirname, 'splash.html'));
}

function createMainWindow() {
  readWindowState();
  const startSize = windowState.size === 'custom' ? '4:3' : windowState.size;
  const bounds = windowState.bounds && isOnScreen(windowState.bounds)
    ? windowState.bounds
    : presetBounds(startSize, screen.getPrimaryDisplay().workArea);
  mainWindow = new BrowserWindow({
    ...bounds,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'Arkivon PDF Editor',
    backgroundColor: '#f4f7fb', // the window and taskbar use the exe icon set by electron-builder
    // no dark Windows title bar: a light strip (titlebar.html) moves the window and Windows draws
    // its own minimize, maximize and close buttons over the right end of it
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#f4f7fb', symbolColor: '#0d2648', height: TITLEBAR_HEIGHT },
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, devTools: false },
  });
  appView = new WebContentsView({
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      devTools: !app.isPackaged,
      preload: path.join(__dirname, 'preload.js'),
    },
  });
  mainWindow.contentView.addChildView(appView);
  layoutAppView();
  mainWindow.on('resize', layoutAppView);
  // the user dragged the edges: remember that size (a preset in Settings replaces it again)
  mainWindow.on('resized', () => { if (!mainWindow.isMaximized()) windowState.size = 'custom'; });
  mainWindow.on('focus', () => appView && appView.webContents.focus());
  // logo and name in the strip only in the 4:3 and 16:9 sizes, not when maximised
  const syncTitlebar = () => mainWindow && mainWindow.webContents
    .executeJavaScript(`document.body.classList.toggle('full', ${mainWindow.isMaximized()})`)
    .catch(() => {});
  mainWindow.on('maximize', syncTitlebar);
  mainWindow.on('unmaximize', syncTitlebar);
  mainWindow.webContents.on('did-finish-load', syncTitlebar);
  mainWindow.on('close', () => {
    windowState.maximized = mainWindow.isMaximized();
    if (!windowState.maximized) windowState.bounds = mainWindow.getBounds();
    saveWindowState();
  });
  const showApp = () => {
    if (!mainWindow || mainWindow.isVisible()) return;
    if (splash) { splash.destroy(); splash = null; }
    if (windowState.size === 'full' || windowState.maximized) mainWindow.maximize();
    mainWindow.show();
    appView.webContents.focus();
  };
  appView.webContents.once('did-finish-load', showApp);
  appView.webContents.once('did-fail-load', showApp);
  mainWindow.on('closed', () => { mainWindow = null; appView = null; });
  mainWindow.loadFile(path.join(__dirname, 'titlebar.html'));
  appView.webContents.loadURL(APP_URL);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  harden();
  app.whenReady().then(async () => {
    hardenSession();
    Menu.setApplicationMenu(null);
    createSplash();
    try {
      await startEngine();
    } catch {
      dialog.showErrorBox('Arkivon PDF Editor', `The PDF engine did not start within 3 minutes.\nMesin PDF tidak menyala dalam 3 menit.\n\nLog: ${LOG_HINT}`);
      quitting = true;
      stopEngine();
      app.quit();
      return;
    }
    license.init({ origin: APP_ORIGIN, userData: app.getPath('userData'), version: app.getVersion() });
    // the saved token reaches the engine before the page asks for the status
    await license.start().catch(() => {});
    if (!quitting) {
      createMainWindow();
      setupUpdates();
    }
  });
  app.on('before-quit', () => { quitting = true; stopEngine(); });
  app.on('window-all-closed', () => app.quit());
}

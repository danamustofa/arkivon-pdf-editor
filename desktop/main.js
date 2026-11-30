// MUC PDF Editor desktop shell (Electron). Starts the bundled PDF engine (Java + Tesseract, see
// scripts/muc/package.ps1) on 127.0.0.1 and shows it in the app's own window, so users get an
// installed program instead of a browser tab. Hardening follows the MUC Tad build: no Node.js in
// the page, sandboxed renderer, no navigation away, no permissions, no spell-check downloads, and
// every request that is not to this laptop is cancelled.
const { app, BrowserWindow, Menu, dialog, session, shell } = require('electron');
const { spawn, execFile } = require('child_process');
const http = require('http');
const path = require('path');

const PORT = 8766; // must match -Dserver.port in package.ps1
const ENGINE_ORIGIN = `http://127.0.0.1:${PORT}`;
// development: MUCPDF_URL=http://127.0.0.1:5173 shows the dev server of dev.ps1 instead
const APP_URL = process.env.MUCPDF_URL || `${ENGINE_ORIGIN}/`;
const APP_ORIGIN = new URL(APP_URL).origin;
const STARTUP_TIMEOUT_MS = 180000;
const LOG_HINT = '%LOCALAPPDATA%\\MUC-PDF\\logs\\info.log';
// the app was called "MUC PDF" before: keep its profile (recent files, language, onboarding)
app.setPath('userData', path.join(app.getPath('appData'), 'MUC PDF'));

let engine = null;
let mainWindow = null;
let splash = null;
let quitting = false;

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
  if (process.env.MUCPDF_URL) return; // dev server already running
  // shortcut: an engine left on the port (e.g. after a crash) is reused; a different program on
  // port 8766 would be shown instead. Move to a per-launch port if that is ever reported.
  if (await engineAnswers()) return;
  const exe = path.join(process.resourcesPath, 'engine', 'MUC PDF Engine.exe');
  engine = spawn(exe, [], { windowsHide: true, stdio: 'ignore' });
  engine.on('exit', (code) => {
    engine = null;
    if (!quitting) {
      dialog.showErrorBox('MUC PDF Editor', `The PDF engine stopped (code ${code}).\nMesin PDF berhenti.\n\nLog: ${LOG_HINT}`);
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
    title: 'MUC PDF Editor',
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
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'MUC PDF Editor',
    backgroundColor: '#f6f8fb', // the window and taskbar use the exe icon set by electron-builder
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      devTools: !app.isPackaged,
    },
  });
  mainWindow.once('ready-to-show', () => {
    if (splash) { splash.destroy(); splash = null; }
    mainWindow.maximize();
    mainWindow.show();
  });
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.loadURL(APP_URL);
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
      dialog.showErrorBox('MUC PDF Editor', `The PDF engine did not start within 3 minutes.\nMesin PDF tidak menyala dalam 3 menit.\n\nLog: ${LOG_HINT}`);
      quitting = true;
      stopEngine();
      app.quit();
      return;
    }
    if (!quitting) createMainWindow();
  });
  app.on('before-quit', () => { quitting = true; stopEngine(); });
  app.on('window-all-closed', () => app.quit());
}

// Arkivon: subscription licence. Only this main process talks to the licence server (activate,
// refresh, deactivate); the app page stays without internet. The token is kept in the profile
// folder and handed to the engine, which checks its signature and device (ArkivonLicense.java)
// and locks the tools without an active one. Sent to the server: licence key, hashed device ID,
// computer name, Windows version, app version. Never a document.
const fs = require('fs');
const http = require('http');
const https = require('https');
const os = require('os');
const path = require('path');
const config = require('./license-config.json');

const REFRESH_BEFORE_S = 7 * 86400; // refresh when the offline lease has less than 7 days left
const CHECK_EVERY_MS = 6 * 3600 * 1000;

let appOrigin = '';
let tokenFile = '';
let appVersion = '';

function init({ origin, userData, version }) {
  appOrigin = origin;
  tokenFile = path.join(userData, 'license.json');
  appVersion = version;
}

function readToken() {
  try { return JSON.parse(fs.readFileSync(tokenFile, 'utf8')).token || null; } catch { return null; }
}

function saveToken(token) {
  if (token) fs.writeFileSync(tokenFile, JSON.stringify({ token }));
  else fs.rmSync(tokenFile, { force: true });
}

// the engine (through the dev server in development, which proxies /api)
function engine(method, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(`${appOrigin}/api/v1/arkivon/license`, {
      method,
      timeout: 10000,
      headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {},
    }, (res) => {
      let text = '';
      res.on('data', (c) => { text += c; });
      res.on('end', () => { try { resolve(text ? JSON.parse(text) : {}); } catch (e) { reject(e); } });
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('engine timeout')));
    req.end(data);
  });
}

// the licence server; without a domain it uses a self-signed certificate, trusted here and nowhere else
function server(route, body) {
  if (!config.serverUrl) return Promise.resolve({ status: 0, json: { error: 'server_not_configured' } });
  return new Promise((resolve) => {
    const data = JSON.stringify(body);
    const req = https.request(`${config.serverUrl.replace(/\/$/, '')}/api/v1${route}`, {
      method: 'POST',
      timeout: 15000,
      ...(config.serverCa ? { ca: config.serverCa } : {}),
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'Content-Length': Buffer.byteLength(data) },
    }, (res) => {
      let text = '';
      res.on('data', (c) => { text += c; });
      res.on('end', () => {
        let json = {};
        try { json = text ? JSON.parse(text) : {}; } catch { json = { error: 'bad_response' }; }
        resolve({ status: res.statusCode, json });
      });
    });
    req.on('error', () => resolve({ status: 0, json: { error: 'offline' } }));
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.end(data);
  });
}

const device = () => ({ device_name: os.hostname(), os: `Windows ${os.release()}`, app_version: appVersion });

async function adopt(token) {
  saveToken(token);
  return engine('POST', { token });
}

// at start: give the engine the saved token, then refresh it when it is due
async function start() {
  const token = readToken();
  if (token) {
    const status = await engine('POST', { token }).catch(() => null);
    if (status && status.status === 'invalid') saveToken(null); // other computer or unknown key
  }
  refreshIfDue();
  setInterval(refreshIfDue, CHECK_EVERY_MS).unref();
}

async function refreshIfDue() {
  const status = await engine('GET').catch(() => null);
  if (!status || !['active', 'lease_expired'].includes(status.status)) return;
  if (status.status === 'active' && status.exp - Date.now() / 1000 > REFRESH_BEFORE_S) return;
  await refresh();
}

async function activate(licenseKey) {
  const key = String(licenseKey || '').trim();
  if (key.length < 10 || key.length > 64) return { ok: false, error: 'invalid_key' };
  const status = await engine('GET');
  const res = await server('/licenses/activate', { license_key: key, device_id: status.deviceId, ...device() });
  if (res.status !== 200 || !res.json.token) return { ok: false, error: res.json.error || 'server_error' };
  return { ok: true, status: await adopt(res.json.token) };
}

async function refresh() {
  const token = readToken();
  if (!token) return { ok: false, error: 'no_token' };
  const status = await engine('GET');
  const res = await server('/licenses/refresh', { token, device_id: status.deviceId, app_version: appVersion });
  if (res.status === 200 && res.json.token) return { ok: true, status: await adopt(res.json.token) };
  // the server ended this licence or device: drop the token now, not when the lease runs out
  if (['device_revoked', 'license_revoked', 'license_suspended', 'license_expired', 'invalid_token'].includes(res.json.error)) {
    saveToken(null);
    await engine('DELETE').catch(() => {});
  }
  return { ok: false, error: res.json.error || 'server_error' };
}

async function deactivate() {
  const token = readToken();
  if (!token) return { ok: false, error: 'no_token' };
  const status = await engine('GET');
  const res = await server('/licenses/deactivate', { token, device_id: status.deviceId });
  // the seat stays taken until the server confirms, so the token is kept when offline
  if (res.status !== 204 && res.status !== 200) return { ok: false, error: res.json.error || 'server_error' };
  saveToken(null);
  await engine('DELETE').catch(() => {});
  return { ok: true };
}

module.exports = { init, start, activate, refresh, deactivate, config };

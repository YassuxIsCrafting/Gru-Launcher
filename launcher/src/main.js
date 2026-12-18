// Gru Launcher — Electron main process
const { app, BrowserWindow, ipcMain, shell, dialog, safeStorage, net } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const { spawn } = require('child_process');
const extractZip = require('extract-zip');

const DEFAULT_CONFIG = require('./config.json');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.exit(0);

let win;
const userData = () => app.getPath('userData');
const storePath = () => path.join(userData(), 'store.json');

// ---------------- persistent store ----------------
let store = null;
function loadStore() {
  if (store) return store;
  try { store = JSON.parse(fs.readFileSync(storePath(), 'utf8')); } catch { store = {}; }
  store.settings = {
    apiUrl: DEFAULT_CONFIG.apiUrl,
    installDir: path.join(app.getPath('home'), 'Gru Games'),
    closeToTray: false,
    ...(store.settings || {}),
  };
  if (process.env.GRU_API_URL) store.settings.apiUrl = process.env.GRU_API_URL; // dev override
  store.installed = store.installed || {}; // slug -> { dir, exe, version, installedAt, size, playtime, lastPlayed }
  return store;
}
function saveStore() {
  fs.mkdirSync(userData(), { recursive: true });
  fs.writeFileSync(storePath(), JSON.stringify(store, null, 2));
}

function setToken(token) {
  const s = loadStore();
  if (!token) delete s.token;
  else if (safeStorage.isEncryptionAvailable()) s.token = { enc: safeStorage.encryptString(token).toString('base64') };
  else s.token = { plain: token };
  saveStore();
}
function getToken() {
  const t = loadStore().token;
  if (!t) return null;
  try {
    if (t.enc) return safeStorage.decryptString(Buffer.from(t.enc, 'base64'));
    return t.plain || null;
  } catch { return null; }
}

// ---------------- window ----------------
function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 860,
    minWidth: 1080,
    minHeight: 680,
    frame: false,
    backgroundColor: '#111116',
    title: 'Gru Launcher',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.on('maximize', () => send('window:state', { maximized: true }));
  win.on('unmaximize', () => send('window:state', { maximized: false }));
  // open external links in the system browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file:')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); }
  });
  if (process.argv.includes('--dev')) win.webContents.openDevTools({ mode: 'detach' });
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

app.on('second-instance', () => {
  if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
});
app.whenReady().then(() => { if (gotLock) { loadStore(); createWindow(); setupUpdater(); } });

// ---------------- launcher auto-update (GitHub Releases) ----------------
// Checks at start-up and every 4 hours, downloads in the background, installs on the next quit
// or right away when the player clicks "Redémarrer".
let updateState = { state: 'idle' };
let checkForUpdate = async () => {};
let installUpdate = () => false;
function setUpdateState(s) { updateState = s; send('update:state', s); }

function setupUpdater() {
  if (!app.isPackaged) { updateState = { state: 'dev' }; return; } // `npm start`: nothing to update
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => setUpdateState({ state: 'checking' }));
  autoUpdater.on('update-not-available', () => setUpdateState({ state: 'latest' }));
  autoUpdater.on('update-available', (i) => setUpdateState({ state: 'downloading', version: i.version, percent: 0 }));
  autoUpdater.on('download-progress', (p) => setUpdateState({ ...updateState, state: 'downloading', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (i) => setUpdateState({ state: 'ready', version: i.version }));
  autoUpdater.on('error', (e) => { console.error('auto-update:', e?.message || e); setUpdateState({ state: 'error' }); });
  checkForUpdate = async () => { await autoUpdater.checkForUpdates().catch(() => {}); };
  installUpdate = () => {
    if (updateState.state !== 'ready') return false;
    setImmediate(() => autoUpdater.quitAndInstall(true, true)); // silent, then relaunch
    return true;
  };
  setTimeout(checkForUpdate, 3000);
  setInterval(checkForUpdate, 4 * 60 * 60 * 1000);
}
ipcMain.handle('update:get', () => updateState);
ipcMain.handle('update:check', () => checkForUpdate());
ipcMain.handle('update:install', () => installUpdate());
app.on('window-all-closed', () => app.quit());

// ---------------- IPC: window / settings / auth ----------------
ipcMain.handle('window:minimize', () => win.minimize());
ipcMain.handle('window:maximize', () => (win.isMaximized() ? win.unmaximize() : win.maximize()));
ipcMain.handle('window:close', () => win.close());
ipcMain.handle('window:isMaximized', () => win.isMaximized());

ipcMain.handle('settings:get', () => ({ ...loadStore().settings, version: app.getVersion() }));
ipcMain.handle('settings:set', (_e, patch) => {
  const s = loadStore();
  const allowed = ['apiUrl', 'installDir', 'closeToTray'];
  for (const k of allowed) if (patch && patch[k] !== undefined) s.settings[k] = patch[k];
  if (typeof s.settings.apiUrl === 'string') s.settings.apiUrl = s.settings.apiUrl.replace(/\/+$/, '');
  saveStore();
  return s.settings;
});
ipcMain.handle('settings:pickInstallDir', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: "Choisir le dossier d'installation",
    defaultPath: loadStore().settings.installDir,
    properties: ['openDirectory', 'createDirectory'],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  loadStore().settings.installDir = r.filePaths[0];
  saveStore();
  return r.filePaths[0];
});

ipcMain.handle('auth:getToken', () => getToken());
ipcMain.handle('auth:setToken', (_e, token) => { setToken(token || null); return true; });
ipcMain.handle('shell:openExternal', (_e, url) => { if (/^https?:/.test(url)) shell.openExternal(url); });

// ---------------- games: install / launch ----------------
const downloads = new Map(); // slug -> { controller, progress }
const running = new Map(); // slug -> { child, start }

function installedInfo() {
  const s = loadStore();
  const out = {};
  for (const [slug, info] of Object.entries(s.installed)) {
    out[slug] = { ...info, running: running.has(slug), exists: fs.existsSync(info.dir) };
  }
  return out;
}
ipcMain.handle('games:installed', () => installedInfo());
ipcMain.handle('games:downloads', () => {
  const o = {};
  for (const [slug, d] of downloads) o[slug] = d.progress;
  return o;
});

async function findExe(dir, preferred) {
  if (preferred) {
    const p = path.join(dir, preferred);
    if (fs.existsSync(p)) return preferred;
    // search for a file with the same base name anywhere below
    const base = path.basename(preferred).toLowerCase();
    const hit = await walk(dir, (f) => path.basename(f).toLowerCase() === base);
    if (hit) return path.relative(dir, hit);
  }
  const hit = await walk(dir, (f) => f.toLowerCase().endsWith('.exe')
    && !/unitycrashhandler|uninst|vc_redist|dxsetup|crashreport/i.test(path.basename(f)));
  return hit ? path.relative(dir, hit) : '';
}
async function walk(dir, pred, depth = 0) {
  if (depth > 4) return null;
  let entries;
  try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { return null; }
  for (const e of entries) if (e.isFile() && pred(path.join(dir, e.name))) return path.join(dir, e.name);
  for (const e of entries) if (e.isDirectory()) {
    const r = await walk(path.join(dir, e.name), pred, depth + 1);
    if (r) return r;
  }
  return null;
}

/** Install kinds: "zip" (archive), "exe" (portable exe), "installer" (NSIS setup, run silently). */
function detectKind(url, kind) {
  if (['zip', 'exe', 'installer'].includes(kind)) return kind;
  const name = path.basename(new URL(url).pathname).toLowerCase();
  if (!name.endsWith('.exe')) return 'zip';
  return /setup|install/.test(name) ? 'installer' : 'exe';
}

// Runs an exe with arguments passed verbatim (NSIS wants /D=path unquoted, even with spaces).
function runVerbatim(file, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { windowsVerbatimArguments: true, argv0: `"${file}"`, windowsHide: true, ...opts });
    child.on('error', reject);
    child.on('exit', (code) => resolve(code));
  });
}

async function findUninstaller(dir) {
  try {
    const f = (await fsp.readdir(dir)).find((n) => /^uninstall.*\.exe$/i.test(n));
    return f ? path.join(dir, f) : null;
  } catch { return null; }
}

ipcMain.handle('games:install', async (_e, { slug, title, url, exePath, version, size, kind: kindHint }) => {
  if (downloads.has(slug)) throw new Error('Téléchargement déjà en cours');
  if (!/^https?:\/\//.test(url)) throw new Error('URL de téléchargement invalide');
  const s = loadStore();
  const gameDir = path.join(s.settings.installDir, slug);
  const tmpDir = path.join(userData(), 'downloads');
  await fsp.mkdir(tmpDir, { recursive: true });
  const controller = new AbortController();
  const progress = { slug, title, phase: 'download', received: 0, total: size || 0, speed: 0 };
  downloads.set(slug, { controller, progress });
  const emit = () => send('games:progress', { ...progress });
  emit();

  const kind = detectKind(url, kindHint);
  const tmpFile = path.join(tmpDir, `${slug}-${Date.now()}${kind === 'zip' ? '.zip' : '.exe'}`);
  try {
    const res = await net.fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Téléchargement échoué (HTTP ${res.status})`);
    progress.total = Number(res.headers.get('content-length')) || progress.total;
    const out = fs.createWriteStream(tmpFile);
    const reader = res.body.getReader();
    let lastEmit = 0, lastBytes = 0, lastTime = Date.now();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!out.write(Buffer.from(value))) await new Promise((r) => out.once('drain', r));
      progress.received += value.length;
      const now = Date.now();
      if (now - lastEmit > 250) {
        progress.speed = ((progress.received - lastBytes) * 1000) / Math.max(1, now - lastTime);
        lastBytes = progress.received; lastTime = now; lastEmit = now;
        emit();
      }
    }
    await new Promise((r, j) => out.end((err) => (err ? j(err) : r())));

    progress.phase = 'install'; emit();
    if (running.has(slug)) throw new Error('Ferme le jeu avant de le mettre à jour');
    let exe;
    if (kind === 'installer') {
      // Silent NSIS install into the game folder (an existing install is upgraded in place).
      await fsp.mkdir(gameDir, { recursive: true });
      const code = await runVerbatim(tmpFile, ['/S', `/D=${gameDir}`]);
      if (code !== 0) throw new Error(`L'installateur a échoué (code ${code})`);
      exe = await findExe(gameDir, exePath);
    } else if (kind === 'exe') {
      await fsp.rm(gameDir, { recursive: true, force: true });
      await fsp.mkdir(gameDir, { recursive: true });
      const name = exePath ? path.basename(exePath) : `${slug}.exe`;
      await fsp.copyFile(tmpFile, path.join(gameDir, name));
      exe = name;
    } else {
      await fsp.rm(gameDir, { recursive: true, force: true });
      await fsp.mkdir(gameDir, { recursive: true });
      await extractZip(tmpFile, { dir: gameDir });
      exe = await findExe(gameDir, exePath);
    }
    if (!exe) throw new Error("Aucun exécutable trouvé dans l'archive du jeu");
    const prev = s.installed[slug] || {};
    s.installed[slug] = {
      dir: gameDir, exe, version, title, kind, installedAt: new Date().toISOString(),
      size: progress.received, playtime: prev.playtime || 0, lastPlayed: prev.lastPlayed || null,
    };
    saveStore();
    progress.phase = 'done'; emit();
    return installedInfo()[slug];
  } catch (err) {
    progress.phase = controller.signal.aborted ? 'cancelled' : 'error';
    progress.error = controller.signal.aborted ? 'Annulé' : String(err.message || err);
    emit();
    if (controller.signal.aborted) return null;
    throw err;
  } finally {
    downloads.delete(slug);
    fsp.rm(tmpFile, { force: true }).catch(() => {});
  }
});

ipcMain.handle('games:cancel', (_e, slug) => {
  const d = downloads.get(slug);
  if (d) d.controller.abort();
  return true;
});

// link = { apiUrl, token } from the renderer: the game reads its player's perks with them
// (GET <GRU_API_URL>/api/game/me with "Authorization: Bearer <GRU_GAME_TOKEN>").
ipcMain.handle('games:launch', async (_e, slug, link) => {
  const s = loadStore();
  const info = s.installed[slug];
  if (!info) throw new Error("Ce jeu n'est pas installé");
  if (running.has(slug)) throw new Error('Le jeu est déjà lancé');
  const exe = path.join(info.dir, info.exe);
  if (!fs.existsSync(exe)) throw new Error('Fichiers du jeu introuvables — réinstalle le jeu');
  const env = { ...process.env, GRU_GAME_SLUG: slug };
  if (link && typeof link.token === 'string' && /^[0-9a-f]{64}$/.test(link.token)) {
    env.GRU_API_URL = String(link.apiUrl || loadStore().settings.apiUrl);
    env.GRU_GAME_TOKEN = link.token;
  }
  const child = spawn(exe, [], { cwd: path.dirname(exe), detached: true, stdio: 'ignore', env });
  const start = Date.now();
  running.set(slug, { child, start });
  info.lastPlayed = new Date().toISOString();
  saveStore();
  send('games:state', { slug, running: true });
  const finish = () => {
    if (!running.has(slug)) return;
    running.delete(slug);
    const cur = loadStore().installed[slug];
    if (cur) { cur.playtime = (cur.playtime || 0) + Math.round((Date.now() - start) / 1000); saveStore(); }
    send('games:state', { slug, running: false });
  };
  child.on('exit', finish);
  child.on('error', (err) => { finish(); send('toast', { type: 'error', text: `Impossible de lancer le jeu : ${err.message}` }); });
  child.unref();
  if (win) win.minimize();
  return true;
});

ipcMain.handle('games:stop', (_e, slug) => {
  const r = running.get(slug);
  // Kill the whole process tree: Electron/Unity games spawn helper processes.
  if (r) spawn('taskkill', ['/PID', String(r.child.pid), '/T', '/F'], { windowsHide: true }).on('error', () => {});
  return true;
});

ipcMain.handle('games:uninstall', async (_e, slug) => {
  const s = loadStore();
  const info = s.installed[slug];
  if (!info) return true;
  if (running.has(slug)) throw new Error("Ferme le jeu avant de le désinstaller");
  const r = await dialog.showMessageBox(win, {
    type: 'warning', buttons: ['Désinstaller', 'Annuler'], defaultId: 1, cancelId: 1,
    title: 'Désinstaller', message: `Désinstaller ${info.title || slug} ?`,
    detail: `Le dossier ${info.dir} sera supprimé.`,
  });
  if (r.response !== 0) return false;
  const uninstaller = await findUninstaller(info.dir);
  if (uninstaller) {
    // Official installer (NSIS): run its silent uninstall so it also cleans the registry.
    // It hands off to a temp copy and returns at once, so wait for the game exe to disappear.
    await runVerbatim(uninstaller, ['/currentuser', '/S']).catch(() => {});
    const exe = path.join(info.dir, info.exe);
    for (let i = 0; i < 120 && fs.existsSync(exe); i++) await new Promise((res) => setTimeout(res, 500));
  }
  await fsp.rm(info.dir, { recursive: true, force: true });
  delete s.installed[slug];
  saveStore();
  return true;
});

ipcMain.handle('games:openFolder', (_e, slug) => {
  const info = loadStore().installed[slug];
  if (info) shell.openPath(info.dir);
});

ipcMain.handle('games:locate', async (_e, { slug, title, exePath, version }) => {
  const r = await dialog.showOpenDialog(win, { title: `Localiser ${title}`, properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  const dir = r.filePaths[0];
  const exe = await findExe(dir, exePath);
  if (!exe) throw new Error('Aucun exécutable trouvé dans ce dossier');
  const s = loadStore();
  s.installed[slug] = { dir, exe, version, title, installedAt: new Date().toISOString(), size: 0, playtime: 0, lastPlayed: null };
  saveStore();
  return installedInfo()[slug];
});

const { contextBridge, ipcRenderer } = require('electron');

const invoke = (ch, ...a) => ipcRenderer.invoke(ch, ...a);
const on = (ch, cb) => {
  const fn = (_e, p) => cb(p);
  ipcRenderer.on(ch, fn);
  return () => ipcRenderer.removeListener(ch, fn);
};

contextBridge.exposeInMainWorld('gru', {
  window: {
    minimize: () => invoke('window:minimize'),
    maximize: () => invoke('window:maximize'),
    close: () => invoke('window:close'),
    isMaximized: () => invoke('window:isMaximized'),
    onState: (cb) => on('window:state', cb),
  },
  settings: {
    get: () => invoke('settings:get'),
    set: (patch) => invoke('settings:set', patch),
    pickInstallDir: () => invoke('settings:pickInstallDir'),
  },
  auth: {
    getToken: () => invoke('auth:getToken'),
    setToken: (t) => invoke('auth:setToken', t),
  },
  games: {
    installed: () => invoke('games:installed'),
    downloads: () => invoke('games:downloads'),
    install: (opts) => invoke('games:install', opts),
    cancel: (slug) => invoke('games:cancel', slug),
    launch: (slug, link) => invoke('games:launch', slug, link),
    stop: (slug) => invoke('games:stop', slug),
    uninstall: (slug) => invoke('games:uninstall', slug),
    openFolder: (slug) => invoke('games:openFolder', slug),
    locate: (opts) => invoke('games:locate', opts),
    onProgress: (cb) => on('games:progress', cb),
    onState: (cb) => on('games:state', cb),
  },
  update: {
    get: () => invoke('update:get'),
    check: () => invoke('update:check'),
    install: () => invoke('update:install'),
    onState: (cb) => on('update:state', cb),
  },
  openExternal: (url) => invoke('shell:openExternal', url),
  onToast: (cb) => on('toast', cb),
});

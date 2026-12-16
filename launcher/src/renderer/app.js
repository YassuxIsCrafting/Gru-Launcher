/* Gru Launcher — renderer */
'use strict';

// ---------------- utils ----------------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const attr = esc;
const price = (n) => (Number(n) === 0 ? 'Gratuit' : `${Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} MAD`);
const bytes = (n) => {
  if (!n) return '—';
  const u = ['o', 'Ko', 'Mo', 'Go', 'To']; let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(i ? 1 : 0)} ${u[i]}`;
};
const duration = (s) => {
  if (!s) return 'Jamais joué';
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${m} min` : `${Math.max(1, m)} min`;
};
const fmtDate = (d) => {
  if (!d) return '';
  const dt = new Date(d.includes('T') ? d : d.replace(' ', 'T') + 'Z');
  return dt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
};
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

const ICON = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M1.5 12S5.5 4.5 12 4.5 22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3" fill="#ddd"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10.5 7 10.5 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 1.5 12S5.5 19 12 19a10 10 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20 20"/></svg>',
  store: '<svg viewBox="0 0 24 24"><path d="M4 9h16l-1 11H5L4 9z"/><path d="M8 9V7a4 4 0 0 1 8 0v2"/></svg>',
  library: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.6-9.3-9.3C1.4 7.3 3.6 4 7 4c2 0 3.5 1.1 5 3 1.5-1.9 3-3 5-3 3.4 0 5.6 3.3 4.3 6.7C19.5 15.4 12 20 12 20z"/></svg>',
  download: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></svg>',
  settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  diamond: '<svg viewBox="0 0 24 24"><path d="M6 3h12l4 6-10 12L2 9l4-6z"/><path d="M2 9h20M12 21L8 9l4-6 4 6-4 12"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M6 4l14 8-14 8z"/></svg>',
  x: '<svg viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8"/></svg>',
  dots: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  bolt: '<svg viewBox="0 0 24 24"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>',
  pad: '<svg viewBox="0 0 24 24"><path d="M6 8h12a4 4 0 0 1 4 4v1a4 4 0 0 1-7 2.6L14 15h-4l-1 .6A4 4 0 0 1 2 13v-1a4 4 0 0 1 4-4z"/><path d="M7 11v3M5.5 12.5h3"/><circle cx="16" cy="11.5" r=".6"/><circle cx="18" cy="13.5" r=".6"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z"/></svg>',
  lib: '<svg viewBox="0 0 24 24"><path d="M4 4h4v16H4zM10 4h4v16h-4zM16 5l4 1-3 15-4-1z"/></svg>',
  logout: '<svg viewBox="0 0 24 24"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11"/></svg>',
};

// ---------------- state ----------------
const S = {
  settings: null,
  token: null,
  user: null,
  sub: null,
  plan: null,
  games: [],
  installed: {},
  downloads: {},
  running: {},
  route: { name: 'discover', params: {} },
  history: [],
};
const isDiamant = () => !!S.sub;

// ---------------- API ----------------
class ApiError extends Error { constructor(msg, status) { super(msg); this.status = status; } }
async function api(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && S.token) headers.Authorization = `Bearer ${S.token}`;
  let res;
  try {
    res = await fetch(`${S.settings.apiUrl}/api${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError('Impossible de joindre le serveur Gru Launcher. Vérifie ta connexion.', 0);
  }
  let data = {};
  try { data = await res.json(); } catch { /* empty */ }
  if (!res.ok) {
    if (res.status === 401 && auth && S.token && !path.startsWith('/auth/')) { await logout(true); }
    throw new ApiError(data.error || `Erreur ${res.status}`, res.status);
  }
  return data;
}

// ---------------- toasts / modal / menu ----------------
function toast(text, type = 'info', ms = 3800) {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = text;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, ms);
}
function modal(html, onMount) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-back"><div class="modal">${html}</div></div>`;
  const back = $('.modal-back', root);
  const close = () => { root.innerHTML = ''; document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
  onMount && onMount($('.modal', root), close);
  return close;
}
function popMenu(anchor, items) {
  closeMenu();
  const m = document.createElement('div');
  m.className = 'menu';
  m.innerHTML = items.map((it, i) => `<button data-i="${i}" class="${it.danger ? 'danger' : ''}">${esc(it.label)}</button>`).join('');
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect();
  const mw = m.offsetWidth, mh = m.offsetHeight;
  m.style.left = `${Math.min(r.right - mw, window.innerWidth - mw - 8)}px`;
  m.style.top = `${r.bottom + mh + 6 > window.innerHeight ? r.top - mh - 6 : r.bottom + 6}px`;
  m.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    closeMenu(); items[+b.dataset.i].onClick();
  });
  setTimeout(() => document.addEventListener('mousedown', menuOutside), 0);
}
function menuOutside(e) { if (!e.target.closest('.menu')) closeMenu(); }
function closeMenu() { $$('.menu').forEach((m) => m.remove()); document.removeEventListener('mousedown', menuOutside); }

// ---------------- window controls ----------------
$$('[data-win]').forEach((b) => b.addEventListener('click', () => window.gru.window[b.dataset.win]()));
window.gru.onToast((t) => toast(t.text, t.type));

// ================= AUTH =================
const authState = { email: '' };

function showAuth(step = 'email', extra = {}) {
  $('#boot').hidden = true;
  $('#app').hidden = true;
  const el = $('#auth');
  el.hidden = false;
  const steps = { email: authEmail, password: authPassword, register: authRegister, forgot: authForgot, reset: authReset };
  el.innerHTML = `<div class="auth-card">${steps[step].html(extra)}</div>`;
  steps[step].mount($('.auth-card', el), extra);
}

function setBusy(btn, busy, label) {
  btn.disabled = busy;
  btn.innerHTML = busy ? '<div class="spinner sm"></div>' : label;
}
function authErr(card, msg, cls = 'auth-error') {
  let e = $('.auth-msg', card);
  if (!e) { e = document.createElement('div'); card.querySelector('form').prepend(e); }
  e.className = `auth-msg ${cls}`;
  e.textContent = msg;
}
function eyeToggle(card) {
  $$('.eye', card).forEach((b) => b.addEventListener('click', () => {
    const i = b.parentElement.querySelector('input');
    const show = i.type === 'password';
    i.type = show ? 'text' : 'password';
    b.innerHTML = show ? ICON.eyeOff : ICON.eye;
    b.title = show ? 'Masquer' : 'Afficher';
  }));
}
const pwField = (id, label, auto = 'current-password') => `
  <div class="field"><label for="${id}">${label}</label>
    <div class="input-wrap"><input class="input has-eye" id="${id}" type="password" autocomplete="${auto}" />
      <button type="button" class="eye" title="Afficher">${ICON.eye}</button></div></div>`;

const authEmail = {
  html: () => `
    <img class="auth-logo" src="assets/logo.png" alt="" />
    <h1 class="center">Se connecter à Gru Launcher</h1>
    <form>
      <div class="field"><input class="input" id="email" type="email" placeholder="Adresse e-mail" autocomplete="email" value="${attr(authState.email)}" style="height:58px;font-size:17px;padding:0 26px"/></div>
      <button class="btn primary block" id="go" type="submit">Continuer</button>
    </form>
    <div class="auth-foot">C’est votre première fois ici ? <button class="link" id="reg">Créer un compte</button></div>`,
  mount(card) {
    const email = $('#email', card); email.focus();
    $('#reg', card).onclick = () => { authState.email = email.value.trim(); showAuth('register'); };
    $('form', card).onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('#go', card);
      setBusy(btn, true);
      try {
        const r = await api('/auth/check-email', { method: 'POST', body: { email: email.value }, auth: false });
        authState.email = r.email;
        showAuth(r.exists ? 'password' : 'register');
      } catch (err) { authErr(card, err.message); setBusy(btn, false, 'Continuer'); }
    };
  },
};

const authPassword = {
  html: () => `
    <button class="auth-back" id="back">${ICON.back}<span>Retour</span></button>
    <h1>Saisissez votre mot de passe</h1>
    <p class="auth-sub">Vous vous connectez avec <b>${esc(authState.email)}</b></p>
    <form>
      ${pwField('pw', 'Mot de passe')}
      <div style="margin:-2px 0 34px"><button type="button" class="link" id="forgot">Mot de passe oublié ?</button></div>
      <button class="btn block" id="go" type="submit" disabled>Connexion</button>
    </form>`,
  mount(card) {
    const pw = $('#pw', card), btn = $('#go', card);
    pw.focus(); eyeToggle(card);
    const sync = () => { btn.disabled = !pw.value; btn.classList.toggle('primary', !!pw.value); };
    pw.addEventListener('input', sync);
    $('#back', card).onclick = () => showAuth('email');
    $('#forgot', card).onclick = () => showAuth('forgot');
    $('form', card).onsubmit = async (e) => {
      e.preventDefault();
      if (!pw.value) return;
      setBusy(btn, true);
      try {
        const r = await api('/auth/login', { method: 'POST', body: { email: authState.email, password: pw.value }, auth: false });
        await onLoggedIn(r.token);
      } catch (err) { authErr(card, err.message); setBusy(btn, false, 'Connexion'); sync(); pw.select(); }
    };
  },
};

const authRegister = {
  html: () => `
    <button class="auth-back" id="back">${ICON.back}<span>Retour</span></button>
    <h1>Créer un compte</h1>
    <form>
      <div class="field"><label for="email">Adresse e-mail</label><input class="input" id="email" type="email" autocomplete="email" value="${attr(authState.email)}"/></div>
      <div class="field"><label for="name">Nom d'affichage</label><input class="input" id="name" maxlength="32" autocomplete="nickname" placeholder="Ton pseudo"/></div>
      ${pwField('pw', 'Mot de passe (8 caractères minimum)', 'new-password')}
      <div style="height:16px"></div>
      <button class="btn primary block" id="go" type="submit">Créer mon compte</button>
    </form>
    <div class="auth-foot">Déjà un compte ? <button class="link" id="login">Se connecter</button></div>`,
  mount(card) {
    eyeToggle(card);
    (authState.email ? $('#name', card) : $('#email', card)).focus();
    $('#back', card).onclick = () => showAuth('email');
    $('#login', card).onclick = () => { authState.email = $('#email', card).value.trim(); showAuth('email'); };
    $('form', card).onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('#go', card);
      const pw = $('#pw', card).value;
      if (pw.length < 8) return authErr(card, 'Le mot de passe doit contenir au moins 8 caractères');
      setBusy(btn, true);
      try {
        const r = await api('/auth/register', { method: 'POST', auth: false,
          body: { email: $('#email', card).value, display_name: $('#name', card).value, password: pw } });
        authState.email = r.user.email;
        await onLoggedIn(r.token);
        toast(`Bienvenue ${r.user.display_name} !`, 'ok');
      } catch (err) { authErr(card, err.message); setBusy(btn, false, 'Créer mon compte'); }
    };
  },
};

const authForgot = {
  html: () => `
    <button class="auth-back" id="back">${ICON.back}<span>Retour</span></button>
    <h1>Mot de passe oublié</h1>
    <p class="auth-sub">Nous allons envoyer un code de réinitialisation à <b>${esc(authState.email || 'ton adresse')}</b></p>
    <form>
      <div class="field"><label for="email">Adresse e-mail</label><input class="input" id="email" type="email" value="${attr(authState.email)}"/></div>
      <div style="height:16px"></div>
      <button class="btn primary block" id="go" type="submit">Envoyer le code</button>
    </form>`,
  mount(card) {
    $('#back', card).onclick = () => showAuth(authState.email ? 'password' : 'email');
    $('form', card).onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('#go', card);
      setBusy(btn, true);
      try {
        const email = $('#email', card).value.trim();
        const r = await api('/auth/forgot', { method: 'POST', body: { email }, auth: false });
        authState.email = email.toLowerCase();
        showAuth('reset', { emailEnabled: r.email_enabled });
      } catch (err) { authErr(card, err.message); setBusy(btn, false, 'Envoyer le code'); }
    };
  },
};

const authReset = {
  html: ({ emailEnabled }) => `
    <button class="auth-back" id="back">${ICON.back}<span>Retour</span></button>
    <h1>Nouveau mot de passe</h1>
    <form>
      <div class="auth-msg ${emailEnabled ? 'auth-info' : 'auth-error'}">${emailEnabled
        ? `Si un compte existe pour ${esc(authState.email)}, un code à 6 chiffres vient d'y être envoyé.`
        : "L'envoi d'e-mails n'est pas configuré sur le serveur : demande le code à un administrateur."}</div>
      <div class="field"><label for="code">Code reçu par e-mail</label><input class="input" id="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code"/></div>
      ${pwField('pw', 'Nouveau mot de passe', 'new-password')}
      <div style="height:16px"></div>
      <button class="btn primary block" id="go" type="submit">Changer le mot de passe</button>
    </form>`,
  mount(card) {
    eyeToggle(card); $('#code', card).focus();
    $('#back', card).onclick = () => showAuth('forgot');
    $('form', card).onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('#go', card);
      setBusy(btn, true);
      try {
        const r = await api('/auth/reset', { method: 'POST', auth: false,
          body: { email: authState.email, code: $('#code', card).value, password: $('#pw', card).value } });
        await onLoggedIn(r.token);
        toast('Mot de passe modifié', 'ok');
      } catch (err) { authErr(card, err.message); setBusy(btn, false, 'Changer le mot de passe'); }
    };
  },
};

async function onLoggedIn(token) {
  S.token = token;
  await window.gru.auth.setToken(token);
  await loadSession();
  startApp();
}

async function loadSession() {
  const me = await api('/me');
  S.user = me.user;
  S.sub = me.subscription;
}

async function logout(expired = false) {
  if (S.token && !expired) api('/auth/logout', { method: 'POST' }).catch(() => {});
  S.token = null; S.user = null; S.sub = null;
  await window.gru.auth.setToken(null);
  showAuth('email');
  if (expired) toast('Ta session a expiré, reconnecte-toi.', 'error');
}

// ================= APP SHELL =================
const ROUTES = {
  discover: { tab: 'discover', nav: 'store', render: viewDiscover },
  browse: { tab: 'browse', nav: 'store', render: viewBrowse },
  news: { tab: 'news', nav: 'store', render: viewNews },
  article: { tab: 'news', nav: 'store', render: viewArticle },
  game: { tab: null, nav: 'store', render: viewGame },
  library: { nav: 'library', render: viewLibrary },
  wishlist: { nav: 'wishlist', render: viewWishlist },
  downloads: { nav: 'downloads', render: viewDownloads },
  diamant: { nav: 'diamant', render: viewDiamant },
  settings: { nav: 'settings', render: viewSettings },
};

function startApp() {
  $('#boot').hidden = true;
  $('#auth').hidden = true;
  $('#app').hidden = false;
  S.history = [];
  go('discover');
  refreshLocal();
}

let viewToken = 0;
let heroTimer = null;
function go(name, params = {}, push = true) {
  if (push && S.route) S.history.push(S.route);
  S.route = { name, params };
  closeMenu();
  clearInterval(heroTimer);
  renderSidebar();
  renderTopbar();
  const view = $('#view');
  view.scrollTop = 0;
  const my = ++viewToken;
  view.innerHTML = '<div class="page" style="display:grid;place-items:center;height:60vh"><div class="spinner"></div></div>';
  Promise.resolve(ROUTES[name].render(params))
    .then((html) => {
      if (my !== viewToken) return;
      if (typeof html === 'string') { view.innerHTML = `<div class="page">${html}</div>`; }
      ROUTES[name].mount?.(view, params);
    })
    .catch((err) => {
      if (my !== viewToken) return;
      view.innerHTML = `<div class="page empty offline"><h3>Oups…</h3><div>${esc(err.message)}</div>
        <button class="btn ghost" id="retry">Réessayer</button></div>`;
      $('#retry').onclick = () => go(name, params, false);
    });
}
const rerender = () => go(S.route.name, S.route.params, false);

function renderSidebar() {
  const nav = ROUTES[S.route.name].nav;
  const nDl = Object.values(S.downloads).filter((d) => d.phase === 'download' || d.phase === 'install').length;
  const u = S.user || {};
  const item = (id, icon, label, route, badge = '') =>
    `<button class="sb-item ${nav === id ? 'active' : ''}" data-go="${route}">${ICON[icon]}<span>${label}</span>${badge}</button>`;
  $('#sidebar').innerHTML = `
    <div class="sb-logo"><img src="assets/logo.png" alt=""/><span>Gru Launcher</span></div>
    ${item('store', 'store', 'Boutique', 'discover')}
    ${item('library', 'library', 'Bibliothèque', 'library')}
    ${item('wishlist', 'heart', 'Liste de souhaits', 'wishlist')}
    ${item('downloads', 'download', 'Téléchargements', 'downloads', nDl ? `<span class="sb-badge">${nDl}</span>` : '')}
    <div class="sb-spacer"></div>
    ${isDiamant()
      ? item('diamant', 'diamond', 'Membre Diamant', 'diamant')
      : `<button class="sb-diamant" data-go="diamant"><div class="t">◆ DIAMANT</div><div class="s">Tous les jeux, skins et contenus inédits.</div></button>`}
    ${item('settings', 'settings', 'Paramètres', 'settings')}
    <div class="sb-sep"></div>
    <div class="sb-user" id="sb-user" title="Compte">
      <div class="avatar ${isDiamant() ? 'diamant' : ''}">${esc((u.display_name || '?')[0].toUpperCase())}</div>
      <div><div class="n">${esc(u.display_name)}</div><div class="e">${esc(u.email)}</div></div>
    </div>`;
  $$('#sidebar [data-go]').forEach((b) => (b.onclick = () => go(b.dataset.go)));
  $('#sb-user').onclick = (e) => popMenu(e.currentTarget, [
    { label: 'Paramètres du compte', onClick: () => go('settings') },
    { label: 'Abonnement Diamant', onClick: () => go('diamant') },
    { label: 'Se déconnecter', danger: true, onClick: () => logout() },
  ]);
}

function renderTopbar() {
  const r = ROUTES[S.route.name];
  const tb = $('#topbar');
  if (r.nav !== 'store') { tb.innerHTML = ''; return; }
  const q = S.route.name === 'browse' ? S.route.params.q || '' : '';
  const tab = (id, label) => `<button class="tab ${r.tab === id ? 'active' : ''}" data-tab="${id}">${label}</button>`;
  tb.innerHTML = `
    <div class="search">${ICON.search}<input id="search" placeholder="Recherche en boutique" value="${attr(q)}"/></div>
    <nav class="tabs">${tab('discover', 'Découvrir')}${tab('browse', 'Parcourir')}${tab('news', 'Actus')}</nav>`;
  $$('[data-tab]', tb).forEach((b) => (b.onclick = () => go(b.dataset.tab)));
  const input = $('#search', tb);
  const doSearch = debounce(() => {
    const v = input.value.trim();
    if (S.route.name === 'browse') { S.route.params.q = v; refreshBrowse(); }
    else if (v) { go('browse', { q: v }); setTimeout(() => { const i = $('#search'); i.focus(); i.setSelectionRange(v.length, v.length); }, 0); }
  }, 280);
  input.addEventListener('input', doSearch);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go('browse', { q: input.value.trim() }); });
}

async function loadGames(params = {}) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  const { games } = await api(`/games${qs ? `?${qs}` : ''}`);
  if (!qs) S.games = games;
  return games;
}

async function refreshLocal() {
  S.installed = await window.gru.games.installed();
  S.downloads = { ...(await window.gru.games.downloads()) };
  for (const [slug, info] of Object.entries(S.installed)) S.running[slug] = info.running;
}

// ---------------- action button (buy / install / play) ----------------
function ownsGame(g) { return g.owned || isDiamant(); }

function actionHtml(g, { compact = false } = {}) {
  const d = S.downloads[g.slug];
  if (d && (d.phase === 'download' || d.phase === 'install')) {
    const pct = d.total ? Math.min(100, (d.received / d.total) * 100) : 0;
    const label = d.phase === 'install' ? 'Installation…' : d.total ? `${pct.toFixed(0)} % · ${bytes(d.speed)}/s` : `${bytes(d.received)}`;
    return `<div class="progress"><div class="bar" style="width:${d.phase === 'install' ? 100 : pct}%"></div><span>${label}</span>
      ${d.phase === 'download' ? `<button class="x" data-act="cancel" title="Annuler">${ICON.x}</button>` : ''}</div>`;
  }
  const inst = S.installed[g.slug];
  if (inst && inst.exists !== false) {
    if (S.running[g.slug]) return `<button class="btn ghost" data-act="stop">En cours… (Arrêter)</button>`;
    if (g.has_build && g.version && inst.version && g.version !== inst.version && ownsGame(g))
      return `<button class="btn primary" data-act="install">Mettre à jour</button>`;
    return `<button class="btn primary" data-act="play">${ICON.play} Jouer</button>`;
  }
  if (ownsGame(g)) {
    if (!g.has_build) return `<button class="btn ghost" disabled>Bientôt disponible</button>`;
    return `<button class="btn white" data-act="install">${ICON.download} Installer</button>`;
  }
  if (g.diamond_only) return `<button class="btn diamant" data-act="diamant">◆ Réservé Diamant</button>`;
  return `<button class="btn white" data-act="buy">${compact ? 'Acheter' : 'Buy Now'}</button>`;
}

function updateActions(slug) {
  $$(`.act[data-slug="${CSS.escape(slug)}"]`).forEach((el) => {
    const g = findGame(slug);
    if (g) el.innerHTML = actionHtml(g, { compact: el.dataset.compact === '1' });
  });
}
const gameCache = new Map();
function findGame(slug) { return gameCache.get(slug) || S.games.find((g) => g.slug === slug); }
function remember(games) { games.forEach((g) => gameCache.set(g.slug, g)); return games; }

async function doAction(act, slug, btn) {
  const g = findGame(slug);
  if (!g) return;
  try {
    if (act === 'buy') return checkout(g);
    if (act === 'diamant') return go('diamant');
    if (act === 'install') return installGame(g);
    if (act === 'cancel') return window.gru.games.cancel(slug);
    if (act === 'play') {
      btn && (btn.disabled = true);
      await window.gru.games.launch(slug);
      toast(`Lancement de ${g.title}…`, 'ok');
    }
    if (act === 'stop') await window.gru.games.stop(slug);
  } catch (err) {
    toast(err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), 'error');
    updateActions(slug);
  }
}

async function installGame(g) {
  try {
    const info = await api(`/games/${encodeURIComponent(g.slug)}/download`);
    S.downloads[g.slug] = { slug: g.slug, phase: 'download', received: 0, total: info.size || 0, speed: 0 };
    updateActions(g.slug); renderSidebar();
    const res = await window.gru.games.install({ slug: g.slug, title: g.title, url: info.url, exePath: info.exe_path, version: info.version, size: info.size, kind: info.kind });
    if (res) toast(`${g.title} est installé !`, 'ok');
  } catch (err) {
    toast(err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), 'error');
  } finally {
    await refreshLocal();
    updateActions(g.slug); renderSidebar();
    if (S.route.name === 'downloads' || S.route.name === 'library') rerender();
  }
}

function checkout(g) {
  modal(`
    <h2>Paiement</h2>
    <div class="checkout-item"><img src="${attr(g.cover_url)}" alt=""/><div><div style="font-weight:700;font-size:16px">${esc(g.title)}</div>
      <div class="muted" style="margin-top:4px">${esc(g.developer || '')}</div></div></div>
    <div class="checkout-total"><span>Total</span><span>${price(g.price_mad)}</span></div>
    <div class="demo-note">Mode démo : aucun paiement réel n'est effectué tant qu'un moyen de paiement n'est pas branché sur le serveur.</div>
    <div class="modal-actions"><button class="btn ghost" id="c">Annuler</button><button class="btn primary" id="ok">Confirmer l'achat</button></div>`,
  (m, close) => {
    $('#c', m).onclick = close;
    $('#ok', m).onclick = async () => {
      const b = $('#ok', m); setBusy(b, true);
      try {
        await api(`/games/${encodeURIComponent(g.slug)}/purchase`, { method: 'POST' });
        g.owned = true; g.wishlisted = false;
        const s = S.games.find((x) => x.slug === g.slug); if (s) s.owned = true;
        close();
        toast(`${g.title} a été ajouté à ta bibliothèque !`, 'ok');
        updateActions(g.slug);
        if (S.route.name === 'game') rerender();
      } catch (err) { toast(err.message, 'error'); setBusy(b, false, "Confirmer l'achat"); }
    };
  });
}

async function toggleWish(slug, el) {
  try {
    const r = await api(`/games/${encodeURIComponent(slug)}/wishlist`, { method: 'POST' });
    const g = findGame(slug); if (g) g.wishlisted = r.wishlisted;
    if (el) el.classList.toggle('on', r.wishlisted);
    toast(r.wishlisted ? 'Ajouté à ta liste de souhaits' : 'Retiré de ta liste de souhaits');
    if (S.route.name === 'wishlist' || S.route.name === 'game') rerender();
  } catch (err) { toast(err.message, 'error'); }
}

function onViewClick(e) {
  const a = e.target.closest('[data-act]');
  if (a && !a.disabled) {
    e.stopPropagation();
    const slug = a.closest('[data-slug]')?.dataset.slug;
    return doAction(a.dataset.act, slug, a);
  }
  const w = e.target.closest('[data-wish]');
  if (w) { e.stopPropagation(); return toggleWish(w.dataset.wish, w); }
  const m = e.target.closest('[data-menu]');
  if (m) { e.stopPropagation(); return libMenu(m.dataset.menu, m); }
  const gl = e.target.closest('[data-game]');
  if (gl) return go('game', { slug: gl.dataset.game });
  const nl = e.target.closest('[data-news]');
  if (nl) return go('article', { id: +nl.dataset.news });
  const gt = e.target.closest('[data-goto]');
  if (gt) return go(gt.dataset.goto);
}
$('#view').addEventListener('click', onViewClick);

// ---------------- download/launch events ----------------
let sbThrottle = 0;
window.gru.games.onProgress((p) => {
  S.downloads[p.slug] = p;
  if (p.phase === 'done' || p.phase === 'error' || p.phase === 'cancelled') {
    delete S.downloads[p.slug];
    if (p.phase === 'error') toast(`Échec de l'installation : ${p.error}`, 'error');
  }
  updateActions(p.slug);
  const now = Date.now();
  if (now - sbThrottle > 1000 || !S.downloads[p.slug]) { sbThrottle = now; renderSidebar(); }
  if (S.route.name === 'downloads') updateDownloadRow(p);
});
window.gru.games.onState(({ slug, running }) => {
  S.running[slug] = running;
  updateActions(slug);
  if (!running) refreshLocal().then(() => { if (S.route.name === 'library') rerender(); });
});

// ================= VIEWS =================
const card = (g) => `
  <div class="card" data-game="${attr(g.slug)}">
    <div class="cover"><img src="${attr(g.cover_url)}" alt="" loading="lazy"/>
      ${g.owned ? '<span class="pill owned">Possédé</span>' : g.diamond_only ? '<span class="pill diamant">◆ Diamant</span>' : ''}
      ${!g.owned ? `<button class="wish-btn ${g.wishlisted ? 'on' : ''}" data-wish="${attr(g.slug)}" title="Liste de souhaits">${ICON.heart}</button>` : ''}
    </div>
    <div class="meta"><div class="k">${esc(g.genres[0] || 'Jeu')}</div><div class="t">${esc(g.title)}</div>
      <div class="p">${g.owned ? 'Dans ta bibliothèque' : isDiamant() ? 'Inclus avec Diamant' : price(g.price_mad)}</div></div>
  </div>`;

function heroTitle(g) {
  const words = g.title.split(' ');
  if (words.length < 2) return esc(g.title);
  return `${esc(words.slice(0, -1).join(' '))} <span>${esc(words[words.length - 1])}</span>`;
}

async function viewDiscover() {
  const [games, plan] = await Promise.all([loadGames(), S.plan || api('/subscription/plan', { auth: false })]);
  S.plan = plan;
  remember(games);
  const featured = games.filter((g) => g.featured).slice(0, 6);
  const heroGames = featured.length ? featured : games.slice(0, 6);
  if (!games.length) return `<div class="empty"><h3>La boutique est vide</h3>Aucun jeu n'a encore été publié.</div>`;
  const slides = heroGames.map((g, i) => `
    <div class="hero-slide ${i === 0 ? 'active' : ''}" data-i="${i}" data-game="${attr(g.slug)}" style="--hero-accent:${attr(g.accent_color)}">
      <div class="hero-bg-blur" style="background-image:url('${attr(g.hero_url || g.cover_url)}')"></div>
      <div class="hero-img" style="background-image:url('${attr(g.hero_url || g.cover_url)}')"></div>
      <div class="hero-shade"></div>
      <div class="hero-content">
        ${g.logo_url ? `<img class="hero-logo" src="${attr(g.logo_url)}" alt="${attr(g.title)}"/>` : `<h2 class="hero-title">${heroTitle(g)}</h2>`}
        <div class="hero-tagline">${esc(g.tagline)}</div>
        <div class="hero-desc">${esc(g.description)}</div>
        ${!ownsGame(g) ? `<div class="hero-price">${price(g.price_mad)}</div>` : ''}
        <span class="act" data-slug="${attr(g.slug)}" style="display:inline-block">${actionHtml(g)}</span>
      </div>
    </div>`).join('');
  const list = heroGames.map((g, i) => `
    <button class="hero-item ${i === 0 ? 'active' : ''}" data-hi="${i}"><div class="fill"></div>
      <img src="${attr(g.cover_url)}" alt=""/><span>${esc(g.title)}</span></button>`).join('');
  const minis = games.slice(0, 4).map((g) => `
    <button class="mini" data-game="${attr(g.slug)}"><img src="${attr(g.cover_url)}" alt=""/>
      <div><div class="t">${esc(g.title)}</div><div class="p">${g.owned ? 'Possédé' : price(g.price_mad)}</div></div></button>`).join('');
  return `
    <div class="hero-wrap" id="hero">
      <div class="hero">${slides}</div>
      <div class="hero-list">${list}</div>
    </div>
    <div class="promo-row">
      <div class="diamant-card" data-goto="diamant">
        <img src="${attr(plan.image_url)}" alt="Abonnement Diamant"/>
        <button class="btn white">Voir plus</button>
      </div>
      <div class="mini-list">${minis}</div>
    </div>
    <h2 class="section-title">Tous les jeux</h2>
    <div class="grid">${games.map(card).join('')}</div>`;
}
ROUTES.discover.mount = (view) => {
  const wrap = $('#hero', view); if (!wrap) return;
  const slides = $$('.hero-slide', wrap), items = $$('.hero-item', wrap);
  const DUR = 7000;
  let cur = 0;
  const show = (i) => {
    cur = (i + slides.length) % slides.length;
    slides.forEach((s, k) => s.classList.toggle('active', k === cur));
    items.forEach((s, k) => {
      s.classList.remove('active');
      if (k === cur) { void s.offsetWidth; s.classList.add('active'); }
    });
  };
  wrap.style.setProperty('--dur', `${DUR}ms`);
  const start = () => { clearInterval(heroTimer); if (slides.length > 1) heroTimer = setInterval(() => show(cur + 1), DUR); };
  items.forEach((b) => (b.onclick = () => { show(+b.dataset.hi); start(); }));
  $('.hero', wrap).addEventListener('mouseenter', () => { clearInterval(heroTimer); wrap.classList.add('paused'); });
  $('.hero', wrap).addEventListener('mouseleave', () => { wrap.classList.remove('paused'); start(); });
  start();
};

const GENRE_ALL = '';
async function viewBrowse(params) {
  await loadGames();
  const genres = [...new Set(S.games.flatMap((g) => g.genres))].sort();
  return `
    <div class="toolbar"><h1 class="page-title">Parcourir</h1>
      <select class="select" id="sort">
        <option value="default">Tri : Par défaut</option><option value="title">Alphabétique</option>
        <option value="newest">Nouveautés</option><option value="price_asc">Prix croissant</option><option value="price_desc">Prix décroissant</option>
      </select></div>
    <div class="browse-layout">
      <div class="browse-main" id="results"></div>
      <div class="filters"><h4>Genres</h4>
        <button class="filter-opt ${!params.genre ? 'active' : ''}" data-genre="${GENRE_ALL}">Tous</button>
        ${genres.map((g) => `<button class="filter-opt ${params.genre === g ? 'active' : ''}" data-genre="${attr(g)}">${esc(g)}</button>`).join('')}
      </div>
    </div>`;
}
ROUTES.browse.mount = (view, params) => {
  const sort = $('#sort', view);
  sort.value = params.sort || 'default';
  sort.onchange = () => { params.sort = sort.value; refreshBrowse(); };
  $$('[data-genre]', view).forEach((b) => (b.onclick = () => {
    params.genre = b.dataset.genre;
    $$('[data-genre]', view).forEach((x) => x.classList.toggle('active', x === b));
    refreshBrowse();
  }));
  refreshBrowse();
};
async function refreshBrowse() {
  const p = S.route.params;
  const el = $('#results'); if (!el) return;
  try {
    const games = remember(await loadGames({ q: p.q, genre: p.genre, sort: p.sort !== 'default' ? p.sort : '' }));
    el.innerHTML = games.length
      ? `${p.q ? `<p class="muted" style="margin:-8px 0 18px">${games.length} résultat${games.length > 1 ? 's' : ''} pour « ${esc(p.q)} »</p>` : ''}<div class="grid">${games.map(card).join('')}</div>`
      : `<div class="empty"><h3>Aucun résultat</h3>Essaie un autre mot-clé ou un autre genre.</div>`;
  } catch (err) { el.innerHTML = `<div class="empty">${esc(err.message)}</div>`; }
}

let newsCache = [];
async function viewNews() {
  const { news } = await api('/news', { auth: false });
  newsCache = news;
  if (!news.length) return `<h1 class="page-title">Actus</h1><div class="empty"><h3>Pas encore d'actus</h3></div>`;
  return `<h1 class="page-title">Actus</h1><div class="news-grid">${news.map((n) => `
    <button class="news-card" data-news="${n.id}"><div class="img" style="background-image:url('${attr(n.image_url)}')"></div>
      <div class="b"><div class="d">${fmtDate(n.published_at)}${n.game_title ? ` · ${esc(n.game_title)}` : ''}</div>
      <h3>${esc(n.title)}</h3><p>${esc(n.summary)}</p></div></button>`).join('')}</div>`;
}
async function viewArticle({ id }) {
  if (!newsCache.length) newsCache = (await api('/news', { auth: false })).news;
  const n = newsCache.find((x) => x.id === id);
  if (!n) return `<div class="empty"><h3>Article introuvable</h3></div>`;
  return `<div class="article">
    <button class="auth-back" style="margin-top:20px" data-goto="news">${ICON.back}<span>Actus</span></button>
    <div class="muted">${fmtDate(n.published_at)}</div><h1>${esc(n.title)}</h1>
    ${n.image_url ? `<div class="img" style="background-image:url('${attr(n.image_url)}')"></div>` : ''}
    <div class="body">${esc(n.body || n.summary)}</div>
    ${n.game_slug ? `<div style="margin-top:28px"><button class="btn ghost" data-game="${attr(n.game_slug)}">Voir ${esc(n.game_title)}</button></div>` : ''}
  </div>`;
}

async function viewGame({ slug }) {
  const { game: g } = await api(`/games/${encodeURIComponent(slug)}`);
  remember([g]);
  const inst = S.installed[g.slug];
  return `
    <div class="game-hero"><div class="bg" style="background-image:url('${attr(g.hero_url || g.cover_url)}')"></div><div class="shade"></div>
      <h1>${esc(g.title)}</h1></div>
    <div class="game-body">
      <div class="game-info">
        <div class="tag">${esc(g.tagline)}</div>
        <div class="desc">${esc(g.description)}</div>
        <div class="genres">${g.genres.map((x) => `<span class="pill">${esc(x)}</span>`).join('')}
          ${g.diamond_only ? '<span class="pill diamant">◆ Exclusivité Diamant</span>' : ''}</div>
        <div class="long">${esc(g.long_description).replace(/\n/g, '<br/>')}</div>
      </div>
      <div class="buy-box" data-slug="${attr(g.slug)}">
        <img src="${attr(g.cover_url)}" alt=""/>
        ${g.owned ? '<div class="pill owned" style="margin-bottom:12px">Dans ta bibliothèque</div>'
          : isDiamant() ? '<div class="pill diamant" style="margin-bottom:12px">◆ Inclus avec Diamant</div>'
          : `<div class="price">${price(g.price_mad)}</div>`}
        <span class="act" data-slug="${attr(g.slug)}">${actionHtml(g)}</span>
        ${!g.owned ? `<button class="btn ghost" data-wish="${attr(g.slug)}">${g.wishlisted ? '♥ Dans ta liste de souhaits' : '♡ Ajouter à la liste de souhaits'}</button>` : ''}
        ${inst ? `<button class="btn ghost" data-menu="${attr(g.slug)}">Gérer</button>` : ''}
        <div style="margin-top:8px">
          <div class="kv"><span>Développeur</span><span>${esc(g.developer || '—')}</span></div>
          <div class="kv"><span>Version</span><span>${esc(g.version)}</span></div>
          <div class="kv"><span>Sortie</span><span>${fmtDate(g.release_date)}</span></div>
          <div class="kv"><span>Taille</span><span>${bytes(g.download_size)}</span></div>
          ${inst ? `<div class="kv"><span>Temps de jeu</span><span>${duration(inst.playtime)}</span></div>` : ''}
        </div>
      </div>
    </div>`;
}

let libFilter = 'all';
async function viewLibrary() {
  const [{ games }] = await Promise.all([api('/library'), refreshLocal()]);
  remember(games);
  const shown = games.filter((g) => libFilter === 'all' || (libFilter === 'installed' && S.installed[g.slug]));
  const seg = (id, l) => `<button class="${libFilter === id ? 'active' : ''}" data-lf="${id}">${l}</button>`;
  return `
    <div class="toolbar"><h1 class="page-title">Bibliothèque</h1><div class="seg">${seg('all', 'Tous')}${seg('installed', 'Installés')}</div></div>
    ${!games.length ? `<div class="empty"><h3>Ta bibliothèque est vide</h3>Achète un jeu dans la boutique ou deviens membre Diamant.
        <div><button class="btn primary" data-goto="discover">Aller à la boutique</button></div></div>`
      : !shown.length ? `<div class="empty"><h3>Aucun jeu installé</h3></div>`
      : `<div class="grid">${shown.map((g) => {
        const inst = S.installed[g.slug];
        return `<div class="card lib-card" data-slug="${attr(g.slug)}">
          <div class="cover" data-game="${attr(g.slug)}"><img src="${attr(g.cover_url)}" alt=""/>
            ${g.source === 'diamant' ? '<span class="pill diamant">◆ Diamant</span>' : ''}
            ${inst ? `<div class="play-overlay" data-act="play"><div class="circle">${ICON.play}</div></div>` : ''}</div>
          <div class="meta"><div class="row"><div style="min-width:0"><div class="t" style="margin:0">${esc(g.title)}</div>
            <div class="sub">${inst ? duration(inst.playtime) : 'Non installé'}</div></div>
            <button class="dots" data-menu="${attr(g.slug)}" title="Options">${ICON.dots}</button></div>
            <span class="act" data-slug="${attr(g.slug)}" data-compact="1">${actionHtml(g, { compact: true })}</span></div>
        </div>`;
      }).join('')}</div>`}`;
}
ROUTES.library.mount = (view) => {
  $$('[data-lf]', view).forEach((b) => (b.onclick = () => { libFilter = b.dataset.lf; rerender(); }));
};

function libMenu(slug, anchor) {
  const g = findGame(slug);
  const inst = S.installed[slug];
  const items = [{ label: 'Page de la boutique', onClick: () => go('game', { slug }) }];
  if (inst) {
    items.push({ label: 'Ouvrir le dossier', onClick: () => window.gru.games.openFolder(slug) });
    if (g?.has_build) items.push({ label: 'Réinstaller / vérifier', onClick: () => installGame(g) });
    items.push({ label: 'Désinstaller', danger: true, onClick: async () => {
      try { if (await window.gru.games.uninstall(slug)) { toast(`${g?.title || slug} désinstallé`); await refreshLocal(); rerender(); } }
      catch (err) { toast(err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), 'error'); }
    } });
  } else if (g && ownsGame(g)) {
    items.push({ label: 'Localiser un jeu déjà installé…', onClick: async () => {
      try {
        const r = await window.gru.games.locate({ slug, title: g.title, exePath: g.exe_path, version: g.version });
        if (r) { toast(`${g.title} trouvé !`, 'ok'); await refreshLocal(); rerender(); }
      } catch (err) { toast(err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), 'error'); }
    } });
  }
  popMenu(anchor, items);
}

async function viewWishlist() {
  const { games } = await api('/wishlist');
  remember(games);
  return `<h1 class="page-title">Liste de souhaits</h1>
    ${games.length ? `<div class="grid">${games.map(card).join('')}</div>`
      : `<div class="empty"><h3>Ta liste de souhaits est vide</h3>Clique sur le ♡ d'un jeu pour l'ajouter ici.
         <div><button class="btn primary" data-goto="browse">Parcourir la boutique</button></div></div>`}`;
}

async function viewDownloads() {
  await refreshLocal();
  if (!S.games.length) await loadGames().catch(() => {});
  const active = Object.values(S.downloads).filter((d) => d.phase === 'download' || d.phase === 'install');
  const inst = Object.entries(S.installed);
  const cover = (slug) => attr(findGame(slug)?.cover_url || '');
  return `<h1 class="page-title">Téléchargements</h1>
    <h2 class="section-title" style="margin-top:0">En cours</h2>
    <div id="dl-active">${active.length ? active.map((d) => dlRow(d, cover(d.slug))).join('') : '<p class="muted">Aucun téléchargement en cours.</p>'}</div>
    <h2 class="section-title">Installés</h2>
    ${inst.length ? inst.map(([slug, i]) => `
      <div class="dl-row" data-slug="${attr(slug)}"><img src="${cover(slug)}" alt=""/>
        <div class="info"><div class="t">${esc(i.title || slug)}</div>
          <div class="s">Version ${esc(i.version || '?')} · ${bytes(i.size)} · ${esc(i.dir)}${i.exists === false ? ' · <b style="color:#ff8e91">dossier introuvable</b>' : ''}</div></div>
        <button class="dots" data-menu="${attr(slug)}">${ICON.dots}</button></div>`).join('')
      : '<p class="muted">Aucun jeu installé.</p>'}`;
}
function dlRow(d, cover) {
  const pct = d.total ? Math.min(100, (d.received / d.total) * 100) : 0;
  return `<div class="dl-row" id="dl-${attr(d.slug)}" data-slug="${attr(d.slug)}"><img src="${cover}" alt=""/>
    <div class="info"><div class="t">${esc(d.title || d.slug)}</div>
      <div class="s">${d.phase === 'install' ? 'Installation…' : `${bytes(d.received)} / ${bytes(d.total)} · ${bytes(d.speed)}/s`}</div>
      <div class="progress"><div class="bar" style="width:${d.phase === 'install' ? 100 : pct}%"></div></div></div>
    ${d.phase === 'download' ? '<button class="btn sm danger" data-act="cancel">Annuler</button>' : ''}</div>`;
}
function updateDownloadRow(p) {
  const el = document.getElementById(`dl-${p.slug}`);
  if (!S.downloads[p.slug]) { rerender(); return; }
  const html = dlRow(p, attr(findGame(p.slug)?.cover_url || ''));
  if (el) el.outerHTML = html;
  else { const a = $('#dl-active'); if (a) { if (!a.querySelector('.dl-row')) a.innerHTML = ''; a.insertAdjacentHTML('beforeend', html); } }
}

async function viewDiamant() {
  const [plan, me] = await Promise.all([api('/subscription/plan', { auth: false }), api('/me')]);
  S.plan = plan; S.sub = me.subscription; renderSidebar();
  const sub = S.sub;
  return `
    <div class="dm-hero">
      <img src="${attr(plan.image_url)}" alt=""/>
      <div style="flex:1">
        ${sub ? `<div class="dm-status">◆ Tu es membre Diamant ${sub.cancelled ? "jusqu'au" : '· renouvellement le'} ${fmtDate(sub.expires_at)}${sub.cancelled ? ' (résilié)' : ''}</div>` : ''}
        <div class="muted" style="letter-spacing:.3em;font-weight:700;font-size:12px">ABONNEMENT</div>
        <h1>Diamant</h1>
        <div class="muted">Le meilleur de Gru Launcher, en illimité.</div>
        <div class="perks">${plan.perks.map((p) => `<div class="perk">${ICON[p.icon] || ICON.star}<div><b>${esc(p.title)}</b><span>${esc(p.text)}</span></div></div>`).join('')}</div>
        <div class="price">${price(plan.price_mad)} <small>/ ${plan.period_days} jours</small></div>
        ${!sub ? `<button class="btn diamant" id="sub" style="height:52px;padding:0 34px;font-size:16px">Devenir membre Diamant</button>`
          : sub.cancelled ? `<button class="btn diamant" id="sub" style="height:52px;padding:0 34px;font-size:16px">Réactiver / prolonger</button>`
          : `<button class="btn danger" id="cancel">Résilier l'abonnement</button>`}
      </div>
    </div>`;
}
ROUTES.diamant.mount = (view) => {
  const sub = $('#sub', view), cancel = $('#cancel', view);
  if (sub) sub.onclick = () => modal(`
    <h2>Abonnement Diamant</h2>
    <div class="checkout-item"><img src="${attr(S.plan.image_url)}" alt="" style="width:80px;height:80px"/><div><b>Diamant — ${S.plan.period_days} jours</b>
      <div class="muted" style="margin-top:4px">Accès à tous les jeux du catalogue</div></div></div>
    <div class="checkout-total"><span>Total</span><span>${price(S.plan.price_mad)}</span></div>
    <div class="demo-note">Mode démo : aucun paiement réel n'est effectué tant qu'un moyen de paiement n'est pas branché sur le serveur.</div>
    <div class="modal-actions"><button class="btn ghost" id="c">Annuler</button><button class="btn diamant" id="ok">S'abonner</button></div>`,
  (m, close) => {
    $('#c', m).onclick = close;
    $('#ok', m).onclick = async () => {
      setBusy($('#ok', m), true);
      try { await api('/subscription/subscribe', { method: 'POST' }); close(); toast('Bienvenue dans le club Diamant ◆', 'ok'); rerender(); }
      catch (err) { toast(err.message, 'error'); setBusy($('#ok', m), false, "S'abonner"); }
    };
  });
  if (cancel) cancel.onclick = () => modal(`
    <h2>Résilier Diamant ?</h2><p class="muted">Tu garderas tes avantages jusqu'au ${fmtDate(S.sub.expires_at)}. Les jeux achetés restent dans ta bibliothèque.</p>
    <div class="modal-actions" style="margin-top:20px"><button class="btn ghost" id="c">Garder Diamant</button><button class="btn danger" id="ok">Résilier</button></div>`,
  (m, close) => {
    $('#c', m).onclick = close;
    $('#ok', m).onclick = async () => {
      try { await api('/subscription/cancel', { method: 'POST' }); close(); toast('Abonnement résilié'); rerender(); }
      catch (err) { toast(err.message, 'error'); }
    };
  });
};

async function viewSettings() {
  S.settings = await window.gru.settings.get();
  const u = S.user;
  return `<div class="settings"><h1 class="page-title">Paramètres</h1>
    <div class="set-card"><h3>Compte</h3>
      <div class="set-row"><div class="field"><label>Adresse e-mail</label><input class="input" value="${attr(u.email)}" disabled/></div></div>
      <div class="set-row"><div class="field"><label for="dn">Nom d'affichage</label><input class="input" id="dn" maxlength="32" value="${attr(u.display_name)}"/></div>
        <button class="btn ghost" id="save-dn">Enregistrer</button></div>
    </div>
    <div class="set-card"><h3>Mot de passe</h3>
      <div class="set-row"><div class="field"><label for="cp">Mot de passe actuel</label><input class="input" id="cp" type="password" autocomplete="current-password"/></div></div>
      <div class="set-row"><div class="field"><label for="np">Nouveau mot de passe</label><input class="input" id="np" type="password" autocomplete="new-password"/></div>
        <button class="btn ghost" id="save-pw">Changer</button></div>
    </div>
    <div class="set-card"><h3>Installation des jeux</h3>
      <div class="set-row" style="align-items:center"><div class="path" id="dir">${esc(S.settings.installDir)}</div><button class="btn ghost" id="pick">Modifier</button></div>
      <p class="muted" style="margin:0;font-size:12px">Les nouveaux jeux seront installés dans ce dossier.</p>
    </div>
    <div class="set-card"><h3>Serveur</h3>
      <div class="set-row"><div class="field"><label for="api">Adresse de l'API</label><input class="input" id="api" value="${attr(S.settings.apiUrl)}"/></div>
        <button class="btn ghost" id="save-api">Enregistrer</button></div>
    </div>
    <div class="set-card" style="display:flex;justify-content:space-between;align-items:center">
      <div><b>Gru Launcher</b> <span class="muted">v${esc(S.settings.version)}</span></div>
      <button class="btn danger" id="logout">${ICON.logout} Se déconnecter</button>
    </div></div>`;
}
ROUTES.settings.mount = (view) => {
  $('#save-dn', view).onclick = async () => {
    try { await api('/me', { method: 'PUT', body: { display_name: $('#dn', view).value } }); await loadSession(); renderSidebar(); toast('Nom mis à jour', 'ok'); }
    catch (err) { toast(err.message, 'error'); }
  };
  $('#save-pw', view).onclick = async () => {
    try {
      await api('/me', { method: 'PUT', body: { current_password: $('#cp', view).value, new_password: $('#np', view).value } });
      $('#cp', view).value = ''; $('#np', view).value = ''; toast('Mot de passe modifié', 'ok');
    } catch (err) { toast(err.message, 'error'); }
  };
  $('#pick', view).onclick = async () => { const d = await window.gru.settings.pickInstallDir(); if (d) { $('#dir', view).textContent = d; toast('Dossier mis à jour', 'ok'); } };
  $('#save-api', view).onclick = async () => {
    const v = $('#api', view).value.trim().replace(/\/+$/, '');
    if (!/^https?:\/\//.test(v)) return toast('Adresse invalide', 'error');
    S.settings = { ...S.settings, ...(await window.gru.settings.set({ apiUrl: v })) };
    toast('Serveur mis à jour — reconnecte-toi', 'ok');
    logout(true);
  };
  $('#logout', view).onclick = () => logout();
};

// ================= BOOT =================
(async function boot() {
  S.settings = await window.gru.settings.get();
  S.token = await window.gru.auth.getToken();
  if (!S.token) return showAuth('email');
  try {
    await loadSession();
    startApp();
  } catch (err) {
    if (err.status === 401 || !S.token) return; // logout() already showed auth
    // offline: show the auth screen with an explanation, but keep the token for a retry
    $('#boot').hidden = true;
    const el = $('#auth'); el.hidden = false;
    el.innerHTML = `<div class="auth-card" style="text-align:center"><img class="auth-logo" src="assets/logo.png" alt=""/>
      <h1 class="center">Hors ligne</h1><p class="muted">${esc(err.message)}</p>
      <button class="btn primary block" id="retry">Réessayer</button></div>`;
    $('#retry').onclick = () => location.reload();
  }
})();

/* Gru Launcher — renderer */
'use strict';

// ---------------- utils ----------------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const attr = esc;
const money = (n) => `${Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} MAD`;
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
  check: '<svg viewBox="0 0 24 24"><path d="M4 12.5l5 5L20 6.5"/></svg>',
  ban: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg>',
  wallet: '<svg viewBox="0 0 24 24"><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><path d="M4 7.5V17a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 7.5z"/><circle cx="16" cy="13.5" r="1.2"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 2.5l8 3v6c0 5-3.4 8.7-8 10-4.6-1.3-8-5-8-10v-6l8-3z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
  logout: '<svg viewBox="0 0 24 24"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11"/></svg>',
};

// ---------------- state ----------------
const S = {
  settings: null,
  token: null,
  user: null,
  sub: null,
  plans: null,
  games: [],
  installed: {},
  downloads: {},
  running: {},
  route: { name: 'discover', params: {} },
  history: [],
};
// Subscription tiers: essentiel < gold < diamant
const PLAN_NAME = { essentiel: 'Essentiel', gold: 'Gold', diamant: 'Diamant' };
const subPlan = () => (S.sub ? (PLAN_NAME[S.sub.plan] ? S.sub.plan : 'diamant') : null);
const subName = () => PLAN_NAME[subPlan()] || '';
/** True if the current subscription includes game g. */
// Diamant: every game. Gold: all but early-access (diamond_only) games. Essentiel: the games the member chose.
const covers = (g) => {
  const p = subPlan();
  if (!p) return false;
  if (p === 'diamant') return true;
  if (g.diamond_only) return false;
  return p === 'gold' || !!g.claimed;
};
const claimsLeft = () => (S.sub?.claim_limit ?? 0) - (S.sub?.claims ?? 0);
const canClaim = (g) => subPlan() === 'essentiel' && !g.owned && !g.claimed && !g.diamond_only;
/** Image paths from the admin API are relative to the server ("/images/..."). */
const absUrl = (u) => (u && u.startsWith('/') ? S.settings.apiUrl.replace(/\/$/, '') + u : u || '');
const loadPlans = async () => (S.plans = (await api('/subscription/plans', { auth: false })).plans);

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

// ---------------- launcher auto-update ----------------
// The main process checks GitHub Releases, downloads in the background and installs on quit.
S.update = { state: 'idle' };
const appShown = () => !$('#app').hidden;
function onUpdateState(s) {
  const was = S.update.state;
  S.update = s || { state: 'idle' };
  if (!appShown()) return;
  renderSidebar();
  const st = $('#upd-status');
  if (st) st.textContent = updateStatusText();
  if (S.update.state === 'ready' && was !== 'ready') toast(`La version ${S.update.version} du launcher est prête. Redémarre pour l'installer.`, 'ok');
}
window.gru.update.get().then(onUpdateState);
window.gru.update.onState(onUpdateState);

function updateStatusText() {
  const u = S.update;
  return {
    dev: 'Mises à jour désactivées en mode développement',
    checking: 'Recherche de mises à jour…',
    latest: 'Tu as la dernière version',
    downloading: `Téléchargement de la version ${u.version || ''}… ${u.percent || 0} %`,
    ready: `Version ${u.version} prête, redémarre pour l'installer`,
    error: 'Impossible de vérifier les mises à jour pour le moment',
  }[u.state] || '';
}

function updateHtml() {
  const u = S.update;
  if (u.state === 'ready') return `<button class="sb-update" id="sb-update">${ICON.download}<div><b>Mise à jour ${esc(u.version)}</b><span>Redémarrer pour l'installer</span></div></button>`;
  if (u.state === 'downloading') return `<div class="sb-update dl"><div><b>Mise à jour ${esc(u.version || '')}</b><span>Téléchargement… ${u.percent || 0} %</span></div><div class="bar" style="width:${u.percent || 0}%"></div></div>`;
  return '';
}

function installUpdate() {
  const busy = Object.values(S.downloads).some((d) => d.phase === 'download' || d.phase === 'install');
  const playing = Object.values(S.running).some(Boolean);
  const doInstall = () => window.gru.update.install();
  if (!busy && !playing) return doInstall();
  modal(`<h2>Redémarrer maintenant ?</h2>
    <p class="muted">${busy ? 'Un téléchargement de jeu est en cours, il sera interrompu.' : 'Un jeu est en cours, il risque de se fermer.'}
      La mise à jour s'installera aussi toute seule la prochaine fois que tu fermeras le launcher.</p>
    <div class="modal-actions" style="margin-top:20px"><button class="btn ghost" id="c">Plus tard</button><button class="btn primary" id="ok">Redémarrer</button></div>`,
  (m, close) => { $('#c', m).onclick = close; $('#ok', m).onclick = () => { close(); doInstall(); }; });
}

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
  if (!S.cosmetics) S.cosmetics = await api('/profile/cosmetics').catch(() => null);
}

const findAvatar = (id) => S.cosmetics?.avatars.find((a) => a.id === id);
const findBanner = (id) => S.cosmetics?.banners.find((b) => b.id === id);
/** The player's avatar: their chosen emoji tile, or the first letter of their name. */
function avatarHtml(u, extra = '') {
  const a = findAvatar(u.avatar);
  const ring = S.sub && u === S.user ? `sub-${subPlan()}` : '';
  return a
    ? `<div class="avatar emoji ${ring} ${extra}" style="background:${attr(a.bg)}">${a.emoji}</div>`
    : `<div class="avatar ${ring} ${extra}">${esc((u.display_name || '?')[0].toUpperCase())}</div>`;
}
const bannerStyle = (id) => { const b = findBanner(id); return b ? `background:${attr(b.bg)};background-size:${b.animated ? '300% 300%' : 'cover'}` : ''; };
const bannerCls = (id) => (findBanner(id)?.animated ? 'anim' : '');

/** Profile card: background, avatar, name and member badge. */
function profileCard(u, av = u.avatar, bn = u.banner) {
  const plan = S.sub ? subPlan() : null;
  return `<div class="profile-card ${bannerCls(bn)}" style="${bannerStyle(bn)}">
    ${avatarHtml({ ...u, avatar: av }, 'lg')}
    <div><div class="pn">${esc(u.display_name)}</div>
      ${plan ? `<span class="pill ${plan}">◆ Membre ${esc(subName())}</span>` : '<span class="pc-free">Compte gratuit</span>'}</div>
  </div>`;
}

function editProfile() {
  const c = S.cosmetics;
  if (!c) return toast('Impossible de charger les éléments de profil', 'error');
  const isDiamant = S.sub && subPlan() === 'diamant';
  const pick = { avatar: S.user.avatar || '', banner: S.user.banner || '' };
  const tile = (kind, it, inner, style) => {
    const locked = it.diamant && !isDiamant;
    return `<button class="pf-opt ${kind} ${locked ? 'locked' : ''} ${it.animated ? 'anim' : ''}" data-kind="${kind}" data-id="${attr(it.id)}" style="${style}"
      title="${locked ? 'Réservé aux membres Diamant' : ''}">${inner}${it.diamant ? `<span class="pf-tag">${locked ? '🔒' : '◆'}</span>` : ''}</button>`;
  };
  modal(`<div class="pf-edit"><h2>Personnaliser mon profil</h2>
    <div id="pf-prev">${profileCard(S.user)}</div>
    <h3>Avatar</h3><div class="pf-grid">
      <button class="pf-opt avatar-opt" data-kind="avatar" data-id="">${esc((S.user.display_name || '?')[0].toUpperCase())}</button>
      ${c.avatars.map((a) => tile('avatar', a, a.emoji, `background:${a.bg}`)).join('')}</div>
    <h3>Fond de profil</h3><div class="pf-grid wide">
      <button class="pf-opt banner" data-kind="banner" data-id="" style="background:#1b1b21"><span class="muted" style="font-size:11px">Aucun</span></button>
      ${c.banners.map((b) => tile('banner', b, '', `background:${b.bg};background-size:${b.animated ? '300% 300%' : 'cover'}`)).join('')}</div>
    ${isDiamant ? '' : '<p class="pf-note">◆ Les avatars et fonds marqués d\'un cadenas sont réservés aux membres <b>Diamant</b>. <a href="#" id="pf-plans">Voir les abonnements</a></p>'}
    <div class="modal-actions"><button class="btn ghost" id="c">Annuler</button><button class="btn primary" id="ok">Enregistrer</button></div></div>`,
  (m, close) => {
    const sync = () => {
      $('#pf-prev', m).innerHTML = profileCard(S.user, pick.avatar, pick.banner);
      $$('.pf-opt', m).forEach((b) => b.classList.toggle('on', pick[b.dataset.kind] === b.dataset.id));
    };
    sync();
    $$('.pf-opt', m).forEach((b) => (b.onclick = () => {
      if (b.classList.contains('locked')) return toast('Réservé aux membres Diamant', 'error');
      pick[b.dataset.kind] = b.dataset.id; sync();
    }));
    const pl = $('#pf-plans', m); if (pl) pl.onclick = (e) => { e.preventDefault(); close(); go('diamant'); };
    $('#c', m).onclick = close;
    $('#ok', m).onclick = async () => {
      setBusy($('#ok', m), true);
      try {
        await api('/me', { method: 'PUT', body: pick });
        await loadSession(); close(); rerender(); toast('Profil enregistré', 'ok');
      } catch (err) { toast(err.message, 'error'); setBusy($('#ok', m), false, 'Enregistrer'); }
    };
  });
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
  wallet: { nav: 'wallet', render: viewWallet },
  diamant: { nav: 'diamant', render: viewDiamant },
  settings: { nav: 'settings', render: viewSettings },
  admin: { nav: 'admin', render: viewAdmin },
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
    ${item('wallet', 'wallet', 'Portefeuille', 'wallet', `<span class="sb-bal">${money(u.wallet_mad)}</span>`)}
    <div class="sb-spacer"></div>
    ${updateHtml()}
    ${S.sub
      ? item('diamant', 'diamond', `Membre ${subName()}`, 'diamant')
      : `<button class="sb-diamant" data-go="diamant"><div class="t">◆ ABONNEMENTS</div><div class="s">Essentiel, Gold ou Diamant : des jeux inclus chaque mois.</div></button>`}
    ${u.is_admin ? item('admin', 'shield', 'Administration', 'admin') : ''}
    ${item('settings', 'settings', 'Paramètres', 'settings')}
    <div class="sb-sep"></div>
    <div class="sb-user ${u.banner ? 'has-banner' : ''} ${bannerCls(u.banner)}" id="sb-user" title="Compte" style="${bannerStyle(u.banner)}">
      ${avatarHtml(u)}
      <div><div class="n">${esc(u.display_name)}</div><div class="e">${esc(u.email)}</div></div>
    </div>`;
  $$('#sidebar [data-go]').forEach((b) => (b.onclick = () => go(b.dataset.go)));
  const up = $('#sb-update');
  if (up) up.onclick = installUpdate;
  $('#sb-user').onclick = (e) => popMenu(e.currentTarget, [
    { label: 'Personnaliser mon profil', onClick: () => editProfile() },
    { label: 'Paramètres du compte', onClick: () => go('settings') },
    { label: 'Abonnements', onClick: () => go('diamant') },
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
function ownsGame(g) { return g.owned || covers(g); }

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
    if (act === 'claim' || act === 'unclaim') {
      btn && (btn.disabled = true);
      await api(`/games/${encodeURIComponent(slug)}/claim`, { method: act === 'claim' ? 'POST' : 'DELETE' });
      await loadSession();
      toast(act === 'claim' ? `${g.title} est inclus dans ton abonnement Essentiel` : `${g.title} retiré de tes jeux Essentiel`, 'ok');
      return rerender();
    }
    if (act === 'install') return installGame(g);
    if (act === 'cancel') return window.gru.games.cancel(slug);
    if (act === 'play') {
      btn && (btn.disabled = true);
      // Game link: the game reads GRU_API_URL / GRU_GAME_TOKEN to unlock Battle Pass, skins... (GET /api/game/me).
      const link = await api(`/games/${encodeURIComponent(slug)}/session`, { method: 'POST' })
        .then((r) => ({ apiUrl: S.settings.apiUrl, token: r.token })).catch(() => null);
      await window.gru.games.launch(slug, link);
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

// ---------- wallet ----------
const setBalance = (b) => { if (S.user && b !== undefined) { S.user.wallet_mad = b; renderSidebar(); } };

/** Tops the wallet up with a code. Returns the amount added. */
async function redeemTopUp(code) {
  const r = await api('/wallet/redeem', { method: 'POST', body: { code } });
  setBalance(r.balance_mad);
  toast(`+${money(r.added_mad)} ajoutés à ton portefeuille`, 'ok');
  return r.added_mad;
}

/**
 * Payment window for a game or a subscription, paid from the wallet. When the balance is too low,
 * it shows a code field to top up right there.
 * opts: { title, itemHtml, total, note, okLabel, okClass, okStyle, pay: async () => {} }
 */
function payModal(opts) {
  const free = Number(opts.total) === 0;
  modal(`<h2>${esc(opts.title)}</h2>
    ${opts.itemHtml}${opts.note || ''}
    <div class="checkout-total"><span>Total</span><span>${price(opts.total)}</span></div>
    ${free ? '' : `<div class="pay-wallet" id="pw"></div>`}
    <div class="modal-actions"><button class="btn ghost" id="c">Annuler</button>
      <button class="btn ${opts.okClass || 'primary'}" id="ok" style="${opts.okStyle || ''}"></button></div>`,
  (m, close) => {
    const okLabel = () => (free || S.user.wallet_mad >= opts.total ? opts.okLabel : 'Recharger');
    const draw = () => {
      $('#ok', m).textContent = okLabel();
      if (free) return;
      const bal = S.user.wallet_mad, missing = Math.max(0, opts.total - bal);
      $('#pw', m).innerHTML = `<div class="pw-row">${ICON.wallet}<span>Ton portefeuille</span><b>${money(bal)}</b></div>
        ${missing > 0 ? `<div class="pw-missing">Il te manque <b>${money(missing)}</b>. Entre un code de recharge :</div>
          <div class="field promo-field"><input class="input" id="promo" placeholder="GRU-20MAD-XXXX-XXXX" autocomplete="off" spellcheck="false"/>
          <small>Les codes de recharge sont donnés par l'équipe Gru.</small></div>`
        : `<div class="pw-after">Après l'achat : ${money(bal - opts.total)}</div>`}`;
      const el = $('#promo', m);
      if (el) {
        el.addEventListener('input', () => el.classList.remove('error'));
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
        setTimeout(() => el.focus(), 50);
      }
    };
    const submit = async () => {
      const b = $('#ok', m);
      if (b.disabled) return;
      if (!free && S.user.wallet_mad < opts.total) {
        const el = $('#promo', m), code = el.value.trim().toUpperCase();
        if (!code) { el.classList.add('error'); el.focus(); return toast('Entre un code de recharge', 'error'); }
        setBusy(b, true);
        try { await redeemTopUp(code); } catch (err) { toast(err.message, 'error'); }
        setBusy(b, false, okLabel()); draw();
        return;
      }
      setBusy(b, true);
      try { const r = await opts.pay(); setBalance(r?.balance_mad); close(); }
      catch (err) { toast(err.message, 'error'); setBusy(b, false, okLabel()); }
    };
    $('#c', m).onclick = close;
    $('#ok', m).onclick = submit;
    draw();
  });
}

function checkout(g) {
  payModal({
    title: 'Paiement',
    itemHtml: `<div class="checkout-item"><img src="${attr(g.cover_url)}" alt=""/><div><div style="font-weight:700;font-size:16px">${esc(g.title)}</div>
      <div class="muted" style="margin-top:4px">${esc(g.developer || '')}</div></div></div>`,
    total: Number(g.price_mad),
    okLabel: Number(g.price_mad) === 0 ? 'Ajouter à ma bibliothèque' : "Payer avec mon portefeuille",
    pay: async () => {
      const r = await api(`/games/${encodeURIComponent(g.slug)}/purchase`, { method: 'POST' });
      g.owned = true; g.wishlisted = false;
      const s = S.games.find((x) => x.slug === g.slug); if (s) s.owned = true;
      toast(`${g.title} a été ajouté à ta bibliothèque !`, 'ok');
      updateActions(g.slug);
      if (S.route.name === 'game') rerender();
      return r;
    },
  });
}

const TX_KIND = { topup: 'Recharge', game: 'Jeu', subscription: 'Abonnement', refund: 'Remboursement', admin: 'Équipe Gru' };
const txHtml = (list) => (list.length ? `<div class="wtx">${list.map((t) => `<div class="wtx-row">
        <div><b>${esc(t.label || TX_KIND[t.kind] || t.kind)}</b><div class="muted">${TX_KIND[t.kind] || ''} · ${fmtDate(t.created_at)}</div></div>
        <span class="${t.amount_mad > 0 ? 'plus' : 'minus'}">${t.amount_mad > 0 ? '+' : '−'}${money(Math.abs(t.amount_mad))}</span></div>`).join('')}</div>`
  : '<p class="muted" style="margin:0">Aucune opération pour le moment.</p>');

async function viewWallet() {
  const w = await api('/wallet');
  setBalance(w.balance_mad);
  return `<div class="settings"><h1 class="page-title">Portefeuille</h1>
    <div class="wallet-card"><div><div class="wl">Solde disponible</div><div class="wb">${money(w.balance_mad)}</div>
      <div class="wl" style="margin-top:6px">Sert à acheter des jeux et des abonnements.</div></div>${ICON.wallet}</div>
    <div class="set-card"><h3>Recharger avec un code</h3>
      <div class="set-row"><div class="field"><input class="input" id="wcode" placeholder="GRU-20MAD-XXXX-XXXX" autocomplete="off" spellcheck="false" style="font-family:Consolas,monospace;letter-spacing:.06em"/></div>
        <button class="btn primary" id="wredeem">Recharger</button></div>
      <p class="muted" style="margin:0;font-size:12px">Les codes de recharge sont donnés par l'équipe Gru. Chaque code ajoute son montant à ton solde.</p></div>
    <div class="set-card"><h3>Historique</h3>
      ${txHtml(w.transactions)}</div></div>`;
}
ROUTES.wallet.mount = (view) => {
  const el = $('#wcode', view), b = $('#wredeem', view);
  const go = async () => {
    const code = el.value.trim().toUpperCase();
    if (!code) { el.focus(); return toast('Entre un code de recharge', 'error'); }
    setBusy(b, true);
    try { await redeemTopUp(code); rerender(); } catch (err) { toast(err.message, 'error'); setBusy(b, false, 'Recharger'); }
  };
  b.onclick = go;
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  el.focus();
};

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
      <div class="p">${g.owned ? 'Dans ta bibliothèque' : covers(g) ? `Inclus avec ${subName()}` : price(g.price_mad)}</div></div>
  </div>`;

function heroTitle(g) {
  const words = g.title.split(' ');
  if (words.length < 2) return esc(g.title);
  return `${esc(words.slice(0, -1).join(' '))} <span>${esc(words[words.length - 1])}</span>`;
}

async function viewDiscover() {
  const [games, plans] = await Promise.all([loadGames(), S.plans || loadPlans()]);
  const plan = plans.find((x) => x.plan === 'diamant') || plans[plans.length - 1];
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
        <img src="${attr(plan.image_url)}" alt="Abonnements"/>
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
  const { news } = await api('/news');
  newsCache = news;
  if (!news.length) return `<h1 class="page-title">Actus</h1><div class="empty"><h3>Pas encore d'actus</h3></div>`;
  return `<h1 class="page-title">Actus</h1><div class="news-grid">${news.map((n) => `
    <button class="news-card" data-news="${n.id}"><div class="img" style="background-image:url('${attr(n.image_url)}')"></div>
      <div class="b"><div class="d">${n.members_only ? '<span class="pill diamant">◆ Offre membres</span> ' : ''}${fmtDate(n.published_at)}${n.game_title ? ` · ${esc(n.game_title)}` : ''}</div>
      <h3>${esc(n.title)}</h3><p>${esc(n.summary)}</p></div></button>`).join('')}</div>`;
}
async function viewArticle({ id }) {
  if (!newsCache.length) newsCache = (await api('/news')).news;
  const n = newsCache.find((x) => x.id === id);
  if (!n) return `<div class="empty"><h3>Article introuvable</h3></div>`;
  return `<div class="article">
    <button class="auth-back" style="margin-top:20px" data-goto="news">${ICON.back}<span>Actus</span></button>
    <div class="muted">${n.members_only ? '<span class="pill diamant">◆ Offre membres</span> ' : ''}${fmtDate(n.published_at)}</div><h1>${esc(n.title)}</h1>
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
          ${g.diamond_only ? '<span class="pill diamant">◆ Exclusivité Diamant</span>' : ''}
          ${(g.gifts || []).includes('battle_pass') ? '<span class="pill gift">🎁 Passe de combat exclusif offert</span>' : ''}</div>
        <div class="long">${esc(g.long_description).replace(/\n/g, '<br/>')}</div>
      </div>
      <div class="buy-box" data-slug="${attr(g.slug)}">
        <img src="${attr(g.cover_url)}" alt=""/>
        ${g.owned ? '<div class="pill owned" style="margin-bottom:12px">Dans ta bibliothèque</div>'
          : covers(g) ? `<div class="pill ${subPlan()}" style="margin-bottom:12px">◆ Inclus avec ${subName()}</div>`
          : !g.diamond_only && !S.sub ? `<div class="price">${price(g.price_mad)}</div><div class="muted" style="margin:-6px 0 12px;font-size:12px">ou inclus avec Gold et Diamant</div>`
          : `<div class="price">${price(g.price_mad)}</div>`}
        <span class="act" data-slug="${attr(g.slug)}">${actionHtml(g)}</span>
        ${canClaim(g) ? (claimsLeft() > 0
          ? `<button class="btn plan-cta go" style="--plan:#e8e8ee" data-act="claim">Choisir avec Essentiel (${claimsLeft()} restant${claimsLeft() > 1 ? 's' : ''})</button>`
          : '<div class="muted" style="font-size:12px;margin-bottom:10px">Tu as choisi tes 3 jeux Essentiel. Retires-en un pour choisir celui-ci.</div>') : ''}
        ${subPlan() === 'essentiel' && g.claimed && !g.owned ? '<button class="btn ghost" data-act="unclaim">Retirer de mes jeux Essentiel</button>' : ''}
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
            ${PLAN_NAME[g.source] ? `<span class="pill ${g.source}">◆ ${PLAN_NAME[g.source]}</span>` : ''}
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
  const [plans, me] = await Promise.all([loadPlans(), api('/me')]);
  S.sub = me.subscription; renderSidebar();
  const sub = S.sub, cur = subPlan();
  // One period is selected at a time, across all cards (like radio buttons).
  if (!S.planPick || (S.planPick.plan === cur && !sub.cancelled)) {
    S.planPick = cur === 'diamant' && !sub.cancelled ? null : { plan: 'diamant', months: 12 };
  }
  const pick = S.planPick;
  const periodLabel = (m) => (m === 1 ? '1 mois' : `${m} mois`);
  const every = (m) => (m === 1 ? 'par mois' : `tous les ${m} mois`);
  const planCard = (p) => {
    const mine = cur === p.plan;
    const active = mine && !sub.cancelled;
    const chosen = pick?.plan === p.plan;
    const periods = active ? '' : `<div class="plan-periods">${p.periods.map((x) => `
        <button class="period ${chosen && pick.months === x.months ? 'on' : ''}" data-pick="${p.plan}" data-months="${x.months}">
          ${x.best_value ? '<span class="best">Meilleure offre</span>' : ''}
          <div class="pt">${periodLabel(x.months)}</div>
          <div class="pp"><b>${price(x.price_mad)}</b> ${every(x.months)}</div>
          ${x.saving_pct > 0 ? `<div class="ps">−${x.saving_pct} % par rapport au paiement mensuel</div>` : ''}
          <span class="radio"></span>
        </button>`).join('')}</div>`;
    const claims = active && p.plan === 'essentiel'
      ? `<div class="plan-note">${sub.claims}/${sub.claim_limit} jeux gratuits choisis. Choisis-les depuis la page d'un jeu.</div>` : '';
    const label = mine ? 'Réactiver' : !sub ? "S'abonner" : `Passer à ${esc(p.short)}`;
    const btn = active
      ? `<button class="btn danger plan-cta" data-cancel>Résilier l'abonnement</button>`
      : `<button class="btn plan-cta ${chosen ? 'go' : ''} ${p.plan === 'diamant' ? 'fg-light' : ''}" data-sub="${p.plan}" ${chosen ? '' : 'disabled'}>${label}</button>`;
    return `
      <div class="plan-card ${mine ? 'mine' : ''}" style="--plan:${attr(p.color)};--head-bg:${attr(p.header_bg)};--head-fg:${attr(p.header_fg)}">
        <div class="plan-head"><span>${esc(p.short.toUpperCase())}</span>${mine ? '<span class="plan-tag">Ton abonnement</span>' : ''}</div>
        <div class="plan-body">
          <ul class="plan-feats">${p.features.map((f) => `<li class="${f.included ? 'on' : 'off'}">${f.included ? ICON.check : ICON.ban}<span>${esc(f.label)}</span></li>`).join('')}</ul>
          ${claims}${periods}${btn}
        </div>
      </div>`;
  };
  return `
    <h1 class="page-title">Abonnements</h1>
    ${sub ? `<div class="dm-status">◆ Tu es membre ${subName()} ${sub.cancelled ? "jusqu'au" : '· renouvellement le'} ${fmtDate(sub.expires_at)}${sub.cancelled ? ' (résilié)' : ''}</div>` : ''}
    <div class="plans">${plans.map(planCard).join('')}</div>`;
}
ROUTES.diamant.mount = (view) => {
  $$('[data-pick]', view).forEach((b) => (b.onclick = () => {
    S.planPick = { plan: b.dataset.pick, months: Number(b.dataset.months) };
    rerender();
  }));
  $$('[data-sub]', view).forEach((b) => (b.onclick = () => {
    const p = S.plans.find((x) => x.plan === b.dataset.sub);
    const per = p.periods.find((x) => x.months === S.planPick?.months);
    if (!per) return;
    const switching = S.sub && subPlan() !== p.plan;
    const len = per.months === 1 ? '1 mois' : `${per.months} mois`;
    payModal({
      title: p.name,
      itemHtml: `<div class="checkout-item" style="--plan:${attr(p.color)}"><div class="plan-gem">${ICON.diamond}</div>
        <div><b>${esc(p.short)} — ${len}</b><div class="muted" style="margin-top:4px">${per.saving_pct > 0 ? `−${per.saving_pct} % par rapport au paiement mensuel` : 'Sans engagement'}</div></div></div>`,
      note: switching ? `<p class="muted" style="margin:14px 0 0">${esc(p.short)} remplace ton abonnement ${subName()} dès maintenant, pour ${len}.</p>` : '',
      total: per.price_mad,
      okLabel: "S'abonner",
      okClass: `plan-cta go ${p.plan === 'diamant' ? 'fg-light' : ''}`,
      okStyle: `--plan:${p.color}`,
      pay: async () => {
        const r = await api('/subscription/subscribe', { method: 'POST', body: { plan: p.plan, months: per.months } });
        S.planPick = null;
        toast(`Bienvenue dans le club ${p.short} ◆`, 'ok'); rerender();
        return r;
      },
    });
  }));
  const cancel = $('[data-cancel]', view);
  if (cancel) cancel.onclick = () => modal(`
    <h2>Résilier ${subName()} ?</h2><p class="muted">Tu garderas tes avantages jusqu'au ${fmtDate(S.sub.expires_at)}. Les jeux achetés restent dans ta bibliothèque.</p>
    <div class="modal-actions" style="margin-top:20px"><button class="btn ghost" id="c">Garder ${subName()}</button><button class="btn danger" id="ok">Résilier</button></div>`,
  (m, close) => {
    $('#c', m).onclick = close;
    $('#ok', m).onclick = async () => {
      try { await api('/subscription/cancel', { method: 'POST' }); close(); toast('Abonnement résilié'); rerender(); }
      catch (err) { toast(err.message, 'error'); }
    };
  });
};

// ================= ADMIN =================
/** The game whose players get their own admin tab (Battle Pass gifts). */
const PLAYERS_GAME = { slug: 'ile-eclair', title: 'Ile Éclair' };
const ADMIN_TABS = { games: 'Jeux', news: 'Actus', codes: 'Codes de recharge', players: `Joueurs ${PLAYERS_GAME.title}`, users: 'Utilisateurs' };
const GAME_FORM = [
  ['Général', [
    { k: 'title', label: 'Titre', req: true },
    { k: 'slug', label: 'Identifiant (slug)', req: true, hint: 'minuscules et tirets, ex. sky-forge' },
    { k: 'tagline', label: 'Accroche' },
    { k: 'developer', label: 'Développeur' },
    { k: 'genres', label: 'Genres', hint: 'séparés par des virgules' },
    { k: 'price_mad', label: 'Prix (MAD)', type: 'number', step: '0.01' },
    { k: 'release_date', label: 'Date de sortie', type: 'date' },
    { k: 'accent_color', label: "Couleur d'accent", type: 'color' },
    { k: 'description', label: 'Description courte', type: 'textarea', rows: 2, wide: true },
    { k: 'long_description', label: 'Description longue', type: 'textarea', rows: 5, wide: true },
  ]],
  ['Images', [
    { k: 'cover_url', label: 'Jaquette', image: 1000, hint: 'format portrait, environ 3:4', wide: true },
    { k: 'hero_url', label: 'Bannière', image: 1920, hint: 'format large, environ 16:9', wide: true },
    { k: 'logo_url', label: 'Logo (optionnel)', image: 800, hint: 'PNG transparent conseillé, remplace le titre dans le carrousel', wide: true },
  ]],
  ['Téléchargement', [
    { k: 'download_url', label: 'URL du build', hint: 'lien GitHub Release (.zip, .exe ou setup)', wide: true },
    { k: 'install_kind', label: "Type d'installation", type: 'select', options: { auto: 'Auto (selon le nom du fichier)', zip: 'Archive .zip', exe: '.exe portable', installer: 'Installateur (setup)' } },
    { k: 'exe_path', label: 'Exécutable du jeu', hint: 'ex. SkyForge.exe' },
    { k: 'version', label: 'Version', hint: 'augmenter pour proposer une mise à jour' },
    { k: 'download_size', label: 'Taille (octets)', type: 'number' },
  ]],
  ['Boutique', [
    { k: 'sort_order', label: "Ordre d'affichage", type: 'number' },
    { k: 'published', label: 'Publié dans la boutique', type: 'check' },
    { k: 'featured', label: 'Mis en avant (carrousel)', type: 'check' },
    { k: 'diamond_only', label: 'Accès anticipé (réservé Diamant)', type: 'check' },
  ]],
];
const GAME_DEFAULTS = { price_mad: 0, version: '1.0.0', accent_color: '#33b8fa', install_kind: 'auto', sort_order: 0, published: 1, featured: 0, diamond_only: 0, download_size: 0, release_date: new Date().toISOString().slice(0, 10) };

function formField(f, v) {
  const id = `f-${f.k}`;
  const val = v ?? '';
  let input;
  if (f.type === 'textarea') input = `<textarea class="input" id="${id}" rows="${f.rows || 3}">${esc(val)}</textarea>`;
  else if (f.type === 'select') input = `<select class="input" id="${id}">${Object.entries(f.options).map(([o, l]) => `<option value="${o}" ${String(val) === o ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  else if (f.image) input = `<div class="img-field">
      <div class="img-prev">${val ? `<img src="${attr(absUrl(val))}" alt=""/>` : '<span>Aucune image</span>'}</div>
      <div class="img-side"><input class="input" id="${id}" value="${attr(val)}" placeholder="URL, ou envoie une image"/>
        <div><button type="button" class="btn ghost sm" data-upload="${f.k}" data-max="${f.image}">Choisir une image…</button>
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-file="${f.k}" hidden/></div></div></div>`;
  else if (f.type === 'check') return `<label class="adm-check"><input type="checkbox" id="${id}" ${val ? 'checked' : ''}/> ${esc(f.label)}</label>`;
  else input = `<input class="input" id="${id}" type="${f.type || 'text'}" ${f.step ? `step="${f.step}"` : ''} value="${attr(val)}"/>`;
  return `<div class="field ${f.wide ? 'wide' : ''}"><label for="${id}">${esc(f.label)}${f.req ? ' *' : ''}</label>${input}${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</div>`;
}

/** Shrinks the picture to max px on its long side and converts it to WebP (GIFs are kept as they are). */
async function prepareImage(file, max) {
  if (file.type === 'image/gif') return file;
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  let blob;
  for (const q of [0.9, 0.8, 0.7, 0.55]) {
    blob = await new Promise((r) => c.toBlob(r, 'image/webp', q));
    if (blob && blob.size <= 1_800_000) break;
  }
  return blob;
}

async function uploadImage(blob) {
  let res;
  try {
    res = await fetch(`${S.settings.apiUrl}/api/admin/images`, {
      method: 'POST', headers: { 'Content-Type': blob.type, Authorization: `Bearer ${S.token}` }, body: blob,
    });
  } catch { throw new Error('Impossible de joindre le serveur'); }
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || `Erreur ${res.status}`);
  return d; // { id, url: "/api/images/12" }
}

/** "Choisir une image…" buttons: pick, shrink, upload, then put the URL in the field. */
function wireImageFields(m) {
  $$('[data-upload]', m).forEach((btn) => {
    const k = btn.dataset.upload;
    const file = $(`[data-file="${k}"]`, m), input = $(`#f-${k}`, m), prev = btn.closest('.img-field').querySelector('.img-prev');
    const show = (u) => { prev.innerHTML = u ? `<img src="${attr(absUrl(u))}" alt=""/>` : '<span>Aucune image</span>'; };
    input.addEventListener('change', () => show(input.value.trim()));
    btn.onclick = () => file.click();
    file.onchange = async () => {
      const f = file.files[0]; file.value = '';
      if (!f) return;
      setBusy(btn, true);
      try {
        const { url } = await uploadImage(await prepareImage(f, Number(btn.dataset.max) || 1600));
        input.value = url; show(url);
        toast('Image envoyée', 'ok');
      } catch (err) { toast(err.message, 'error'); }
      setBusy(btn, false, 'Choisir une image…');
    };
  });
}

function readForm(m, groups) {
  const out = {};
  for (const [, fields] of groups) for (const f of fields) {
    const el = $(`#f-${f.k}`, m);
    if (f.type === 'check') out[f.k] = el.checked;
    else if (f.type === 'number') out[f.k] = el.value === '' ? 0 : Number(el.value);
    else out[f.k] = el.value.trim();
  }
  return out;
}

const adminDone = (msg) => { gameCache.clear(); S.games = []; toast(msg, 'ok'); rerender(); };

function confirmDelete(what, onYes) {
  modal(`<h2>Supprimer ${esc(what)} ?</h2><p class="muted">Cette action est définitive.</p>
    <div class="modal-actions" style="margin-top:20px"><button class="btn ghost" id="c">Annuler</button><button class="btn danger" id="ok">Supprimer</button></div>`,
  (m, close) => {
    $('#c', m).onclick = close;
    $('#ok', m).onclick = async () => {
      setBusy($('#ok', m), true);
      try { await onYes(); close(); } catch (err) { toast(err.message, 'error'); setBusy($('#ok', m), false, 'Supprimer'); }
    };
  });
}

function editGame(g) {
  const v = g || GAME_DEFAULTS;
  modal(`<div class="adm-form"><h2>${g ? `Modifier « ${esc(g.title)} »` : 'Nouveau jeu'}</h2>
    ${GAME_FORM.map(([title, fields]) => `<h3>${title}</h3><div class="adm-grid">${fields.map((f) => formField(f, v[f.k])).join('')}</div>`).join('')}
    <div class="modal-actions adm-actions">${g ? '<button class="btn danger" id="del" style="margin-right:auto">Supprimer</button>' : ''}
      <button class="btn ghost" id="c">Annuler</button><button class="btn primary" id="ok">Enregistrer</button></div></div>`,
  (m, close) => {
    wireImageFields(m);
    $('#c', m).onclick = close;
    if (g) $('#del', m).onclick = () => { close(); confirmDelete(`« ${g.title} »`, async () => { await api(`/admin/games/${g.id}`, { method: 'DELETE' }); adminDone('Jeu supprimé'); }); };
    $('#ok', m).onclick = async () => {
      const data = readForm(m, GAME_FORM);
      if (!data.title || !data.slug) return toast('Le titre et le slug sont obligatoires', 'error');
      setBusy($('#ok', m), true);
      try {
        await api(g ? `/admin/games/${g.id}` : '/admin/games', { method: g ? 'PUT' : 'POST', body: data });
        close(); adminDone(g ? 'Jeu enregistré' : 'Jeu créé');
      } catch (err) {
        toast(/UNIQUE/i.test(err.message) ? 'Ce slug est déjà utilisé' : err.message, 'error');
        setBusy($('#ok', m), false, 'Enregistrer');
      }
    };
  });
}

function editNews(n, games) {
  const v = n || {};
  const NEWS_FORM = [['', [
    { k: 'title', label: 'Titre', req: true, wide: true },
    { k: 'summary', label: 'Résumé', type: 'textarea', rows: 2, wide: true },
    { k: 'body', label: 'Article', type: 'textarea', rows: 7, wide: true },
    { k: 'image_url', label: 'Image', image: 1600, wide: true },
    { k: 'members_only', label: 'Offre membres : visible seulement par les abonnés (mets-y un code promo, une réduction…)', type: 'check', wide: true },
    { k: 'game_id', label: 'Jeu lié', type: 'select', wide: true, options: { '': '— Aucun —', ...Object.fromEntries(games.map((g) => [String(g.id), g.title])) } },
  ]]];
  modal(`<div class="adm-form"><h2>${n ? "Modifier l'actu" : 'Nouvelle actu'}</h2>
    <div class="adm-grid">${NEWS_FORM[0][1].map((f) => formField(f, v[f.k])).join('')}</div>
    <div class="modal-actions adm-actions"><button class="btn ghost" id="c">Annuler</button><button class="btn primary" id="ok">${n ? 'Enregistrer' : 'Publier'}</button></div></div>`,
  (m, close) => {
    wireImageFields(m);
    $('#c', m).onclick = close;
    $('#ok', m).onclick = async () => {
      const data = readForm(m, NEWS_FORM);
      if (!data.title) return toast('Le titre est obligatoire', 'error');
      data.game_id = data.game_id ? Number(data.game_id) : null;
      setBusy($('#ok', m), true);
      try {
        await api(n ? `/admin/news/${n.id}` : '/admin/news', { method: n ? 'PUT' : 'POST', body: data });
        close(); adminDone(n ? 'Actu enregistrée' : 'Actu publiée');
      } catch (err) { toast(err.message, 'error'); setBusy($('#ok', m), false, n ? 'Enregistrer' : 'Publier'); }
    };
  });
}

// ---------- admin: top-up codes ----------

async function copyText(text, msg = 'Copié') {
  try { await navigator.clipboard.writeText(text); toast(msg, 'ok'); }
  catch { toast('Impossible de copier', 'error'); }
}

async function adminCodesHtml() {
  const { codes } = await api('/admin/codes');
  S.adminCodes = codes;
  const status = (c) => c.disabled ? '<span class="pill">Désactivé</span>'
    : !(c.amount_mad > 0) ? '<span class="pill" title="Créé avant le portefeuille : il n\'a pas de montant">Ancien code</span>'
    : c.expired ? '<span class="pill">Expiré</span>'
    : c.max_uses && c.uses >= c.max_uses ? '<span class="pill">Épuisé</span>'
    : '<span class="pill owned">Actif</span>';
  return `<div class="toolbar"><span class="muted">${codes.length} code${codes.length > 1 ? 's' : ''} · chaque code ajoute son montant au portefeuille du joueur</span>
      <button class="btn primary" data-new-codes>+ Créer des codes</button></div>
    ${codes.length ? `<table class="adm-table"><thead><tr><th>Code</th><th>Montant</th><th>Utilisations</th><th>Expire</th><th>Statut</th><th></th></tr></thead><tbody>
    ${codes.map((c) => `<tr>
      <td><button class="code-chip" data-copy="${attr(c.code)}" title="Copier">${esc(c.code)}</button>
        ${c.note ? `<div class="muted">${esc(c.note)}</div>` : ''}
        ${c.used_by.length ? `<div class="muted" title="${attr(c.used_by.join('\n'))}">Utilisé par ${esc(c.used_by[0])}${c.used_by.length > 1 ? ` +${c.used_by.length - 1}` : ''}</div>` : ''}</td>
      <td><b>${c.amount_mad > 0 ? money(c.amount_mad) : '—'}</b></td>
      <td>${c.uses} / ${c.max_uses || '∞'}</td>
      <td>${c.expires_at ? fmtDate(c.expires_at) : '<span class="muted">—</span>'}</td>
      <td>${status(c)}</td>
      <td style="white-space:nowrap;text-align:right">
        <button class="btn ghost sm" data-toggle-code="${c.id}" data-to="${c.disabled ? 0 : 1}">${c.disabled ? 'Activer' : 'Désactiver'}</button>
        <button class="btn danger sm" data-del-code="${c.id}">Supprimer</button></td>
    </tr>`).join('')}</tbody></table>`
    : '<div class="empty"><h3>Aucun code</h3>Crée des codes de recharge, puis donne-les aux joueurs : ils remplissent leur portefeuille avec.</div>'}`;
}

function newCodes() {
  modal(`<div class="adm-form"><h2>Créer des codes de recharge</h2>
    <div class="adm-grid">
      <div class="field"><label for="cc-count">Nombre de codes</label><input class="input" id="cc-count" type="number" min="1" max="100" value="1"/></div>
      <div class="field"><label for="cc-uses">Utilisations par code</label><input class="input" id="cc-uses" type="number" min="0" value="1"/><small>0 = illimité</small></div>
      <div class="field"><label for="cc-amount">Montant (MAD) *</label><input class="input" id="cc-amount" type="number" min="0.01" step="0.01" value="10"/><small>Ajouté au portefeuille du joueur</small></div>
      <div class="field"><label for="cc-exp">Expire le (optionnel)</label><input class="input" id="cc-exp" type="date"/></div>
      <div class="field"><label for="cc-code">Code personnalisé (optionnel)</label><input class="input" id="cc-code" placeholder="ex. NOEL2026" autocomplete="off"/><small>Laisse vide pour un code aléatoire</small></div>
      <div class="field wide"><label for="cc-note">Note (optionnel)</label><input class="input" id="cc-note" placeholder="ex. pour Karim, gagnant du tournoi" maxlength="200"/></div>
    </div>
    <div class="modal-actions adm-actions"><button class="btn ghost" id="c">Annuler</button><button class="btn primary" id="ok">Créer</button></div></div>`,
  (m, close) => {
    $('#c', m).onclick = close;
    $('#ok', m).onclick = async () => {
      const data = {
        count: Number($('#cc-count', m).value || 1),
        max_uses: Number($('#cc-uses', m).value || 0),
        amount_mad: Number($('#cc-amount', m).value || 0),
        expires_on: $('#cc-exp', m).value || undefined,
        code: $('#cc-code', m).value.trim() || undefined,
        note: $('#cc-note', m).value.trim(),
      };
      setBusy($('#ok', m), true);
      try {
        const { codes } = await api('/admin/codes', { method: 'POST', body: data });
        close(); rerender(); showNewCodes(codes);
      } catch (err) { toast(err.message, 'error'); setBusy($('#ok', m), false, 'Créer'); }
    };
  });
}

function showNewCodes(codes) {
  modal(`<h2>${codes.length > 1 ? `${codes.length} codes créés` : 'Code créé'}</h2>
    <p class="muted" style="margin-top:0">Donne ${codes.length > 1 ? 'ces codes' : 'ce code'} aux joueurs. Tu les retrouves à tout moment dans l'onglet Codes de recharge.</p>
    <div class="code-list">${codes.map((c) => `<button class="code-chip" data-copy="${attr(c)}" title="Copier">${esc(c)}</button>`).join('')}</div>
    <div class="modal-actions" style="margin-top:20px"><button class="btn ghost" id="all">Tout copier</button><button class="btn primary" id="c">OK</button></div>`,
  (m, close) => {
    $('#c', m).onclick = close;
    $('#all', m).onclick = () => copyText(codes.join('\n'), codes.length > 1 ? 'Codes copiés' : 'Code copié');
    $$('[data-copy]', m).forEach((b) => (b.onclick = () => copyText(b.dataset.copy, 'Code copié')));
  });
}

function mountAdminCodes(view) {
  const nb = $('[data-new-codes]', view);
  if (nb) nb.onclick = newCodes;
  $$('[data-copy]', view).forEach((b) => (b.onclick = () => copyText(b.dataset.copy, 'Code copié')));
  $$('[data-toggle-code]', view).forEach((b) => (b.onclick = async () => {
    setBusy(b, true);
    try { await api(`/admin/codes/${b.dataset.toggleCode}`, { method: 'PUT', body: { disabled: b.dataset.to === '1' } }); rerender(); }
    catch (err) { toast(err.message, 'error'); rerender(); }
  }));
  $$('[data-del-code]', view).forEach((b) => (b.onclick = () => {
    const c = S.adminCodes.find((x) => x.id === Number(b.dataset.delCode));
    confirmDelete(`le code ${c.code}`, async () => { await api(`/admin/codes/${c.id}`, { method: 'DELETE' }); toast('Code supprimé', 'ok'); rerender(); });
  }));
}

// ---------- admin: players of one game (exclusive Battle Pass) ----------
async function adminPlayersHtml() {
  const { game, players } = await api(`/admin/games/${PLAYERS_GAME.slug}/players`);
  S.adminPlayers = players;
  const q = (S.adminPlayersQuery || '').toLowerCase();
  const shown = players.filter((u) => !q || u.display_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
  const nOwn = players.filter((u) => u.owns).length, nGift = players.filter((u) => u.gifts.includes('battle_pass')).length;
  return `<div class="toolbar"><span class="muted">${nOwn} joueur${nOwn > 1 ? 's' : ''} possède${nOwn > 1 ? 'nt' : ''} ${esc(game.title)} · ${nGift} passe${nGift > 1 ? 's' : ''} de combat offert${nGift > 1 ? 's' : ''}</span>
      <input class="input" id="pl-search" placeholder="Chercher un joueur…" value="${attr(S.adminPlayersQuery || '')}" style="max-width:260px"/></div>
    <p class="muted" style="margin:-4px 0 14px;font-size:12px">Le passe de combat exclusif offert ici est débloqué dans le jeu, quel que soit l'abonnement du joueur. Le jeu le voit dans <code>perks.battle_pass</code> et <code>gifts</code>.</p>
    <table class="adm-table"><thead><tr><th>Joueur</th><th>${esc(game.title)}</th><th>Abonnement</th><th>Passe de combat</th><th></th></tr></thead><tbody>
    ${shown.map((u) => {
      const gift = u.gifts.includes('battle_pass');
      return `<tr>
        <td><div class="pl-who">${avatarHtml(u)}<div><b>${esc(u.display_name)}</b><div class="muted">${esc(u.email)}</div></div></div></td>
        <td>${u.owns ? `<span class="pill owned">Possède (${esc(u.owned_by)})</span>` : '<span class="muted">Ne l\'a pas</span>'}</td>
        <td>${u.plan ? `<span class="pill ${attr(u.plan)}">◆ ${esc(PLAN_NAME[u.plan] || u.plan)}</span>` : '<span class="muted">—</span>'}</td>
        <td>${gift ? `<span class="pill gift">🎁 Offert${u.gifted_at ? ` le ${fmtDate(u.gifted_at)}` : ''}</span>`
          : u.battle_pass_plan ? '<span class="pill">Inclus avec son abonnement</span>' : '<span class="muted">Non</span>'}</td>
        <td style="text-align:right;white-space:nowrap">${gift
          ? `<button class="btn danger sm" data-bp="${u.id}" data-to="0">Retirer</button>`
          : `<button class="btn primary sm" data-bp="${u.id}" data-to="1">🎁 Offrir le passe</button>`}</td>
      </tr>`;
    }).join('') || '<tr><td colspan="5" class="muted">Aucun joueur trouvé.</td></tr>'}</tbody></table>`;
}

function mountAdminPlayers(view) {
  const search = $('#pl-search', view);
  if (search) {
    let t;
    search.oninput = () => { clearTimeout(t); t = setTimeout(() => { S.adminPlayersQuery = search.value; rerender(); }, 250); };
    if (S.adminPlayersQuery) { search.focus(); search.setSelectionRange(search.value.length, search.value.length); }
  }
  $$('[data-bp]', view).forEach((b) => (b.onclick = async () => {
    const u = S.adminPlayers.find((x) => x.id === Number(b.dataset.bp));
    const given = b.dataset.to === '1';
    setBusy(b, true);
    try {
      await api(`/admin/games/${PLAYERS_GAME.slug}/players/${u.id}`, { method: 'PUT', body: { perk: 'battle_pass', given } });
      toast(given ? `Passe de combat offert à ${u.display_name}` : `Passe de combat retiré à ${u.display_name}`, 'ok');
      rerender();
    } catch (err) { toast(err.message, 'error'); rerender(); }
  }));
}

async function viewAdmin({ tab = 'games' } = {}) {
  if (!S.user?.is_admin) return `<div class="empty"><h3>Accès réservé aux administrateurs</h3></div>`;
  const tabs = `<nav class="tabs adm-tabs">${Object.entries(ADMIN_TABS).map(([id, l]) => `<button class="tab ${tab === id ? 'active' : ''}" data-admtab="${id}">${l}</button>`).join('')}</nav>`;
  let body = '';
  if (tab === 'games') {
    const { games } = await api('/admin/games');
    S.adminGames = games;
    body = `<div class="toolbar"><span class="muted">${games.length} jeu${games.length > 1 ? 'x' : ''}</span><button class="btn primary" data-new="game">+ Nouveau jeu</button></div>
      <div class="adm-list">${games.map((g) => `
        <button class="adm-row" data-edit-game="${g.id}">
          <img src="${attr(absUrl(g.cover_url))}" alt=""/>
          <div class="adm-main"><b>${esc(g.title)}</b><span>${esc(g.slug)} · v${esc(g.version)} · ${price(g.price_mad)}</span></div>
          <div class="adm-pills">
            ${g.published ? '<span class="pill owned">Publié</span>' : '<span class="pill">Brouillon</span>'}
            ${g.featured ? '<span class="pill">En avant</span>' : ''}
            ${g.diamond_only ? '<span class="pill diamant">◆ Accès anticipé</span>' : ''}
            ${g.download_url ? '' : '<span class="pill" style="color:#f5c86b">Pas de build</span>'}
          </div>
        </button>`).join('') || '<div class="empty">Aucun jeu.</div>'}</div>`;
  } else if (tab === 'news') {
    const [{ news }, { games }] = await Promise.all([api('/news'), api('/admin/games')]);
    S.adminNews = news; S.adminGames = games;
    body = `<div class="toolbar"><span class="muted">${news.length} actu${news.length > 1 ? 's' : ''}</span><button class="btn primary" data-new="news">+ Nouvelle actu</button></div>
      <div class="adm-list">${news.map((n) => `
        <div class="adm-row">
          ${n.image_url ? `<img src="${attr(n.image_url)}" alt=""/>` : '<div class="adm-ph"></div>'}
          <div class="adm-main"><b>${esc(n.title)}${n.members_only ? ' <span class="pill diamant">◆ Membres</span>' : ''}</b><span>${fmtDate(n.published_at)}${n.game_title ? ` · ${esc(n.game_title)}` : ''}</span></div>
          <div class="adm-pills"><button class="btn ghost sm" data-edit-news="${n.id}">Modifier</button><button class="btn danger sm" data-del-news="${n.id}">Supprimer</button></div>
        </div>`).join('') || '<div class="empty">Aucune actu.</div>'}</div>`;
  } else if (tab === 'codes') {
    body = await adminCodesHtml();
  } else if (tab === 'players') {
    body = await adminPlayersHtml();
  } else {
    const { users } = await api('/admin/users');
    body = `<div class="toolbar"><span class="muted">${users.length} compte${users.length > 1 ? 's' : ''}</span></div>
      <table class="adm-table"><thead><tr><th>Compte</th><th>Inscrit le</th><th>Abonnement</th><th>Solde</th><th>Achats</th><th>Admin</th></tr></thead><tbody>
      ${users.map((u) => `<tr>
        <td><b>${esc(u.display_name)}</b><div class="muted">${esc(u.email)}</div></td>
        <td>${fmtDate(u.created_at)}</td>
        <td>${u.plan ? `<span class="pill ${attr(u.plan)}">◆ ${esc(PLAN_NAME[u.plan] || u.plan)}</span>` : '<span class="muted">—</span>'}</td>
        <td><button class="btn ghost sm" data-admin-wallet="${u.id}" title="Gérer le portefeuille">${money(u.wallet_mad)} · Gérer</button></td>
        <td>${u.purchases}</td>
        <td>${u.id === S.user.id ? '<span class="pill owned">Toi</span>'
          : `<button class="btn ${u.is_admin ? 'danger' : 'ghost'} sm" data-admin-user="${u.id}" data-to="${u.is_admin ? 0 : 1}">${u.is_admin ? 'Retirer admin' : 'Rendre admin'}</button>`}</td>
      </tr>`).join('')}</tbody></table>`;
  }
  return `<div class="toolbar"><h1 class="page-title">Administration</h1>${tabs}</div>${body}`;
}
/** Admin: credit, debit or set a player's balance. */
async function adminWallet(id) {
  let w;
  try { w = await api(`/admin/users/${id}/wallet`); } catch (err) { return toast(err.message, 'error'); }
  const ACT = { add: 'Ajouter', remove: 'Retirer', set: 'Fixer le solde' };
  let act = 'add';
  modal(`<h2>Portefeuille de ${esc(w.user.display_name)}</h2>
    <p class="muted" style="margin:-10px 0 16px">${esc(w.user.email)} · solde actuel <b>${money(w.balance_mad)}</b></p>
    <div class="seg" style="margin-bottom:16px">${Object.entries(ACT).map(([k, l]) => `<button type="button" data-wact="${k}" class="${k === act ? 'active' : ''}">${l}</button>`).join('')}</div>
    <div class="field"><label>Montant (MAD)</label><input class="input" id="aw-amount" inputmode="decimal" placeholder="20" autocomplete="off"/></div>
    <div class="field"><label>Motif (facultatif, le joueur le voit dans son historique)</label><input class="input" id="aw-note" maxlength="120" placeholder="Cadeau, remboursement…" autocomplete="off"/></div>
    <p class="muted" id="aw-next" style="min-height:18px;margin:0 0 16px"></p>
    <div class="modal-actions"><button class="btn ghost" id="aw-cancel">Annuler</button><button class="btn primary" id="aw-ok" disabled>Ajouter</button></div>
    <h3 style="margin:22px 0 4px;font-size:15px">Historique</h3><div class="aw-hist">${txHtml(w.transactions)}</div>`, (m, close) => {
    const inp = $('#aw-amount', m), ok = $('#aw-ok', m), out = $('#aw-next', m);
    const read = () => {
      const t = inp.value.trim().replace(/\s/g, '').replace(',', '.');
      return /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : null;
    };
    const paint = () => {
      const n = read(), cur = w.balance_mad;
      const next = n === null ? null : Math.round((act === 'add' ? cur + n : act === 'remove' ? cur - n : n) * 100) / 100;
      const valid = next !== null && next >= 0 && next <= 10000 && next !== cur;
      out.textContent = next === null ? (inp.value.trim() ? 'Montant invalide (ex. 20 ou 5,50)' : '')
        : next < 0 ? `Ce joueur n'a que ${money(cur)}` : next > 10000 ? 'Le solde ne peut pas dépasser 10 000 MAD' : `Nouveau solde : ${money(next)}`;
      ok.disabled = !valid;
      ok.textContent = ACT[act];
    };
    $$('[data-wact]', m).forEach((b) => (b.onclick = () => {
      act = b.dataset.wact;
      $$('[data-wact]', m).forEach((x) => x.classList.toggle('active', x === b));
      paint(); inp.focus();
    }));
    inp.oninput = paint;
    $('#aw-cancel', m).onclick = close;
    ok.onclick = async () => {
      setBusy(ok, true);
      try {
        const r = await api(`/admin/users/${id}/wallet`, { method: 'POST', body: { action: act, amount_mad: read(), note: $('#aw-note', m).value.trim() } });
        if (id === S.user.id) setBalance(r.balance_mad);
        toast(`${w.user.display_name} a maintenant ${money(r.balance_mad)}`, 'ok');
        close(); rerender();
      } catch (err) { toast(err.message, 'error'); setBusy(ok, false, ACT[act]); }
    };
    m.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !ok.disabled) ok.click(); });
    inp.focus();
  });
}
ROUTES.admin.mount = (view, params) => {
  mountAdminCodes(view);
  mountAdminPlayers(view);
  $$('[data-admtab]', view).forEach((b) => (b.onclick = () => { S.route.params = { tab: b.dataset.admtab }; rerender(); }));
  const nb = $('[data-new]', view);
  if (nb) nb.onclick = () => (nb.dataset.new === 'game' ? editGame(null) : editNews(null, S.adminGames));
  $$('[data-edit-game]', view).forEach((b) => (b.onclick = () => editGame(S.adminGames.find((g) => g.id === Number(b.dataset.editGame)))));
  $$('[data-edit-news]', view).forEach((b) => (b.onclick = () => editNews(S.adminNews.find((n) => n.id === Number(b.dataset.editNews)), S.adminGames)));
  $$('[data-del-news]', view).forEach((b) => (b.onclick = () => {
    const n = S.adminNews.find((x) => x.id === Number(b.dataset.delNews));
    confirmDelete(`l'actu « ${n.title} »`, async () => { await api(`/admin/news/${n.id}`, { method: 'DELETE' }); adminDone('Actu supprimée'); });
  }));
  $$('[data-admin-wallet]', view).forEach((b) => (b.onclick = () => adminWallet(Number(b.dataset.adminWallet))));
  $$('[data-admin-user]', view).forEach((b) => (b.onclick = async () => {
    setBusy(b, true);
    try { await api(`/admin/users/${b.dataset.adminUser}`, { method: 'PUT', body: { is_admin: b.dataset.to === '1' } }); toast('Droits mis à jour', 'ok'); rerender(); }
    catch (err) { toast(err.message, 'error'); rerender(); }
  }));
};

async function viewSettings() {
  S.settings = await window.gru.settings.get();
  const u = S.user;
  return `<div class="settings"><h1 class="page-title">Paramètres</h1>
    <div class="set-card"><h3>Profil</h3>${profileCard(u)}
      <div style="margin-top:14px"><button class="btn ghost" id="edit-profile">Personnaliser l'avatar et le fond</button></div></div>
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
      <div><b>Gru Launcher</b> <span class="muted">v${esc(S.settings.version)}</span>
        <div class="muted" id="upd-status" style="font-size:12px;margin-top:4px">${esc(updateStatusText())}</div></div>
      <div style="display:flex;gap:10px">
        ${S.update.state === 'ready' ? '<button class="btn primary" id="upd-install">Redémarrer et mettre à jour</button>'
          : S.update.state !== 'dev' ? '<button class="btn ghost" id="upd-check">Rechercher des mises à jour</button>' : ''}
      <button class="btn danger" id="logout">${ICON.logout} Se déconnecter</button></div>
    </div></div>`;
}
ROUTES.settings.mount = (view) => {
  const uc = $('#upd-check', view), ui = $('#upd-install', view);
  if (uc) uc.onclick = async () => { setBusy(uc, true); await window.gru.update.check(); setBusy(uc, false, 'Rechercher des mises à jour'); };
  if (ui) ui.onclick = installUpdate;
  $('#edit-profile', view).onclick = () => editProfile();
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

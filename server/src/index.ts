/**
 * Gru Launcher API — Cloudflare Worker + D1.
 *
 * Public:   GET  /api/health, /api/games, /api/games/:slug, /api/news, /api/subscription/plans
 *                (/api/subscription/plan = Diamant only, kept for older launchers)
 * Auth:     POST /api/auth/check-email, /api/auth/register, /api/auth/login, /api/auth/logout,
 *                /api/auth/forgot, /api/auth/reset
 * User:     GET  /api/me, /api/library, /api/wishlist, /api/profile/cosmetics
 *           POST /api/games/:slug/session -> token for the game; the game calls GET /api/game/me with it
 *           POST /api/games/:slug/purchase { code }, /api/games/:slug/wishlist (toggle)
 *           GET  /api/games/:slug/download
 *           POST /api/subscription/subscribe { plan: essentiel|gold|diamant, months: 1|3|12, code }, /api/subscription/cancel
 *           POST/DELETE /api/games/:slug/claim (Essentiel: up to 3 free games)
 * Admin:    (Authorization: Bearer <ADMIN_TOKEN> or an admin user session)
 *           GET/POST /api/admin/games, PUT/DELETE /api/admin/games/:id
 *           POST /api/admin/news, PUT/DELETE /api/admin/news/:id
 *           GET /api/admin/users, PUT /api/admin/users/:id { is_admin }
 *           GET/POST /api/admin/users/:id/wallet {action: add|remove|set, amount_mad, note} (change a player's balance)
 *           GET/POST /api/admin/codes, PUT/DELETE /api/admin/codes/:id (wallet top-up codes)
 *           GET /api/admin/games/:slug/players, PUT /api/admin/games/:slug/players/:id {perk, given} (gift a Battle Pass)
 *  Wallet:   GET /api/wallet, POST /api/wallet/redeem {code}; purchases and subscriptions are paid from it
 *           POST /api/admin/images (raw image body) -> served at GET /api/images/:id
 */

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ADMIN_TOKEN?: string;
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
}

type User = { id: number; email: string; display_name: string; is_admin: number; created_at: string; avatar?: string; banner?: string };

const SESSION_DAYS = 30;
const PBKDF2_ITER = 100_000;

// ---------- helpers ----------
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Max-Age': '86400',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS },
  });
}
const err = (message: string, status = 400) => json({ error: message }, status);

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try { return (await req.json()) as T; } catch { throw new HttpError(400, 'Corps de requête JSON invalide'); }
}

const enc = new TextEncoder();
const toHex = (buf: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex: string) => new Uint8Array(hex.match(/.{2}/g)!.map((h) => parseInt(h, 16)));

function randomHex(bytes = 32) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return toHex(a);
}

async function sha256(s: string) {
  return toHex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
}

async function hashPassword(password: string, saltHex?: string) {
  const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITER },
    key,
    256,
  );
  return { hash: toHex(bits), salt: toHex(salt) };
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function normEmail(e: unknown) {
  const s = String(e ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(s) || s.length > 254) throw new HttpError(400, 'Adresse e-mail invalide');
  return s;
}
function checkPassword(p: unknown) {
  const s = String(p ?? '');
  if (s.length < 8) throw new HttpError(400, 'Le mot de passe doit contenir au moins 8 caractères');
  if (s.length > 200) throw new HttpError(400, 'Mot de passe trop long');
  return s;
}

function absolutize(url: string, origin: string) {
  if (!url) return url;
  return url.startsWith('/') ? origin + url : url;
}

function gamePublic(g: Record<string, any>, origin: string) {
  return {
    id: g.id,
    slug: g.slug,
    title: g.title,
    tagline: g.tagline,
    description: g.description,
    long_description: g.long_description,
    price_mad: g.price_mad,
    cover_url: absolutize(g.cover_url, origin),
    hero_url: absolutize(g.hero_url, origin),
    logo_url: absolutize(g.logo_url, origin),
    accent_color: g.accent_color,
    genres: g.genres ? String(g.genres).split(',').map((s: string) => s.trim()).filter(Boolean) : [],
    developer: g.developer,
    version: g.version,
    download_size: g.download_size,
    has_build: !!g.download_url,
    exe_path: g.exe_path,
    featured: !!g.featured,
    diamond_only: !!g.diamond_only,
    release_date: g.release_date,
  };
}

// ---------- auth ----------
async function createSession(env: Env, userId: number) {
  const token = randomHex(32);
  await env.DB.prepare(
    `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, datetime('now', ?))`,
  ).bind(await sha256(token), userId, `+${SESSION_DAYS} days`).run();
  return token;
}

function bearer(req: Request) {
  const h = req.headers.get('Authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : '';
}

async function getUser(req: Request, env: Env): Promise<User | null> {
  const token = bearer(req);
  if (!token || token.length !== 64) return null;
  return env.DB.prepare(
    `SELECT u.id, u.email, u.display_name, u.is_admin, u.created_at, u.avatar, u.banner
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > datetime('now')`,
  ).bind(await sha256(token)).first<User>();
}

async function requireUser(req: Request, env: Env) {
  const u = await getUser(req, env);
  if (!u) throw new HttpError(401, 'Connexion requise');
  return u;
}

async function requireAdmin(req: Request, env: Env) {
  const token = bearer(req);
  if (env.ADMIN_TOKEN && token && timingSafeEqual(token, env.ADMIN_TOKEN)) return;
  const u = await getUser(req, env);
  if (u?.is_admin) return;
  throw new HttpError(403, 'Accès administrateur requis');
}

// ---------- subscription plans ----------
type PlanId = 'essentiel' | 'gold' | 'diamant';
const PLAN_IDS: PlanId[] = ['diamant', 'gold', 'essentiel']; // display order
const isPlan = (p: unknown): p is PlanId => typeof p === 'string' && (PLAN_IDS as string[]).includes(p);
const PLAN_NAME: Record<PlanId, string> = { essentiel: 'Essentiel', gold: 'Gold', diamant: 'Diamant' };
/** Essentiel members pick up to this many games to play for free. */
const ESSENTIEL_CLAIMS = 3;

/** Price in MAD for each billing period, in months. */
const PLAN_PRICES: Record<PlanId, Record<number, number>> = {
  diamant: { 12: 50, 3: 18, 1: 6 },
  gold: { 12: 25, 3: 6, 1: 3 },
  essentiel: { 12: 8, 3: 3, 1: 1 },
};
const isMonths = (m: unknown): m is number => m === 1 || m === 3 || m === 12;

/** Feature table, in display order. A string value replaces the label for that plan. */
const PLAN_FEATURES: { key: string; label: string; plans: Partial<Record<PlanId, true | string>> }[] = [
  { key: 'battle_pass', label: 'Battle Pass', plans: { diamant: true, gold: true } },
  { key: 'exclusive_skins', label: 'Skins exclusifs', plans: { diamant: true, gold: true } },
  { key: 'free_games', label: 'Jeux gratuits', plans: { diamant: true, gold: true, essentiel: `Jusqu'à ${ESSENTIEL_CLAIMS} jeux gratuits` } },
  { key: 'member_badge', label: 'Badge de membre', plans: { diamant: true, gold: true, essentiel: true } },
  { key: 'profile_cosmetics', label: "Fonds d'écran d'avatar et avatars exclusifs pour le profil", plans: { diamant: true } },
  { key: 'member_offers', label: 'Offres membres', plans: { diamant: true, gold: true, essentiel: true } },
  { key: 'early_access', label: 'Accès anticipé aux nouveaux jeux', plans: { diamant: true } },
  { key: 'online_multiplayer', label: 'Multijoueur en ligne', plans: { diamant: true, gold: true, essentiel: true } },
];

const COLORS: Record<PlanId, { color: string; header_bg: string; header_fg: string }> = {
  diamant: { color: '#2f7bff', header_bg: '#000000', header_fg: '#2f8bff' },
  gold: { color: '#f8c53f', header_bg: '#f8c53f', header_fg: '#111111' },
  essentiel: { color: '#e8e8ee', header_bg: '#ffffff', header_fg: '#111111' },
};

function plans(origin: string) {
  return PLAN_IDS.map((id) => {
    const p = PLAN_PRICES[id];
    return {
      plan: id,
      name: `Abonnement ${PLAN_NAME[id]}`,
      short: PLAN_NAME[id],
      ...COLORS[id],
      image_url: id === 'diamant' ? origin + '/images/diamant.webp' : '',
      claim_limit: id === 'essentiel' ? ESSENTIEL_CLAIMS : null,
      periods: [12, 3, 1].map((months) => ({
        months,
        price_mad: p[months],
        // saving compared with paying the 1-month price every month
        saving_pct: months === 1 ? 0 : Math.round((1 - p[months] / (p[1] * months)) * 100),
        best_value: id === 'diamant' && months === 12,
      })),
      features: PLAN_FEATURES.map((f) => ({
        key: f.key,
        label: typeof f.plans[id] === 'string' ? (f.plans[id] as string) : f.label,
        included: !!f.plans[id],
      })),
    };
  });
}

/** Games a subscription includes: Diamant = all, Gold = all but early-access (diamond_only), Essentiel = claimed games. */
function planCovers(plan: string | null | undefined, g: Record<string, any>, claimed: boolean) {
  if (plan === 'diamant') return true;
  if (g.diamond_only) return false;
  if (plan === 'gold') return true;
  return plan === 'essentiel' && claimed;
}

/** In-game items an admin can give a player for one game. */
const GIFT_PERKS = ['battle_pass'] as const;
async function giftsFor(env: Env, userId: number, gameId: number) {
  const { results } = await env.DB.prepare('SELECT perk FROM game_grants WHERE user_id = ? AND game_id = ?').bind(userId, gameId).all<{ perk: string }>();
  return results.map((r) => r.perk);
}

// ---------- member perks ----------
/** Profile avatars and backgrounds. diamant: true = only for Diamant members ("avatars exclusifs"). */
const AVATARS = [
  { id: 'gamepad', emoji: '🎮', bg: 'linear-gradient(135deg,#2b5876,#4e4376)' },
  { id: 'rocket', emoji: '🚀', bg: 'linear-gradient(135deg,#1d2b64,#3a6073)' },
  { id: 'cat', emoji: '🐱', bg: 'linear-gradient(135deg,#ee9ca7,#c96b84)' },
  { id: 'fox', emoji: '🦊', bg: 'linear-gradient(135deg,#f2994a,#c0571d)' },
  { id: 'alien', emoji: '👾', bg: 'linear-gradient(135deg,#43c6ac,#277a6a)' },
  { id: 'robot', emoji: '🤖', bg: 'linear-gradient(135deg,#757f9a,#4a5068)' },
  { id: 'crown', emoji: '👑', bg: 'linear-gradient(135deg,#1c4fb8,#2f7bff 50%,#8fb7ff)', diamant: true },
  { id: 'gem', emoji: '💎', bg: 'linear-gradient(135deg,#0d1e45,#2f7bff)', diamant: true },
  { id: 'dragon', emoji: '🐉', bg: 'linear-gradient(135deg,#134e5e,#71b280)', diamant: true },
  { id: 'unicorn', emoji: '🦄', bg: 'linear-gradient(135deg,#a770ef,#cf8bf3,#fdb99b)', diamant: true },
  { id: 'fire', emoji: '🔥', bg: 'linear-gradient(135deg,#7a1712,#f12711,#f5af19)', diamant: true },
  { id: 'star', emoji: '🌟', bg: 'linear-gradient(135deg,#232526,#414345)', diamant: true },
];
const BANNERS = [
  { id: 'night', bg: 'linear-gradient(135deg,#1f1f26,#2a2a35)' },
  { id: 'ocean', bg: 'linear-gradient(135deg,#0f2a4a,#1d5c8a)' },
  { id: 'forest', bg: 'linear-gradient(135deg,#0f2f22,#2e6b4a)' },
  { id: 'sunset', bg: 'linear-gradient(135deg,#4a1d3a,#b2453c)' },
  { id: 'diamond', bg: 'linear-gradient(120deg,#0d1e45,#1c4fb8,#2f7bff,#1c4fb8,#0d1e45)', animated: true, diamant: true },
  { id: 'aurora', bg: 'linear-gradient(120deg,#0b3d3a,#1f8a70,#6c4bb4,#1f8a70,#0b3d3a)', animated: true, diamant: true },
  { id: 'galaxy', bg: 'radial-gradient(circle at 20% 30%,#ffffff22 0 1px,transparent 2px),radial-gradient(circle at 70% 60%,#ffffff33 0 1px,transparent 2px),linear-gradient(135deg,#0b0b2a,#3b1d6e,#0b0b2a)', diamant: true },
  { id: 'gold', bg: 'linear-gradient(120deg,#3a2a05,#b8860b,#f5d76e,#b8860b,#3a2a05)', animated: true, diamant: true },
];

/** The avatar and background actually shown: Diamant ones fall back to none when Diamant ends. */
function cosmetics(u: { avatar?: string; banner?: string }, plan: string | null | undefined) {
  const ok = (item?: { diamant?: boolean }) => !!item && (!item.diamant || plan === 'diamant');
  const a = AVATARS.find((x) => x.id === u.avatar);
  const b = BANNERS.find((x) => x.id === u.banner);
  return { avatar: ok(a) ? a!.id : '', banner: ok(b) ? b!.id : '' };
}

/** What a game may unlock for this player, from the plan's feature table. */
function perksFor(plan: string | null | undefined) {
  const out: Record<string, boolean> = {};
  for (const f of PLAN_FEATURES) out[f.key] = isPlan(plan) && !!f.plans[plan];
  return out;
}

async function claimedIds(env: Env, userId: number) {
  const { results } = await env.DB.prepare('SELECT game_id FROM subscription_claims WHERE user_id = ?').bind(userId).all<{ game_id: number }>();
  return new Set(results.map((r) => r.game_id));
}

async function activeSubscription(env: Env, userId: number) {
  return env.DB.prepare(
    `SELECT id, plan, period_months, price_mad, started_at, expires_at, cancelled FROM subscriptions
      WHERE user_id = ? AND expires_at > datetime('now') ORDER BY expires_at DESC LIMIT 1`,
  ).bind(userId).first<{ id: number; plan: string; period_months: number; price_mad: number; started_at: string; expires_at: string; cancelled: number }>();
}

// ---------- rate limiting ----------
// Counters live in D1. A rule is [key, max attempts, window in minutes].
type Rule = [string, number, number];
const clientIp = (req: Request) => req.headers.get('CF-Connecting-IP') || 'local';

async function checkLimits(env: Env, rules: Rule[]) {
  for (const [key, max] of rules) {
    const r = await env.DB.prepare(
      `SELECT count, CAST((julianday(reset_at) - julianday('now')) * 1440 AS INTEGER) + 1 AS mins
         FROM rate_limits WHERE key = ? AND reset_at > datetime('now')`,
    ).bind(key).first<{ count: number; mins: number }>();
    if (r && r.count >= max) {
      throw new HttpError(429, `Trop de tentatives. Réessaie dans ${r.mins} minute${r.mins > 1 ? 's' : ''}.`);
    }
  }
}

async function countAttempt(env: Env, rules: Rule[]) {
  await env.DB.batch(rules.map(([key, , minutes]) => env.DB.prepare(
    `INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, datetime('now', ?))
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN rate_limits.reset_at <= datetime('now') THEN 1 ELSE rate_limits.count + 1 END,
       reset_at = CASE WHEN rate_limits.reset_at <= datetime('now') THEN excluded.reset_at ELSE rate_limits.reset_at END`,
  ).bind(key, `+${minutes} minutes`)));
  if (Math.random() < 0.02) await env.DB.prepare(`DELETE FROM rate_limits WHERE reset_at <= datetime('now')`).run();
}

/**
 * Refuses when a limit is reached, then runs fn. Failed attempts (a 4xx error such as a wrong
 * password or code) always count; successful ones count too when countSuccess is set.
 */
async function limited<T>(env: Env, rules: Rule[], fn: () => Promise<T>, countSuccess = false): Promise<T> {
  await checkLimits(env, rules);
  try {
    const r = await fn();
    if (countSuccess) await countAttempt(env, rules);
    return r;
  } catch (e) {
    if (e instanceof HttpError && e.status >= 400 && e.status < 500 && e.status !== 429) await countAttempt(env, rules);
    throw e;
  }
}

// ---------- wallet ----------
// There is no card payment. Players top up their wallet with codes an admin creates (each code
// carries an amount), then games and subscriptions are paid from the wallet.
const normCode = (c: unknown) => String(c ?? '').trim().toUpperCase();
const cents = (mad: number) => Math.round(Number(mad) * 100);
const mad = (c: number) => `${String(c / 100).replace('.', ',')} MAD`;

/** A random code that shows its value: GRU-20MAD-XXXX-XXXX ("5,50" MAD is written 5V50). */
function randomCode(amountCents: number) {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
  const b = crypto.getRandomValues(new Uint8Array(8));
  const s = [...b].map((x) => abc[x % abc.length]).join('');
  const whole = Math.floor(amountCents / 100), rest = amountCents % 100;
  const value = rest ? `${whole}V${String(rest).padStart(2, '0')}` : String(whole);
  return `GRU-${value}MAD-${s.slice(0, 4)}-${s.slice(4)}`;
}

async function walletBalance(env: Env, userId: number) {
  return (await env.DB.prepare('SELECT wallet_cents FROM users WHERE id = ?').bind(userId).first<{ wallet_cents: number }>())?.wallet_cents ?? 0;
}

/** Adds a code's amount to the wallet. 5 wrong codes per account per 15 minutes. */
async function redeemCode(env: Env, user: User, raw: unknown) {
  return limited(env, [[`promo:${user.id}`, 5, 15]], async () => {
    const code = normCode(raw);
    if (!code) throw new HttpError(400, 'Entre un code');
    const c = await env.DB.prepare(
      `SELECT *, (expires_at IS NOT NULL AND expires_at <= datetime('now')) AS expired FROM promo_codes WHERE code = ?`,
    ).bind(code).first<any>();
    if (!c || c.disabled || !(c.amount_cents > 0)) throw new HttpError(400, 'Code invalide');
    if (c.expired) throw new HttpError(400, 'Ce code a expiré');
    if (await env.DB.prepare('SELECT 1 FROM promo_redemptions WHERE code_id = ? AND user_id = ?').bind(c.id, user.id).first()) {
      throw new HttpError(400, 'Tu as déjà utilisé ce code');
    }
    const r = await env.DB.prepare('UPDATE promo_codes SET uses = uses + 1 WHERE id = ? AND (max_uses = 0 OR uses < max_uses)').bind(c.id).run();
    if (!r.meta.changes) throw new HttpError(400, 'Ce code a déjà été utilisé');
    const label = `Recharge ${mad(c.amount_cents)}`;
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET wallet_cents = wallet_cents + ? WHERE id = ?').bind(c.amount_cents, user.id),
      env.DB.prepare("INSERT INTO wallet_tx (user_id, amount_cents, kind, label) VALUES (?, ?, 'topup', ?)").bind(user.id, c.amount_cents, `${label} (code ${code})`),
      env.DB.prepare('INSERT INTO promo_redemptions (code_id, code, user_id, item) VALUES (?, ?, ?, ?)').bind(c.id, code, user.id, label),
    ]);
    return c.amount_cents as number;
  });
}

/**
 * Takes the price from the wallet, then runs the statements that deliver the item.
 * If delivering fails, the money goes back.
 */
async function payFromWallet(env: Env, user: User, priceCents: number, kind: string, label: string, deliver: D1PreparedStatement[]) {
  if (priceCents > 0) {
    const r = await env.DB.prepare('UPDATE users SET wallet_cents = wallet_cents - ? WHERE id = ? AND wallet_cents >= ?')
      .bind(priceCents, user.id, priceCents).run();
    if (!r.meta.changes) {
      const have = await walletBalance(env, user.id);
      throw new HttpError(402, `Solde insuffisant : il faut ${mad(priceCents)}, tu as ${mad(have)}. Recharge ton portefeuille avec un code.`);
    }
  }
  try {
    await env.DB.batch([
      ...deliver,
      ...(priceCents > 0 ? [env.DB.prepare('INSERT INTO wallet_tx (user_id, amount_cents, kind, label) VALUES (?, ?, ?, ?)').bind(user.id, -priceCents, kind, label)] : []),
    ]);
  } catch (e) {
    if (priceCents > 0) await env.DB.prepare('UPDATE users SET wallet_cents = wallet_cents + ? WHERE id = ?').bind(priceCents, user.id).run();
    throw e;
  }
}

async function sendMail(env: Env, to: string, subject: string, text: string) {
  if (!env.RESEND_API_KEY) {
    console.log(`[mail disabled] to=${to} subject=${subject}\n${text}`);
    return false;
  }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM || 'Gru Launcher <onboarding@resend.dev>', to, subject, text }),
  });
  if (!r.ok) console.log('resend error', r.status, await r.text());
  return r.ok;
}

// ---------- routes ----------
type Handler = (req: Request, env: Env, params: Record<string, string>, url: URL) => Promise<Response>;
const routes: { method: string; pattern: RegExp; keys: string[]; handler: Handler }[] = [];
function route(method: string, path: string, handler: Handler) {
  const keys: string[] = [];
  const pattern = new RegExp(
    '^' + path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$',
  );
  routes.push({ method, pattern, keys, handler });
}

route('GET', '/api/health', async () => json({ ok: true, name: 'gru-launcher-api' }));

// --- auth
route('POST', '/api/auth/check-email', async (req, env) => {
  await limited(env, [[`check:${clientIp(req)}`, 30, 15]], async () => {}, true);
  const { email } = await body<{ email: string }>(req);
  const e = normEmail(email);
  const u = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(e).first();
  return json({ email: e, exists: !!u });
});

route('POST', '/api/auth/register', async (req, env) => limited(env, [[`register:${clientIp(req)}`, 5, 60]], async () => {
  const b = await body<{ email: string; password: string; display_name?: string }>(req);
  const email = normEmail(b.email);
  const password = checkPassword(b.password);
  const name = String(b.display_name || email.split('@')[0]).trim().slice(0, 32) || 'Joueur';
  const exists = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (exists) throw new HttpError(409, 'Un compte existe déjà avec cette adresse');
  const { hash, salt } = await hashPassword(password);
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>();
  const isAdmin = count?.n === 0 ? 1 : 0; // the very first account becomes admin
  const res = await env.DB.prepare(
    'INSERT INTO users (email, display_name, password_hash, password_salt, is_admin) VALUES (?, ?, ?, ?, ?)',
  ).bind(email, name, hash, salt, isAdmin).run();
  const userId = Number(res.meta.last_row_id);
  const token = await createSession(env, userId);
  return json({ token, user: { id: userId, email, display_name: name, is_admin: !!isAdmin } }, 201);
}, true));

route('POST', '/api/auth/login', async (req, env) => {
  const b = await body<{ email: string; password: string }>(req);
  const email = normEmail(b.email);
  return limited(env, [[`login:${email}`, 5, 15], [`login-ip:${clientIp(req)}`, 20, 15]], async () => {
  const row = await env.DB.prepare(
    'SELECT id, email, display_name, is_admin, password_hash, password_salt FROM users WHERE email = ?',
  ).bind(email).first<any>();
  const password = String(b.password ?? '');
  if (!row) {
    await hashPassword(password); // keep timing similar
    throw new HttpError(401, 'E-mail ou mot de passe incorrect');
  }
  const { hash } = await hashPassword(password, row.password_salt);
  if (!timingSafeEqual(hash, row.password_hash)) throw new HttpError(401, 'E-mail ou mot de passe incorrect');
  const token = await createSession(env, row.id);
  await env.DB.prepare(`DELETE FROM sessions WHERE expires_at < datetime('now')`).run();
  await env.DB.prepare('DELETE FROM rate_limits WHERE key = ?').bind(`login:${email}`).run();
  return json({ token, user: { id: row.id, email: row.email, display_name: row.display_name, is_admin: !!row.is_admin } });
  });
});

route('POST', '/api/auth/logout', async (req, env) => {
  const t = bearer(req);
  if (t) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(t)).run();
  return json({ ok: true });
});

route('POST', '/api/auth/forgot', async (req, env) => {
  const { email } = await body<{ email: string }>(req);
  const e = normEmail(email);
  await limited(env, [[`forgot:${e}`, 3, 60], [`forgot-ip:${clientIp(req)}`, 10, 60]], async () => {}, true);
  const u = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(e).first<{ id: number }>();
  let mailed = false;
  if (u) {
    const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
    await env.DB.prepare('DELETE FROM password_resets WHERE user_id = ?').bind(u.id).run();
    await env.DB.prepare(
      `INSERT INTO password_resets (code_hash, user_id, expires_at) VALUES (?, ?, datetime('now', '+30 minutes'))`,
    ).bind(await sha256(`${u.id}:${code}`), u.id).run();
    mailed = await sendMail(env, e, 'Gru Launcher — code de réinitialisation',
      `Ton code de réinitialisation est : ${code}\nIl expire dans 30 minutes.`);
  }
  // Same answer whether or not the account exists.
  return json({ ok: true, email_enabled: !!env.RESEND_API_KEY || mailed });
});

route('POST', '/api/auth/reset', async (req, env) => {
  const b = await body<{ email: string; code: string; password: string }>(req);
  const e = normEmail(b.email);
  return limited(env, [[`reset:${e}`, 5, 15]], async () => {
  const password = checkPassword(b.password);
  const u = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(e).first<{ id: number }>();
  if (!u) throw new HttpError(400, 'Code invalide ou expiré');
  const codeHash = await sha256(`${u.id}:${String(b.code ?? '').trim()}`);
  const r = await env.DB.prepare(
    `SELECT code_hash FROM password_resets WHERE code_hash = ? AND user_id = ? AND used = 0 AND expires_at > datetime('now')`,
  ).bind(codeHash, u.id).first();
  if (!r) throw new HttpError(400, 'Code invalide ou expiré');
  const { hash, salt } = await hashPassword(password);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?').bind(hash, salt, u.id),
    env.DB.prepare('UPDATE password_resets SET used = 1 WHERE code_hash = ?').bind(codeHash),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id),
  ]);
  const token = await createSession(env, u.id);
  return json({ ok: true, token });
  });
});

// --- user
route('GET', '/api/me', async (req, env) => {
  const u = await requireUser(req, env);
  const sub = await activeSubscription(env, u.id);
  const claims = sub?.plan === 'essentiel' ? (await claimedIds(env, u.id)).size : 0;
  const wallet = (await walletBalance(env, u.id)) / 100;
  return json({
    user: { ...u, is_admin: !!u.is_admin, ...cosmetics(u, sub?.plan), wallet_mad: wallet },
    subscription: sub ? { ...sub, cancelled: !!sub.cancelled, claims, claim_limit: sub.plan === 'essentiel' ? ESSENTIEL_CLAIMS : null } : null,
  });
});

route('GET', '/api/wallet', async (req, env) => {
  const u = await requireUser(req, env);
  const { results } = await env.DB.prepare(
    'SELECT amount_cents, kind, label, created_at FROM wallet_tx WHERE user_id = ? ORDER BY id DESC LIMIT 100',
  ).bind(u.id).all<any>();
  return json({
    balance_mad: (await walletBalance(env, u.id)) / 100,
    transactions: results.map((t) => ({ amount_mad: t.amount_cents / 100, kind: t.kind, label: t.label, created_at: t.created_at })),
  });
});

route('POST', '/api/wallet/redeem', async (req, env) => {
  const u = await requireUser(req, env);
  const b = await body<{ code?: string }>(req);
  const added = await redeemCode(env, u, b.code);
  return json({ ok: true, added_mad: added / 100, balance_mad: (await walletBalance(env, u.id)) / 100 });
});

route('PUT', '/api/me', async (req, env) => {
  const u = await requireUser(req, env);
  const b = await body<{ display_name?: string; current_password?: string; new_password?: string; avatar?: string; banner?: string }>(req);
  if (b.avatar !== undefined || b.banner !== undefined) {
    const plan = (await activeSubscription(env, u.id))?.plan;
    for (const [k, list] of [['avatar', AVATARS], ['banner', BANNERS]] as const) {
      const v = (b as any)[k];
      if (v === undefined) continue;
      if (v === '') { await env.DB.prepare(`UPDATE users SET ${k} = '' WHERE id = ?`).bind(u.id).run(); continue; }
      const item = (list as readonly { id: string; diamant?: boolean }[]).find((x) => x.id === v);
      if (!item) throw new HttpError(400, 'Élément de profil inconnu');
      if (item.diamant && plan !== 'diamant') throw new HttpError(403, 'Réservé aux membres Diamant');
      await env.DB.prepare(`UPDATE users SET ${k} = ? WHERE id = ?`).bind(v, u.id).run();
    }
  }
  if (b.display_name !== undefined) {
    const n = String(b.display_name).trim().slice(0, 32);
    if (!n) throw new HttpError(400, 'Nom invalide');
    await env.DB.prepare('UPDATE users SET display_name = ? WHERE id = ?').bind(n, u.id).run();
  }
  if (b.new_password) {
    const row = await env.DB.prepare('SELECT password_hash, password_salt FROM users WHERE id = ?').bind(u.id).first<any>();
    const { hash } = await hashPassword(String(b.current_password ?? ''), row.password_salt);
    if (!timingSafeEqual(hash, row.password_hash)) throw new HttpError(401, 'Mot de passe actuel incorrect');
    const np = await hashPassword(checkPassword(b.new_password));
    await env.DB.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?').bind(np.hash, np.salt, u.id).run();
  }
  return json({ ok: true });
});

route('GET', '/api/profile/cosmetics', async () => json({ avatars: AVATARS, banners: BANNERS }));

// --- game link: the launcher asks for a token when it starts a game, and passes it to the game
// (environment variables GRU_API_URL, GRU_GAME_TOKEN, GRU_GAME_SLUG). The game reads the player's
// perks with GET /api/game/me. The token works for nothing else and expires after 24 hours.
route('POST', '/api/games/:slug/session', async (req, env, p) => {
  const u = await requireUser(req, env);
  const g = await env.DB.prepare('SELECT id FROM games WHERE slug = ?').bind(p.slug).first<{ id: number }>();
  if (!g) throw new HttpError(404, 'Jeu introuvable');
  const token = randomHex(32);
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM game_sessions WHERE expires_at < datetime('now') OR (user_id = ? AND game_id = ?)`).bind(u.id, g.id),
    env.DB.prepare(`INSERT INTO game_sessions (token_hash, user_id, game_id, expires_at) VALUES (?, ?, ?, datetime('now', '+24 hours'))`)
      .bind(await sha256(token), u.id, g.id),
  ]);
  return json({ token, expires_in: 86400 });
});

route('GET', '/api/game/me', async (req, env) => {
  const t = bearer(req);
  const s = t ? await env.DB.prepare(
    `SELECT gs.user_id, gs.game_id, u.display_name, u.avatar, u.banner, g.slug, g.title, g.diamond_only
       FROM game_sessions gs JOIN users u ON u.id = gs.user_id JOIN games g ON g.id = gs.game_id
      WHERE gs.token_hash = ? AND gs.expires_at > datetime('now')`,
  ).bind(await sha256(t)).first<any>() : null;
  if (!s) throw new HttpError(401, 'Jeton de jeu invalide ou expiré');
  const sub = await activeSubscription(env, s.user_id);
  const bought = !!(await env.DB.prepare('SELECT 1 FROM purchases WHERE user_id = ? AND game_id = ?').bind(s.user_id, s.game_id).first());
  const claimed = (await claimedIds(env, s.user_id)).has(s.game_id);
  const gifts = await giftsFor(env, s.user_id, s.game_id);
  const perks = perksFor(sub?.plan);
  for (const g of gifts) perks[g] = true; // given by an admin, whatever the plan
  return json({
    player: { id: s.user_id, name: s.display_name, ...cosmetics(s, sub?.plan) },
    game: { slug: s.slug, title: s.title },
    owns_game: bought || planCovers(sub?.plan, s, claimed),
    plan: sub?.plan ?? null,
    plan_expires_at: sub?.expires_at ?? null,
    perks,
    gifts,
  });
});

// --- catalogue
route('GET', '/api/games', async (req, env, _p, url) => {
  const q = (url.searchParams.get('q') || '').trim();
  const genre = (url.searchParams.get('genre') || '').trim();
  const sort = url.searchParams.get('sort') || 'default';
  let sql = 'SELECT * FROM games WHERE published = 1';
  const args: unknown[] = [];
  if (q) { sql += ' AND (title LIKE ? OR description LIKE ? OR genres LIKE ?)'; args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (genre) { sql += ' AND genres LIKE ?'; args.push(`%${genre}%`); }
  sql += {
    price_asc: ' ORDER BY price_mad ASC, title',
    price_desc: ' ORDER BY price_mad DESC, title',
    title: ' ORDER BY title COLLATE NOCASE',
    newest: ' ORDER BY release_date DESC, id DESC',
  }[sort] || ' ORDER BY sort_order, id';
  const { results } = await env.DB.prepare(sql).bind(...args).all();
  const user = await getUser(req, env);
  let owned = new Set<number>();
  let wish = new Set<number>();
  let claimed = new Set<number>();
  if (user) {
    owned = new Set((await env.DB.prepare('SELECT game_id FROM purchases WHERE user_id = ?').bind(user.id).all<{ game_id: number }>()).results.map((r) => r.game_id));
    wish = new Set((await env.DB.prepare('SELECT game_id FROM wishlist WHERE user_id = ?').bind(user.id).all<{ game_id: number }>()).results.map((r) => r.game_id));
    claimed = await claimedIds(env, user.id);
  }
  return json({ games: results.map((g: any) => ({ ...gamePublic(g, url.origin), owned: owned.has(g.id), wishlisted: wish.has(g.id), claimed: claimed.has(g.id) })) });
});

route('GET', '/api/games/:slug', async (req, env, p, url) => {
  const g = await env.DB.prepare('SELECT * FROM games WHERE slug = ? AND published = 1').bind(p.slug).first<any>();
  if (!g) throw new HttpError(404, 'Jeu introuvable');
  const user = await getUser(req, env);
  let owned = false, wishlisted = false, claimed = false, gifts: string[] = [];
  if (user) {
    gifts = await giftsFor(env, user.id, g.id);
    owned = !!(await env.DB.prepare('SELECT 1 FROM purchases WHERE user_id = ? AND game_id = ?').bind(user.id, g.id).first());
    wishlisted = !!(await env.DB.prepare('SELECT 1 FROM wishlist WHERE user_id = ? AND game_id = ?').bind(user.id, g.id).first());
    claimed = (await claimedIds(env, user.id)).has(g.id);
  }
  return json({ game: { ...gamePublic(g, url.origin), owned, wishlisted, claimed, gifts } });
});

route('GET', '/api/news', async (req, env, _p, url) => {
  // "Offres membres" (members_only) are shown to subscribers and admins only.
  const u = await getUser(req, env);
  const member = !!u && (!!u.is_admin || !!(await activeSubscription(env, u.id)));
  const { results } = await env.DB.prepare(
    `SELECT n.*, g.slug AS game_slug, g.title AS game_title FROM news n LEFT JOIN games g ON g.id = n.game_id
      WHERE n.members_only = 0 OR ?1 ORDER BY n.published_at DESC, n.id DESC LIMIT 50`,
  ).bind(member ? 1 : 0).all<any>();
  return json({ news: results.map((n) => ({ ...n, members_only: !!n.members_only, image_url: absolutize(n.image_url, url.origin) })) });
});

// --- purchases & library
route('POST', '/api/games/:slug/purchase', async (req, env, p) => {
  const u = await requireUser(req, env);
  const g = await env.DB.prepare('SELECT * FROM games WHERE slug = ? AND published = 1').bind(p.slug).first<any>();
  if (!g) throw new HttpError(404, 'Jeu introuvable');
  const already = await env.DB.prepare('SELECT 1 FROM purchases WHERE user_id = ? AND game_id = ?').bind(u.id, g.id).first();
  if (already) throw new HttpError(409, 'Tu possèdes déjà ce jeu');
  if (g.diamond_only) throw new HttpError(403, 'Ce jeu est réservé aux membres Diamant');
  // Paid from the wallet. A code sent along (older launchers do) tops the wallet up first.
  const b = await body<{ code?: string }>(req).catch(() => ({} as { code?: string }));
  if (normCode(b.code)) await redeemCode(env, u, b.code);
  const price = cents(g.price_mad);
  await payFromWallet(env, u, price, 'game', g.title, [
    env.DB.prepare('INSERT INTO purchases (user_id, game_id, price_mad, payment_ref) VALUES (?, ?, ?, ?)').bind(u.id, g.id, g.price_mad, price > 0 ? 'wallet' : 'free'),
    env.DB.prepare('DELETE FROM wishlist WHERE user_id = ? AND game_id = ?').bind(u.id, g.id),
  ]);
  return json({ ok: true, balance_mad: (await walletBalance(env, u.id)) / 100 }, 201);
});

route('GET', '/api/library', async (req, env, _p, url) => {
  const u = await requireUser(req, env);
  const sub = await activeSubscription(env, u.id);
  let results: any[];
  if (sub) {
    // source = 'purchase', or the plan id when the game comes from the subscription
    const claimed = await claimedIds(env, u.id);
    results = (await env.DB.prepare(
      `SELECT g.*, p.created_at AS acquired_at, CASE WHEN p.id IS NULL THEN NULL ELSE 'purchase' END AS source
         FROM games g LEFT JOIN purchases p ON p.game_id = g.id AND p.user_id = ?1
        WHERE g.published = 1 OR p.id IS NOT NULL ORDER BY g.sort_order, g.id`,
    ).bind(u.id).all<any>()).results
      .filter((g) => g.source === 'purchase' || (g.published && planCovers(sub.plan, g, claimed.has(g.id))))
      .map((g) => ({ ...g, source: g.source || sub.plan }));
  } else {
    results = (await env.DB.prepare(
      `SELECT g.*, p.created_at AS acquired_at, 'purchase' AS source
         FROM purchases p JOIN games g ON g.id = p.game_id WHERE p.user_id = ?1 ORDER BY p.created_at DESC`,
    ).bind(u.id).all<any>()).results;
  }
  return json({
    games: results.map((g) => ({ ...gamePublic(g, url.origin), owned: true, acquired_at: g.acquired_at, source: g.source })),
  });
});

route('GET', '/api/wishlist', async (req, env, _p, url) => {
  const u = await requireUser(req, env);
  const { results } = await env.DB.prepare(
    'SELECT g.* FROM wishlist w JOIN games g ON g.id = w.game_id WHERE w.user_id = ? ORDER BY w.created_at DESC',
  ).bind(u.id).all<any>();
  return json({ games: results.map((g) => ({ ...gamePublic(g, url.origin), wishlisted: true })) });
});

route('POST', '/api/games/:slug/wishlist', async (req, env, p) => {
  const u = await requireUser(req, env);
  const g = await env.DB.prepare('SELECT id FROM games WHERE slug = ?').bind(p.slug).first<{ id: number }>();
  if (!g) throw new HttpError(404, 'Jeu introuvable');
  const has = await env.DB.prepare('SELECT 1 FROM wishlist WHERE user_id = ? AND game_id = ?').bind(u.id, g.id).first();
  if (has) await env.DB.prepare('DELETE FROM wishlist WHERE user_id = ? AND game_id = ?').bind(u.id, g.id).run();
  else await env.DB.prepare('INSERT INTO wishlist (user_id, game_id) VALUES (?, ?)').bind(u.id, g.id).run();
  return json({ wishlisted: !has });
});

route('GET', '/api/games/:slug/download', async (req, env, p, url) => {
  const u = await requireUser(req, env);
  const g = await env.DB.prepare('SELECT * FROM games WHERE slug = ?').bind(p.slug).first<any>();
  if (!g) throw new HttpError(404, 'Jeu introuvable');
  const owned = await env.DB.prepare('SELECT 1 FROM purchases WHERE user_id = ? AND game_id = ?').bind(u.id, g.id).first();
  const sub = owned ? null : await activeSubscription(env, u.id);
  const claimed = !!sub && (await claimedIds(env, u.id)).has(g.id);
  if (!owned && !planCovers(sub?.plan, g, claimed)) {
    throw new HttpError(403, sub ? `Ce jeu n'est pas inclus dans ton abonnement ${isPlan(sub.plan) ? PLAN_NAME[sub.plan] : sub.plan}` : 'Tu ne possèdes pas ce jeu');
  }
  if (!g.download_url) throw new HttpError(404, "Aucune version téléchargeable n'est encore disponible pour ce jeu");
  return json({ url: absolutize(g.download_url, url.origin), version: g.version, size: g.download_size, exe_path: g.exe_path, kind: g.install_kind || 'auto' });
});

// --- subscription
route('GET', '/api/subscription/plans', async (_req, _env, _p, url) => json({ plans: plans(url.origin) }));

// Older launchers only know Diamant, billed monthly.
route('GET', '/api/subscription/plan', async (_req, _env, _p, url) => {
  const d = plans(url.origin)[0];
  return json({
    plan: 'diamant', name: d.name, price_mad: PLAN_PRICES.diamant[1], period_days: 30, image_url: d.image_url,
    perks: d.features.map((f) => ({ icon: 'star', title: f.label, text: '' })),
  });
});

route('POST', '/api/subscription/subscribe', async (req, env) => {
  const u = await requireUser(req, env);
  // Older launchers send no body: they mean Diamant, 1 month.
  const b = await body<{ plan?: string; months?: number; code?: string }>(req).catch(() => ({} as { plan?: string; months?: number; code?: string }));
  const plan = b.plan ?? 'diamant';
  const months = b.months ?? 1;
  if (!isPlan(plan)) throw new HttpError(400, 'Abonnement inconnu');
  if (!isMonths(months)) throw new HttpError(400, 'Durée invalide (1, 3 ou 12 mois)');
  const name = `Abonnement ${PLAN_NAME[plan]}`;
  const cur = await activeSubscription(env, u.id);
  if (cur && cur.plan === plan && !cur.cancelled) throw new HttpError(409, `Tu as déjà l'${name}`);
  const price = PLAN_PRICES[plan][months];
  if (normCode(b.code)) await redeemCode(env, u, b.code);
  // Same plan (re-activating a cancelled one): extend from the current end date.
  // Different plan: the new plan replaces the current one right away.
  const from = cur && cur.plan === plan ? cur.expires_at : null;
  const stmts: D1PreparedStatement[] = [];
  if (cur && cur.plan !== plan) {
    stmts.push(env.DB.prepare(
      `UPDATE subscriptions SET cancelled = 1, expires_at = datetime('now') WHERE user_id = ? AND expires_at > datetime('now')`,
    ).bind(u.id));
  }
  stmts.push(env.DB.prepare(
    `INSERT INTO subscriptions (user_id, plan, period_months, price_mad, payment_ref, expires_at)
     VALUES (?, ?, ?, ?, ?, datetime(COALESCE(?, 'now'), ?))`,
  ).bind(u.id, plan, months, price, 'wallet', from, `+${months} months`));
  await payFromWallet(env, u, cents(price), 'subscription', `${name} (${months} mois)`, stmts);
  return json({ ok: true, subscription: await activeSubscription(env, u.id), balance_mad: (await walletBalance(env, u.id)) / 100 }, 201);
});

// Essentiel: pick up to ESSENTIEL_CLAIMS games to play for free while subscribed.
route('POST', '/api/games/:slug/claim', async (req, env, p) => {
  const u = await requireUser(req, env);
  const sub = await activeSubscription(env, u.id);
  if (sub?.plan !== 'essentiel') throw new HttpError(403, "Réservé aux membres Essentiel");
  const g = await env.DB.prepare('SELECT * FROM games WHERE slug = ? AND published = 1').bind(p.slug).first<any>();
  if (!g) throw new HttpError(404, 'Jeu introuvable');
  if (g.diamond_only) throw new HttpError(403, 'Ce jeu est réservé aux membres Diamant');
  const claimed = await claimedIds(env, u.id);
  if (claimed.has(g.id)) throw new HttpError(409, 'Tu as déjà choisi ce jeu');
  if (claimed.size >= ESSENTIEL_CLAIMS) {
    throw new HttpError(409, `Tu as déjà choisi ${ESSENTIEL_CLAIMS} jeux gratuits. Retire-en un pour en choisir un autre.`);
  }
  await env.DB.prepare('INSERT INTO subscription_claims (user_id, game_id) VALUES (?, ?)').bind(u.id, g.id).run();
  return json({ ok: true, claimed: claimed.size + 1, limit: ESSENTIEL_CLAIMS }, 201);
});

route('DELETE', '/api/games/:slug/claim', async (req, env, p) => {
  const u = await requireUser(req, env);
  const g = await env.DB.prepare('SELECT id FROM games WHERE slug = ?').bind(p.slug).first<{ id: number }>();
  if (!g) throw new HttpError(404, 'Jeu introuvable');
  await env.DB.prepare('DELETE FROM subscription_claims WHERE user_id = ? AND game_id = ?').bind(u.id, g.id).run();
  return json({ ok: true });
});

route('POST', '/api/subscription/cancel', async (req, env) => {
  const u = await requireUser(req, env);
  const cur = await activeSubscription(env, u.id);
  if (!cur) throw new HttpError(404, "Aucun abonnement actif");
  await env.DB.prepare('UPDATE subscriptions SET cancelled = 1 WHERE user_id = ? AND expires_at > datetime(\'now\')').bind(u.id).run();
  return json({ ok: true, expires_at: cur.expires_at });
});

// --- admin
const GAME_FIELDS = ['slug', 'title', 'tagline', 'description', 'long_description', 'price_mad', 'cover_url', 'hero_url',
  'logo_url', 'accent_color', 'genres', 'developer', 'version', 'download_url', 'download_size', 'exe_path', 'featured',
  'diamond_only', 'sort_order', 'published', 'release_date', 'install_kind'];

function pickGame(b: Record<string, any>) {
  const out: Record<string, any> = {};
  for (const k of GAME_FIELDS) if (b[k] !== undefined) {
    let v = b[k];
    if (typeof v === 'boolean') v = v ? 1 : 0;
    if (k === 'genres' && Array.isArray(v)) v = v.join(',');
    out[k] = v;
  }
  return out;
}

async function checkSlugFree(env: Env, slug: string, exceptId = 0) {
  const taken = await env.DB.prepare('SELECT 1 FROM games WHERE slug = ? AND id != ?').bind(slug, exceptId).first();
  if (taken) throw new HttpError(409, 'Ce slug est déjà utilisé par un autre jeu');
}

route('GET', '/api/admin/games', async (req, env) => {
  await requireAdmin(req, env);
  const { results } = await env.DB.prepare('SELECT * FROM games ORDER BY sort_order, id').all();
  return json({ games: results });
});

route('POST', '/api/admin/games', async (req, env) => {
  await requireAdmin(req, env);
  const f = pickGame(await body(req));
  if (!f.slug || !f.title) throw new HttpError(400, 'slug et title sont requis');
  await checkSlugFree(env, f.slug);
  const keys = Object.keys(f);
  const r = await env.DB.prepare(`INSERT INTO games (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`)
    .bind(...keys.map((k) => f[k])).run();
  return json({ id: r.meta.last_row_id }, 201);
});

route('PUT', '/api/admin/games/:id', async (req, env, p) => {
  await requireAdmin(req, env);
  const f = pickGame(await body(req));
  const keys = Object.keys(f);
  if (!keys.length) throw new HttpError(400, 'Aucun champ à modifier');
  if (f.slug !== undefined) await checkSlugFree(env, f.slug, Number(p.id));
  await env.DB.prepare(`UPDATE games SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
    .bind(...keys.map((k) => f[k]), Number(p.id)).run();
  return json({ ok: true });
});

route('DELETE', '/api/admin/games/:id', async (req, env, p) => {
  await requireAdmin(req, env);
  await env.DB.prepare('DELETE FROM games WHERE id = ?').bind(Number(p.id)).run();
  return json({ ok: true });
});

route('POST', '/api/admin/news', async (req, env) => {
  await requireAdmin(req, env);
  const b = await body<any>(req);
  if (!b.title) throw new HttpError(400, 'title requis');
  const r = await env.DB.prepare('INSERT INTO news (title, summary, body, image_url, game_id, members_only) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(b.title, b.summary || '', b.body || '', b.image_url || '', b.game_id ?? null, b.members_only ? 1 : 0).run();
  return json({ id: r.meta.last_row_id }, 201);
});

route('PUT', '/api/admin/news/:id', async (req, env, p) => {
  await requireAdmin(req, env);
  const b = await body<any>(req);
  if (!b.title) throw new HttpError(400, 'title requis');
  await env.DB.prepare('UPDATE news SET title = ?, summary = ?, body = ?, image_url = ?, game_id = ?, members_only = ? WHERE id = ?')
    .bind(b.title, b.summary || '', b.body || '', b.image_url || '', b.game_id || null, b.members_only ? 1 : 0, Number(p.id)).run();
  return json({ ok: true });
});

route('GET', '/api/admin/users', async (req, env) => {
  await requireAdmin(req, env);
  const { results } = await env.DB.prepare(
    `SELECT u.id, u.email, u.display_name, u.is_admin, u.created_at, u.wallet_cents / 100.0 AS wallet_mad,
            (SELECT COUNT(*) FROM purchases p WHERE p.user_id = u.id) AS purchases,
            (SELECT s.plan FROM subscriptions s WHERE s.user_id = u.id AND s.expires_at > datetime('now')
              ORDER BY s.expires_at DESC LIMIT 1) AS plan
       FROM users u ORDER BY u.id`,
  ).all<any>();
  return json({ users: results.map((u) => ({ ...u, is_admin: !!u.is_admin })) });
});

// Players of one game, with what they own and the items given to them.
route('GET', '/api/admin/games/:slug/players', async (req, env, p) => {
  await requireAdmin(req, env);
  const g = await env.DB.prepare('SELECT id, slug, title, diamond_only FROM games WHERE slug = ?').bind(p.slug).first<any>();
  if (!g) throw new HttpError(404, 'Jeu introuvable');
  const { results } = await env.DB.prepare(
    `SELECT u.id, u.email, u.display_name, u.avatar, u.created_at,
            (SELECT s.plan FROM subscriptions s WHERE s.user_id = u.id AND s.expires_at > datetime('now')
              ORDER BY s.expires_at DESC LIMIT 1) AS plan,
            EXISTS(SELECT 1 FROM purchases pu WHERE pu.user_id = u.id AND pu.game_id = ?1) AS bought,
            EXISTS(SELECT 1 FROM subscription_claims c WHERE c.user_id = u.id AND c.game_id = ?1) AS claimed,
            (SELECT group_concat(perk) FROM game_grants gg WHERE gg.user_id = u.id AND gg.game_id = ?1) AS gifts,
            (SELECT MAX(created_at) FROM game_grants gg WHERE gg.user_id = u.id AND gg.game_id = ?1) AS gifted_at
       FROM users u ORDER BY u.id`,
  ).bind(g.id).all<any>();
  const players = results.map((u) => {
    const gifts = u.gifts ? String(u.gifts).split(',') : [];
    const owns = !!u.bought || planCovers(u.plan, g, !!u.claimed);
    return {
      id: u.id, email: u.email, display_name: u.display_name, created_at: u.created_at, plan: u.plan,
      owns, owned_by: u.bought ? 'achat' : owns ? 'abonnement' : null,
      battle_pass_plan: perksFor(u.plan).battle_pass,
      gifts, gifted_at: u.gifted_at,
    };
  });
  // Players who have the game first, then everyone else.
  players.sort((a, b) => Number(b.owns) - Number(a.owns) || a.id - b.id);
  return json({ game: { slug: g.slug, title: g.title }, players });
});

route('PUT', '/api/admin/games/:slug/players/:id', async (req, env, p) => {
  await requireAdmin(req, env);
  const b = await body<{ perk?: string; given?: boolean }>(req);
  const perk = b.perk ?? 'battle_pass';
  if (!(GIFT_PERKS as readonly string[]).includes(perk)) throw new HttpError(400, 'Objet inconnu');
  if (typeof b.given !== 'boolean') throw new HttpError(400, 'given requis');
  const g = await env.DB.prepare('SELECT id FROM games WHERE slug = ?').bind(p.slug).first<{ id: number }>();
  if (!g) throw new HttpError(404, 'Jeu introuvable');
  const uid = Number(p.id);
  if (!(await env.DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(uid).first())) throw new HttpError(404, 'Joueur introuvable');
  await env.DB.prepare(b.given
    ? 'INSERT OR IGNORE INTO game_grants (user_id, game_id, perk) VALUES (?, ?, ?)'
    : 'DELETE FROM game_grants WHERE user_id = ? AND game_id = ? AND perk = ?').bind(uid, g.id, perk).run();
  return json({ ok: true });
});

route('PUT', '/api/admin/users/:id', async (req, env, p) => {
  await requireAdmin(req, env);
  const b = await body<{ is_admin?: boolean }>(req);
  if (typeof b.is_admin !== 'boolean') throw new HttpError(400, 'is_admin requis');
  if (!b.is_admin) {
    const me = await getUser(req, env);
    if (me && me.id === Number(p.id)) throw new HttpError(400, 'Tu ne peux pas retirer tes propres droits admin');
  }
  await env.DB.prepare('UPDATE users SET is_admin = ? WHERE id = ?').bind(b.is_admin ? 1 : 0, Number(p.id)).run();
  return json({ ok: true });
});

// A player's wallet, seen and changed by an admin. Every change is written in the player's history.
route('GET', '/api/admin/users/:id/wallet', async (req, env, p) => {
  await requireAdmin(req, env);
  const u = await env.DB.prepare('SELECT id, email, display_name, wallet_cents FROM users WHERE id = ?').bind(Number(p.id)).first<any>();
  if (!u) throw new HttpError(404, 'Joueur introuvable');
  const { results } = await env.DB.prepare(
    'SELECT amount_cents, kind, label, created_at FROM wallet_tx WHERE user_id = ? ORDER BY id DESC LIMIT 100',
  ).bind(u.id).all<any>();
  return json({
    user: { id: u.id, email: u.email, display_name: u.display_name },
    balance_mad: u.wallet_cents / 100,
    transactions: results.map(({ amount_cents, ...t }) => ({ ...t, amount_mad: amount_cents / 100 })),
  });
});

const WALLET_LABEL: Record<string, string> = { add: "Crédit de l'équipe Gru", remove: "Retrait par l'équipe Gru", set: "Solde ajusté par l'équipe Gru" };
const MAX_WALLET_CENTS = 10_000_00;

route('POST', '/api/admin/users/:id/wallet', async (req, env, p) => {
  await requireAdmin(req, env);
  const b = await body<{ action?: string; amount_mad?: unknown; note?: unknown }>(req);
  const action = String(b.action || '');
  if (!Object.hasOwn(WALLET_LABEL, action)) throw new HttpError(400, 'Action invalide (add, remove ou set)');
  const amount = typeof b.amount_mad === 'number' ? cents(b.amount_mad) : NaN;
  if (!Number.isFinite(amount) || amount < (action === 'set' ? 0 : 1) || amount > MAX_WALLET_CENTS) {
    throw new HttpError(400, `Montant invalide : entre ${action === 'set' ? '0' : '0,01'} et 10000 MAD`);
  }
  const label = String(b.note ?? '').trim().slice(0, 120) || WALLET_LABEL[action];
  const id = Number(p.id);
  // Both statements only apply if the balance is still the one just read, so a purchase made at the same moment is never lost.
  for (let i = 0; i < 4; i++) {
    const u = await env.DB.prepare('SELECT wallet_cents FROM users WHERE id = ?').bind(id).first<{ wallet_cents: number }>();
    if (!u) throw new HttpError(404, 'Joueur introuvable');
    const have = u.wallet_cents;
    const next = action === 'add' ? have + amount : action === 'remove' ? have - amount : amount;
    if (next < 0) throw new HttpError(400, `Ce joueur n'a que ${mad(have)}`);
    if (next > MAX_WALLET_CENTS) throw new HttpError(400, 'Le solde ne peut pas dépasser 10000 MAD');
    if (next === have) return json({ ok: true, changed_mad: 0, balance_mad: have / 100 });
    const [, upd] = await env.DB.batch([
      env.DB.prepare("INSERT INTO wallet_tx (user_id, amount_cents, kind, label) SELECT id, ?, 'admin', ? FROM users WHERE id = ? AND wallet_cents = ?")
        .bind(next - have, label, id, have),
      env.DB.prepare('UPDATE users SET wallet_cents = ? WHERE id = ? AND wallet_cents = ?').bind(next, id, have),
    ]);
    if (upd.meta.changes) return json({ ok: true, changed_mad: (next - have) / 100, balance_mad: next / 100 });
  }
  throw new HttpError(409, 'Le solde vient de changer, réessaie');
});

route('DELETE', '/api/admin/news/:id', async (req, env, p) => {
  await requireAdmin(req, env);
  await env.DB.prepare('DELETE FROM news WHERE id = ?').bind(Number(p.id)).run();
  return json({ ok: true });
});

route('GET', '/api/admin/codes', async (req, env) => {
  await requireAdmin(req, env);
  const { results } = await env.DB.prepare(
    `SELECT c.*, (c.expires_at IS NOT NULL AND c.expires_at <= datetime('now')) AS expired,
            (SELECT group_concat(u.email || ' — ' || r.item, char(10)) FROM promo_redemptions r
               LEFT JOIN users u ON u.id = r.user_id WHERE r.code_id = c.id) AS used_by
       FROM promo_codes c ORDER BY c.id DESC`,
  ).all<any>();
  return json({ codes: results.map((c) => ({ ...c, amount_mad: c.amount_cents / 100, disabled: !!c.disabled, expired: !!c.expired, used_by: c.used_by ? String(c.used_by).split('\n') : [] })) });
});

route('POST', '/api/admin/codes', async (req, env) => {
  await requireAdmin(req, env);
  const b = await body<{ count?: number; code?: string; amount_mad?: number; max_uses?: number; expires_on?: string; note?: string }>(req);
  const count = Math.floor(Number(b.count ?? 1));
  if (!(count >= 1 && count <= 100)) throw new HttpError(400, 'Nombre de codes : entre 1 et 100');
  const amount = cents(Number(b.amount_mad));
  if (!(amount >= 1 && amount <= 1_000_000)) throw new HttpError(400, 'Montant : entre 0,01 et 10 000 MAD');
  const maxUses = Math.floor(Number(b.max_uses ?? 1));
  if (!(maxUses >= 0)) throw new HttpError(400, "Nombre d'utilisations invalide");
  let expires: string | null = null;
  if (b.expires_on) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.expires_on)) throw new HttpError(400, "Date d'expiration invalide");
    expires = `${b.expires_on} 23:59:59`;
  }
  let codes: string[];
  if (b.code && normCode(b.code)) {
    if (count !== 1) throw new HttpError(400, 'Un code personnalisé ne peut être créé qu’une fois');
    const c = normCode(b.code);
    if (!/^[A-Z0-9-]{3,32}$/.test(c)) throw new HttpError(400, 'Code : 3 à 32 lettres, chiffres ou tirets');
    if (await env.DB.prepare('SELECT 1 FROM promo_codes WHERE code = ?').bind(c).first()) throw new HttpError(409, 'Ce code existe déjà');
    codes = [c];
  } else {
    codes = Array.from({ length: count }, () => randomCode(amount));
  }
  await env.DB.batch(codes.map((c) => env.DB.prepare(
    'INSERT INTO promo_codes (code, amount_cents, max_uses, expires_at, note) VALUES (?, ?, ?, ?, ?)',
  ).bind(c, amount, maxUses, expires, String(b.note ?? '').slice(0, 200))));
  return json({ codes }, 201);
});

route('PUT', '/api/admin/codes/:id', async (req, env, p) => {
  await requireAdmin(req, env);
  const b = await body<{ disabled?: boolean }>(req);
  if (typeof b.disabled !== 'boolean') throw new HttpError(400, 'disabled requis');
  await env.DB.prepare('UPDATE promo_codes SET disabled = ? WHERE id = ?').bind(b.disabled ? 1 : 0, Number(p.id)).run();
  return json({ ok: true });
});

route('DELETE', '/api/admin/codes/:id', async (req, env, p) => {
  await requireAdmin(req, env);
  await env.DB.prepare('DELETE FROM promo_codes WHERE id = ?').bind(Number(p.id)).run();
  return json({ ok: true });
});

// --- images (uploaded from the admin page, stored in D1)
const IMAGE_TYPES = ['image/webp', 'image/png', 'image/jpeg', 'image/gif'];
const IMAGE_MAX = 1_900_000; // D1 keeps a value up to ~2 MB

route('POST', '/api/admin/images', async (req, env, _p, url) => {
  await requireAdmin(req, env);
  const mime = (req.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  if (!IMAGE_TYPES.includes(mime)) throw new HttpError(415, 'Format accepté : WebP, PNG, JPEG ou GIF');
  const data = await req.arrayBuffer();
  if (!data.byteLength) throw new HttpError(400, 'Image vide');
  if (data.byteLength > IMAGE_MAX) throw new HttpError(413, 'Image trop lourde (1,9 Mo maximum)');
  const r = await env.DB.prepare('INSERT INTO images (mime, data, size) VALUES (?, ?, ?)').bind(mime, data, data.byteLength).run();
  const id = Number(r.meta.last_row_id);
  return json({ id, url: `/api/images/${id}`, full_url: `${url.origin}/api/images/${id}` }, 201);
});

route('GET', '/api/images/:id', async (_req, env, p) => {
  const img = await env.DB.prepare('SELECT mime, data FROM images WHERE id = ?').bind(Number(p.id)).first<{ mime: string; data: ArrayBuffer | number[] }>();
  if (!img) throw new HttpError(404, 'Image introuvable');
  const bytes = img.data instanceof ArrayBuffer ? img.data : new Uint8Array(img.data);
  return new Response(bytes, {
    headers: { 'Content-Type': img.mime, 'Cache-Control': 'public, max-age=31536000, immutable', ...CORS },
  });
});

// ---------- entry ----------
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = url.pathname.match(r.pattern);
      if (!m) continue;
      const params: Record<string, string> = {};
      r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
      try {
        return await r.handler(req, env, params, url);
      } catch (e) {
        if (e instanceof HttpError) return err(e.message, e.status);
        console.error(e);
        return err('Erreur interne du serveur', 500);
      }
    }
    return err('Route introuvable', 404);
  },
} satisfies ExportedHandler<Env>;

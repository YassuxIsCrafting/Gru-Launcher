/**
 * Gru Launcher API — Cloudflare Worker + D1.
 *
 * Public:   GET  /api/health, /api/games, /api/games/:slug, /api/news, /api/subscription/plan
 * Auth:     POST /api/auth/check-email, /api/auth/register, /api/auth/login, /api/auth/logout,
 *                /api/auth/forgot, /api/auth/reset
 * User:     GET  /api/me, /api/library, /api/wishlist
 *           POST /api/games/:slug/purchase, /api/games/:slug/wishlist (toggle)
 *           GET  /api/games/:slug/download
 *           POST /api/subscription/subscribe, /api/subscription/cancel
 * Admin:    (Authorization: Bearer <ADMIN_TOKEN> or an admin user session)
 *           GET/POST /api/admin/games, PUT/DELETE /api/admin/games/:id
 *           POST /api/admin/news, DELETE /api/admin/news/:id
 */

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ADMIN_TOKEN?: string;
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
  PAYMENT_MODE?: string; // "demo" = purchases are granted instantly
  DIAMANT_PRICE_MAD?: string;
}

type User = { id: number; email: string; display_name: string; is_admin: number; created_at: string };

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
    `SELECT u.id, u.email, u.display_name, u.is_admin, u.created_at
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

async function activeSubscription(env: Env, userId: number) {
  return env.DB.prepare(
    `SELECT id, plan, price_mad, started_at, expires_at, cancelled FROM subscriptions
      WHERE user_id = ? AND expires_at > datetime('now') ORDER BY expires_at DESC LIMIT 1`,
  ).bind(userId).first<{ id: number; plan: string; price_mad: number; started_at: string; expires_at: string; cancelled: number }>();
}

/**
 * Payment hook. With PAYMENT_MODE="demo" every payment succeeds instantly.
 * Plug a real provider (Stripe, CMI, PayPal...) here: create a checkout, then grant
 * ownership from the provider's webhook instead of synchronously.
 */
async function processPayment(env: Env, _user: User, amountMad: number, _label: string) {
  if (amountMad <= 0) return { ok: true, ref: 'free' };
  if ((env.PAYMENT_MODE || 'demo') === 'demo') return { ok: true, ref: 'demo_' + randomHex(8) };
  throw new HttpError(501, 'Aucun moyen de paiement configuré sur le serveur');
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
  const { email } = await body<{ email: string }>(req);
  const e = normEmail(email);
  const u = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(e).first();
  return json({ email: e, exists: !!u });
});

route('POST', '/api/auth/register', async (req, env) => {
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
});

route('POST', '/api/auth/login', async (req, env) => {
  const b = await body<{ email: string; password: string }>(req);
  const email = normEmail(b.email);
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
  return json({ token, user: { id: row.id, email: row.email, display_name: row.display_name, is_admin: !!row.is_admin } });
});

route('POST', '/api/auth/logout', async (req, env) => {
  const t = bearer(req);
  if (t) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(t)).run();
  return json({ ok: true });
});

route('POST', '/api/auth/forgot', async (req, env) => {
  const { email } = await body<{ email: string }>(req);
  const e = normEmail(email);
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

// --- user
route('GET', '/api/me', async (req, env) => {
  const u = await requireUser(req, env);
  const sub = await activeSubscription(env, u.id);
  return json({ user: { ...u, is_admin: !!u.is_admin }, subscription: sub ? { ...sub, cancelled: !!sub.cancelled } : null });
});

route('PUT', '/api/me', async (req, env) => {
  const u = await requireUser(req, env);
  const b = await body<{ display_name?: string; current_password?: string; new_password?: string }>(req);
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
  if (user) {
    owned = new Set((await env.DB.prepare('SELECT game_id FROM purchases WHERE user_id = ?').bind(user.id).all<{ game_id: number }>()).results.map((r) => r.game_id));
    wish = new Set((await env.DB.prepare('SELECT game_id FROM wishlist WHERE user_id = ?').bind(user.id).all<{ game_id: number }>()).results.map((r) => r.game_id));
  }
  return json({ games: results.map((g: any) => ({ ...gamePublic(g, url.origin), owned: owned.has(g.id), wishlisted: wish.has(g.id) })) });
});

route('GET', '/api/games/:slug', async (req, env, p, url) => {
  const g = await env.DB.prepare('SELECT * FROM games WHERE slug = ? AND published = 1').bind(p.slug).first<any>();
  if (!g) throw new HttpError(404, 'Jeu introuvable');
  const user = await getUser(req, env);
  let owned = false, wishlisted = false;
  if (user) {
    owned = !!(await env.DB.prepare('SELECT 1 FROM purchases WHERE user_id = ? AND game_id = ?').bind(user.id, g.id).first());
    wishlisted = !!(await env.DB.prepare('SELECT 1 FROM wishlist WHERE user_id = ? AND game_id = ?').bind(user.id, g.id).first());
  }
  return json({ game: { ...gamePublic(g, url.origin), owned, wishlisted } });
});

route('GET', '/api/news', async (_req, env, _p, url) => {
  const { results } = await env.DB.prepare(
    `SELECT n.*, g.slug AS game_slug, g.title AS game_title FROM news n LEFT JOIN games g ON g.id = n.game_id
      ORDER BY n.published_at DESC, n.id DESC LIMIT 50`,
  ).all<any>();
  return json({ news: results.map((n) => ({ ...n, image_url: absolutize(n.image_url, url.origin) })) });
});

// --- purchases & library
route('POST', '/api/games/:slug/purchase', async (req, env, p) => {
  const u = await requireUser(req, env);
  const g = await env.DB.prepare('SELECT * FROM games WHERE slug = ? AND published = 1').bind(p.slug).first<any>();
  if (!g) throw new HttpError(404, 'Jeu introuvable');
  const already = await env.DB.prepare('SELECT 1 FROM purchases WHERE user_id = ? AND game_id = ?').bind(u.id, g.id).first();
  if (already) throw new HttpError(409, 'Tu possèdes déjà ce jeu');
  if (g.diamond_only) throw new HttpError(403, 'Ce jeu est réservé aux membres Diamant');
  const pay = await processPayment(env, u, g.price_mad, `Achat ${g.title}`);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO purchases (user_id, game_id, price_mad, payment_ref) VALUES (?, ?, ?, ?)').bind(u.id, g.id, g.price_mad, pay.ref),
    env.DB.prepare('DELETE FROM wishlist WHERE user_id = ? AND game_id = ?').bind(u.id, g.id),
  ]);
  return json({ ok: true, payment_ref: pay.ref }, 201);
});

route('GET', '/api/library', async (req, env, _p, url) => {
  const u = await requireUser(req, env);
  const sub = await activeSubscription(env, u.id);
  const sql = sub
    ? `SELECT g.*, p.created_at AS acquired_at, CASE WHEN p.id IS NULL THEN 'diamant' ELSE 'purchase' END AS source
         FROM games g LEFT JOIN purchases p ON p.game_id = g.id AND p.user_id = ?1
        WHERE g.published = 1 OR p.id IS NOT NULL ORDER BY g.sort_order, g.id`
    : `SELECT g.*, p.created_at AS acquired_at, 'purchase' AS source
         FROM purchases p JOIN games g ON g.id = p.game_id WHERE p.user_id = ?1 ORDER BY p.created_at DESC`;
  const { results } = await env.DB.prepare(sql).bind(u.id).all<any>();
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
  if (!owned && !sub) throw new HttpError(403, 'Tu ne possèdes pas ce jeu');
  if (!g.download_url) throw new HttpError(404, "Aucune version téléchargeable n'est encore disponible pour ce jeu");
  return json({ url: absolutize(g.download_url, url.origin), version: g.version, size: g.download_size, exe_path: g.exe_path, kind: g.install_kind || 'auto' });
});

// --- subscription
const diamantPrice = (env: Env) => Number(env.DIAMANT_PRICE_MAD || '20');

route('GET', '/api/subscription/plan', async (_req, env, _p, url) =>
  json({
    plan: 'diamant',
    name: 'Abonnement Diamant',
    price_mad: diamantPrice(env),
    period_days: 30,
    image_url: url.origin + '/images/diamant.webp',
    perks: [
      { icon: 'bolt', title: 'Accès Premium', text: 'à toutes les fonctionnalités' },
      { icon: 'pad', title: 'Passe de combat intégré', text: 'avec skins' },
      { icon: 'star', title: 'Contenus Inédits', text: 'réservés aux membres Diamant' },
      { icon: 'lib', title: 'Tous les jeux', text: 'du catalogue inclus tant que tu es abonné' },
    ],
  }));

route('POST', '/api/subscription/subscribe', async (req, env) => {
  const u = await requireUser(req, env);
  const cur = await activeSubscription(env, u.id);
  if (cur && !cur.cancelled) throw new HttpError(409, 'Tu es déjà membre Diamant');
  const price = diamantPrice(env);
  const pay = await processPayment(env, u, price, 'Abonnement Diamant');
  await env.DB.prepare(
    `INSERT INTO subscriptions (user_id, plan, price_mad, payment_ref, expires_at)
     VALUES (?, 'diamant', ?, ?, datetime(COALESCE(?, 'now'), '+30 days'))`,
  ).bind(u.id, price, pay.ref, cur?.expires_at ?? null).run();
  return json({ ok: true, subscription: await activeSubscription(env, u.id) }, 201);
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

route('GET', '/api/admin/games', async (req, env) => {
  await requireAdmin(req, env);
  const { results } = await env.DB.prepare('SELECT * FROM games ORDER BY sort_order, id').all();
  return json({ games: results });
});

route('POST', '/api/admin/games', async (req, env) => {
  await requireAdmin(req, env);
  const f = pickGame(await body(req));
  if (!f.slug || !f.title) throw new HttpError(400, 'slug et title sont requis');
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
  const r = await env.DB.prepare('INSERT INTO news (title, summary, body, image_url, game_id) VALUES (?, ?, ?, ?, ?)')
    .bind(b.title, b.summary || '', b.body || '', b.image_url || '', b.game_id ?? null).run();
  return json({ id: r.meta.last_row_id }, 201);
});

route('DELETE', '/api/admin/news/:id', async (req, env, p) => {
  await requireAdmin(req, env);
  await env.DB.prepare('DELETE FROM news WHERE id = ?').bind(Number(p.id)).run();
  return json({ ok: true });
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

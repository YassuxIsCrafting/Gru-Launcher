# Gru Launcher

A desktop game launcher (Windows) with a store, a library, downloads and the **Diamant** subscription.

```
launcher/   Electron app (French UI): login, store, library, downloads, settings
server/     Cloudflare Worker + D1 database: accounts, catalogue, purchases, subscription, news
```

Live API: `https://gru-launcher-api.yasser-mobiarchitects.workers.dev`

## Features

- **Accounts**: e-mail sign-in in two steps, account creation, password reset by 6-digit code, session kept on the PC (encrypted with Windows DPAPI).
- **Store**: *Découvrir* (hero carousel, Diamant offer, game list), *Parcourir* (search, genres, sorting), *Actus* (news), a page for each game, and a wishlist.
- **Purchases** in MAD, plus the **Abonnement Diamant** (30 days, gives access to the whole catalogue; games marked `diamond_only` are only available with it).
- **Library**: download with progress and cancel, automatic unzip, *Jouer*, playtime, updates when the version changes, uninstall, "Localiser" a game that is already installed.
- Frameless window, single instance.

## Run the launcher

```powershell
cd launcher
npm install
npm start
```

Build the Windows installer with `npm run dist` (output in `launcher/dist/`). The GitHub Action `.github/workflows/release.yml` builds it on every `v*` tag and attaches it to the release.

The API URL is set in `launcher/src/config.json`. You can also change it in the app under *Paramètres → Serveur*.

## Server (Cloudflare)

```powershell
cd server
npm install
npm run db:migrate:local   # local database
npm run dev                # http://localhost:8787
npm run db:migrate:remote  # production database
npm run deploy             # deploy the Worker
```

- Game images live in `server/public/images/` and are served at `/images/...`.
- **The first account created becomes admin.**
- Optional secrets (`npx wrangler secret put NAME`):
  - `ADMIN_TOKEN`: token for the admin API.
  - `RESEND_API_KEY` (+ the `MAIL_FROM` variable): sends the password-reset e-mails through [Resend](https://resend.com). Without it, the code only appears in the Worker logs (`npx wrangler tail`).

### Publishing a game

1. Host the build at a public URL, for example as a GitHub Release asset. Three formats work: a **.zip** archive, a **portable .exe**, or a **setup .exe** (NSIS installer, installed silently into the game folder). Set `install_kind` to `zip`, `exe` or `installer`, or leave it on `auto` to detect from the file name.
2. Fill in `download_url`, `download_size` (bytes), `exe_path` (the game exe once installed), `install_kind` and `version` for that game:

```powershell
$h = @{ Authorization = "Bearer <ADMIN_TOKEN>" }
$body = @{ download_url = "https://.../SkyForge.zip"; download_size = 123456789; exe_path = "SkyForge.exe"; version = "1.0.1" } | ConvertTo-Json
Invoke-RestMethod -Method Put -Uri "https://gru-launcher-api.yasser-mobiarchitects.workers.dev/api/admin/games/2" -Headers $h -Body $body -ContentType "application/json"
```

Raising `version` makes the launcher offer *Mettre à jour* to players who already installed the game. Other admin routes: `POST /api/admin/games`, `DELETE /api/admin/games/:id`, `POST /api/admin/news`, `DELETE /api/admin/news/:id`.

### Payments

`PAYMENT_MODE = "demo"` (in `wrangler.jsonc`) grants purchases and subscriptions instantly, with no real payment. To take real payments, plug a provider (Stripe, CMI, PayPal…) into `processPayment()` in `server/src/index.ts`, ideally granting the purchase from the provider's webhook.

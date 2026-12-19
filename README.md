# Gru Launcher

A desktop game launcher (Windows) with a store, a library, downloads and three subscriptions: **Essentiel**, **Gold** and **Diamant**.

```
launcher/   Electron app (French UI): login, store, library, downloads, settings
server/     Cloudflare Worker + D1 database: accounts, catalogue, purchases, subscription, news
```

Live API: `https://gru-launcher-api.yasser-mobiarchitects.workers.dev`

## Features

- **Accounts**: e-mail sign-in in two steps, account creation, password reset by 6-digit code, session kept on the PC (encrypted with Windows DPAPI).
- **Store**: *Découvrir* (hero carousel, Diamant offer, game list), *Parcourir* (search, genres, sorting), *Actus* (news), a page for each game, and a wishlist.
- **Purchases** in MAD, plus three subscriptions, each billed every 1, 3 or 12 months:

  | | Diamant | Gold | Essentiel |
  |---|---|---|---|
  | 1 / 3 / 12 months | 6 / 18 / 50 MAD | 3 / 6 / 25 MAD | 1 / 3 / 8 MAD |
  | Games included | All, including early access (`diamond_only`) | All except early access | Up to 3 games the member picks |
  | Battle Pass, exclusive skins | ✓ | ✓ | |
  | Member badge, member offers, online multiplayer | ✓ | ✓ | ✓ |
  | Exclusive profile avatars and backgrounds, browser play | ✓ | | |

  Prices and the feature table live in `PLAN_PRICES` and `PLAN_FEATURES` in `server/src/index.ts`. Picking another plan replaces the current one right away. Essentiel members pick their games from each game's page, and can remove one to pick another.
- **Administration** (admin accounts only, in the sidebar): create, edit and delete games and news, and give or remove admin rights.
- **Library**: download with progress and cancel, automatic unzip, *Jouer*, playtime, updates when the version changes, uninstall, "Localiser" a game that is already installed.
- Frameless window, single instance.

## Run the launcher

```powershell
cd launcher
npm install
npm start
```

Build the Windows installer with `npm run dist` (output in `launcher/dist/`). The GitHub Action `.github/workflows/release.yml` builds it on every `v*` tag and attaches it to the release.

**Auto-update**: installed launchers check the GitHub releases at start-up and every 4 hours, download a newer version in the background, and install it when the player clicks *Redémarrer* or closes the launcher. To ship an update:

1. Raise `version` in `launcher/package.json` (for example `1.1.1`) and commit.
2. Push a matching tag: `git tag v1.1.1` then `git push origin v1.1.1`. The Action checks that the tag matches the version, builds, and publishes the release with `latest.yml`, which is what the launchers read.

Launchers older than 1.1.0 have no auto-update: those players must install 1.1.0 by hand once.

The API URL is set in `launcher/src/config.json`. You can also change it in the app under *Paramètres → Serveur*.

## Linking a game to subscriptions (Battle Pass, skins…)

When the launcher starts a game, it passes three environment variables to it:

| Variable | Value |
| --- | --- |
| `GRU_API_URL` | the API address |
| `GRU_GAME_TOKEN` | a token for this player and this game, valid 24 hours, that can do nothing else |
| `GRU_GAME_SLUG` | the game's slug |

The game calls `GET <GRU_API_URL>/api/game/me` with the header `Authorization: Bearer <GRU_GAME_TOKEN>`. The answer looks like this:

```json
{ "player": { "id": 14, "name": "Yasser", "avatar": "crown", "banner": "aurora" },
  "owns_game": true, "plan": "diamant", "plan_expires_at": "2027-01-18 08:01:16",
  "perks": { "battle_pass": true, "exclusive_skins": true, "online_multiplayer": true, "...": true } }
```

**Giving the exclusive Battle Pass**: in *Administration → Joueurs Ile Éclair*, click *Offrir le passe* next to a player. The game then gets `perks.battle_pass: true` and `gifts: ["battle_pass"]` for that player, whatever their subscription. Routes: `GET /api/admin/games/:slug/players`, `PUT /api/admin/games/:slug/players/:id {perk: "battle_pass", given}`.

In Unity, read the token with `System.Environment.GetEnvironmentVariable("GRU_GAME_TOKEN")`, then send the request with `UnityWebRequest`. With no token (the game was started outside the launcher), treat the player as a free player.

Other member perks live in the launcher:

- Avatars and profile backgrounds, some reserved for Diamant (*Personnaliser mon profil*).
- Members-only offers: a news item ticked "Offre membres" in the admin page is shown only to subscribers.

## Limits

- 5 wrong passwords per account per 15 minutes (20 per IP address).
- 5 wrong reset codes per 15 minutes, and 3 reset e-mails per hour.
- 5 account sign-ups per IP address per hour.
- 5 wrong top-up codes per account per 15 minutes.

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

### Payments: wallet and top-up codes

There is no card payment. Each player has a **wallet** in MAD (*Portefeuille* in the launcher). They top it up with codes, then pay for games and subscriptions from it. Free games cost nothing.

Admins create top-up codes in the launcher under *Administration → Codes de recharge*. A code:

- holds a fixed amount, written in the code itself (`GRU-20MAD-XXXX-XXXX` adds 20 MAD; `5V50` means 5,50 MAD), added to the wallet of the player who enters it;
- can be used once, a set number of times, or without limit, but only once per player;
- can have an expiry date and a note (who it was for);
- can be disabled or deleted at any time. The list shows who used each code.

When the balance is too low at checkout, the launcher asks for a code right in the payment window. The admin *Utilisateurs* tab shows each player's balance. Its *Gérer* button adds money, removes some, or sets the balance directly (0 to 10000 MAD), with an optional note. Each change appears in the player's history.

Routes: `GET /api/wallet` (balance and history), `POST /api/wallet/redeem {code}`, `GET/POST /api/admin/codes {amount_mad, count, max_uses, expires_on, code, note}`, `PUT/DELETE /api/admin/codes/:id`, `GET/POST /api/admin/users/:id/wallet {action: add|remove|set, amount_mad, note}`. The checks live in `redeemCode()` and `payFromWallet()` in `server/src/index.ts`.

<div align="center">

<img src="public/icon.svg" width="72" alt="NestFund" />

# NestFund

**Your personal finances in one place — budget, spending, goals and investing.**

[![Build](https://github.com/mwmiao/NestFund/actions/workflows/docker-publish.yml/badge.svg)](https://github.com/mwmiao/NestFund/actions/workflows/docker-publish.yml)
[![Docker](https://img.shields.io/docker/v/eazyeight/nestfund?label=docker&sort=semver)](https://hub.docker.com/r/eazyeight/nestfund)

[🇵🇹 Português](README.md) · 🇺🇸 English

<img src="docs/screenshots/dashboard.png" alt="NestFund dashboard" width="900" />

</div>

NestFund is a self-hosted personal finance dashboard. Plan your salary, log every purchase in seconds and track your savings, house down payment and ETF investing — without opening your banking apps. Your data stays on your own server.

## Features

- **Clear dashboard** — total net worth, what you can still spend this month, and quick actions.
- **Purpose-driven accounts** — Banco CTT, Revolut, Trading 212, Trade Republic and a meal card, each with its own balance and activity.
- **Fast logging** — purchase, expense, income or transfer in a few taps, with attachments and recurring entries.
- **Monthly budget** — fixed costs, leisure, ETF and savings, planned vs. actual.
- **Personal budget** — under **Personalize** on the dashboard, set a monthly amount for everyday spending, or hide it.
- **Savings at any bank** — change the bank name and interest rate under Portfolio; a new rate counts from the date you choose, and booked interest is never recalculated.
- **Goals** — emergency fund, house down payment and financial independence, with automatic progress.
- **Automatic Trading 212** — value, invested capital and positions synced every 6 hours (read-only).
- **Simulators** — house down payment with tiered interest, net of Portuguese tax; ETF projection.
- **Reports, history and CSV** — month or year summary, evolution over time, export and import.
- **Portuguese / English**, dark mode, built for mobile.

<div align="center">
  <img src="docs/screenshots/mobile.png" alt="Dashboard on mobile" width="270" />
  &nbsp;
  <img src="docs/screenshots/quick-add.png" alt="Logging a purchase" width="270" />
</div>

<p align="center"><img src="docs/screenshots/portfolio.png" alt="Portfolio with Trading 212" width="900" /></p>

> NestFund shows simulations and records — it is not financial advice.

## Install with Docker Compose

```yaml
services:
  nestfund:
    image: eazyeight/nestfund:latest
    container_name: nestfund
    restart: unless-stopped
    ports:
      - "7777:7777"
    environment:
      TZ: Europe/Lisbon
    volumes:
      - nestfund-data:/data
    labels:
      - com.centurylinklabs.watchtower.enable=true

volumes:
  nestfund-data:
```

```bash
docker compose up -d
```

Open `http://<server-ip>:7777` and follow **Setup** to enter your balances, salary, fixed costs and goals. You can skip it and come back later.

Data (SQLite and attachments) lives in the `/data` volume. See [Backup and restore](#backup-and-restore).

## Security

A summary of the protections, limitations and how to expose the app safely is in [SECURITY.md](SECURITY.md) (Portuguese). If the app is reachable from the Internet, turn on `BASIC_AUTH_USER`/`BASIC_AUTH_PASSWORD` or use Cloudflare Access.

## Backup and restore

Everything is in **Settings › Backup and data**.

| You want to… | Do this |
|---|---|
| A copy right now | **Create backup now**. Saves a full copy (`nestfund-backup-….db`) and a portable file (`nestfund-backup-….json`) in `/data/backups/`, plus the receipts in `nestfund-backup-…-uploads/` (hard links, almost no extra space). Nothing is changed. |
| Automatic backups | **Settings › Backup and data › Automatic backups** make the same copy for you daily or weekly (weekly by default), named `nestfund-auto-….db/.json`; the newest 10 are always kept and nothing under 30 days is deleted. They live on the same volume as the database, so also copy `/data/backups/` elsewhere. |
| Export your data | **Export JSON** (complete backup, or just a period) or **Export CSV** (transactions, accounts, balance check-ins, categories, budgets, goals, Trading 212 history). |
| Import | Upload a backup `.json` or a transactions `.csv`. You get a **preview** of what will be created, updated and ignored, and only then confirm. |
| Import your bank's statement | **Import a bank statement** (on Transactions or here): pick the account, upload the bank's CSV, check which columns are date, description and amount, and review every row. Possible duplicates start unticked; only the ticked rows are created, after saving a database copy. Categories come from your rules (history and known names only if you ask). |

The JSON file holds your records (including monthly income and booked interest) and your preferences (interest and savings bank, personal budget, hidden accounts, notifications, automatic backups, initial setup). It does **not** hold receipts or the Trading 212 key: the key is **never** included in exports, so after reconnecting, paste it again in Settings.

### Restore a JSON backup (any installation)

1. Install/open NestFund (it can be empty or already hold data).
2. **Settings › Backup and data › Import** and choose the `.json` file.
3. Review the preview: **Create** (records that do not exist yet), **Update** (categories, goals, budget lines, month budgets, monthly income, profile and settings that differ; the fields are listed) and **Ignore** (already there).
4. **Confirm import.** Before writing anything, the app saves a full copy to `/data/backups/nestfund-before-import-….db`.

Safety rules: nothing is deleted; existing transactions, balance check-ins, rules, interest credits and Trading 212 days are never overwritten; importing the same file twice creates no duplicates. Genuine repeated lines (two identical coffees on the same day) are kept, but only as many as are missing.

### Restore a full database copy (`.db`)

Use this to bring back **everything** exactly as it was (including the Trading 212 connection and settings). It replaces the current data.

1. In **Settings › Backup and data**, choose **Restore…** next to a `.db` file (the list shows the most recent files).
2. Compare what the copy holds with what you have now, tick the box and confirm. Everything entered after the copy is replaced.
3. The current state is saved first as `/data/backups/nestfund-before-restore-….db` (with the receipts), and the **Undo** link takes you back to it. The same link appears right after "Delete all data" and after an import.

Receipts saved next to the copy (in a `…-uploads/` folder) come back with it; no current receipt is deleted. Copies made before an import, a rule or an update have no such folder. For a copy from another installation, the Trading 212 key can only be read with the same `secret.key` / `NESTFUND_SECRET`; otherwise paste it again.

#### If the app does not start

```bash
docker compose stop nestfund

# 1. keep the current database, just in case
docker run --rm --volumes-from nestfund alpine cp /data/nestfund.db /data/nestfund.db.before-restore

# 2. put the copy back (adjust the file name in /data/backups/)
docker run --rm --volumes-from nestfund alpine sh -c \
  'cp /data/backups/nestfund-backup-YYYY-MM-DDTHH-MM-SS-000Z.db /data/nestfund.db && chown 1000:1000 /data/nestfund.db && rm -f /data/nestfund.db-wal /data/nestfund.db-shm'

docker compose start nestfund
```

Attachments live in `/data/uploads` and are not part of the `.db`. **Create backup now** also keeps a receipts folder (`nestfund-backup-…-uploads/`) next to the `.db`; to restore everything, put the `.db` back and copy that folder's files into `/data/uploads`. After "Delete all data", the receipts are in `/data/backups/nestfund-before-reset-…-uploads/`; to undo a reset, restore the matching `.db` and move that folder back to `/data/uploads`. To keep backups off the server, copy `/data/backups/` elsewhere (for example `docker cp nestfund:/data/backups ./backups`). Older safety copies in `/data/backups/` (and their receipts folders) are pruned automatically: the newest 10 of each kind are always kept, and nothing newer than 30 days is deleted.

> Anyone who can reach the app's address can download exports. If you expose it to the Internet, protect it (for example with Cloudflare Access).

## Install as an app (PWA)

NestFund can be added to your home screen and opens full screen, like an app. **It needs HTTPS**: your Cloudflare Tunnel domain (for example `https://nestfund.your-domain.com`) is fine. With `http://<ip>:7777` the iPhone only makes a shortcut, without offline use.

### iPhone / iPad (iOS 16.4 or newer)

1. Open the NestFund address in **Safari**.
2. Tap the **Share** button (the square with an arrow pointing up).
3. Scroll and tap **Add to Home Screen**.
4. Confirm the name (**NestFund**) and tap **Add**.
5. Open NestFund from the new icon. It should open without Safari's toolbar.

> If **Add to Home Screen** is not listed, tap **More** (⋯) in the share sheet. If you use another browser on iPhone, open the address in Safari. Push notifications are not supported; notices appear inside the app (bell icon).

### Android and desktop

- **Android (Chrome):** menu ⋮ › **Install app**, or the **Install NestFund** button in *Settings*.
- **Desktop (Chrome/Edge):** the install icon in the address bar.

### Offline use

After you have opened the overview pages (dashboard, transactions, budget, goals, reports, history, simulators), a copy stays on the device and opens even without a network or with the server switched off, with a notice that it is a saved copy. Changes cannot be saved offline.

For safety the following are **never** stored: settings, backups and imports, notifications, the portfolio and Trading 212 data, attachments, `/api/*` responses and any request that changes data. Saved copies expire after 7 days and at most 24 are kept. Delete them in *Settings › App and offline use › Delete offline data*. Anyone with your unlocked phone can see the saved pages, just as they could see the rest of the app.

### Updates (Watchtower)

When Watchtower updates the container, every release ships a new `sw.js`. The installed app notices it when opened (and hourly while open) and shows **“A new version of NestFund is ready” › Update**; nothing reloads unless you ask, so you never lose what you were typing. On iPhone, if the notice does not appear, close the app completely (swipe it away in the app switcher) and open it again. As a last resort use *Delete offline data* and reopen, or remove the icon and add it again.

The domain and port 7777 do not change. To regenerate the icons after changing the artwork: `npm run icons`.

## Port 7777 and Cloudflare Tunnel

The app listens on port **7777**. To change the host port, edit only the left side: `"8080:7777"`.

> **Upgrading from a version on port 777?** Use `"7777:7777"` and `PORT: 7777` in compose and point the Cloudflare Tunnel at `:7777`. If your compose sets `PORT: 777`, the app keeps using that port until you change it.

To expose it through Cloudflare Tunnel, add a *Public Hostname* (Zero Trust → Networks → Tunnels):

| Field | Value |
|---|---|
| Hostname | `nestfund.your-domain.com` |
| Service | `HTTP` → `<server-ip>:7777` |

The app has no user accounts — protect it with **Cloudflare Access** (a policy that only allows your e-mail). Alternatively, set `BASIC_AUTH_USER` and `BASIC_AUTH_PASSWORD`.

## Connect Trading 212

1. In the Trading 212 app: **Settings › API (Beta)** › generate a key with read-only permissions (*Account data* and *Portfolio*).
2. In NestFund: **Settings › Connections** › paste the API key and secret.

NestFund only reads the account summary and positions — it never places orders. The key is stored encrypted (AES-256-GCM); set `NESTFUND_SECRET` to use your own encryption key. If the connection fails, the app keeps the last values.

## Automatic updates with Watchtower

The `com.centurylinklabs.watchtower.enable=true` label lets Watchtower update the container whenever a new `latest` image is published. Your data is kept and the database is migrated automatically on startup.

## Development

```bash
npm install
npm run dev     # http://localhost:7777
npm test
```

Every push to `main` publishes `eazyeight/nestfund:latest` (amd64 + arm64). A `v1.2.0` tag also publishes `1.2.0`.

## License

Personal project by [@mwmiao](https://github.com/mwmiao). Built with Next.js, Tailwind CSS and SQLite.

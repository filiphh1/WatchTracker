# Installing WatchTracker

Three ways to run it:

* **A. Raspberry Pi with Home Assistant OS** — runs next to Home Assistant on the Pi you already have.
* **B. Any machine with Docker** — Linux server, NAS, mini-PC, VPS.
* **C. Development** on your own computer (Node.js + Mailpit).

A and B use the ready-made image **`ghcr.io/filiphh1/watchtracker`** (for x86-64 and ARM64/Raspberry Pi), so nothing
has to be built. Whatever you choose, you need:

* a **TMDB API key** — free at <https://www.themoviedb.org/settings/api>; either the 32-character "API Key" or the long
  "API Read Access Token" works;
* an **e-mail account for sending** (SMTP), e.g. Gmail with an app password — see [E-mail](#e-mail-smtp).

> **HTTPS matters.** Phones only install the app on the Home Screen and allow push notifications on a secure
> (`https://`) address. At home you have two options:
>
> 1. **Your own certificate** (works offline, on your home network): create it with `scripts/make-certificates.sh`
>    and install its CA once on each device. Guide A does this step by step.
> 2. **A proxy that already has a trusted certificate**, such as Tailscale Serve or Caddy — see B.

---

## A. Raspberry Pi with Home Assistant OS

**In short:** you never download or build the source code. WatchTracker comes as a ready-made Docker *image* (the
app packed together with everything it needs). Docker downloads it from GitHub with one command (A.2) and runs it as a
*container* next to Home Assistant. Your data, settings and certificate live in a folder on the Pi
(`/share/watchtracker`), outside the container, so updating means downloading the new image and starting it again —
nothing is lost.

All commands below are typed into the **web terminal of the SSH add-on** (A.1), one at a time. Replace
`192.168.1.50` with your Pi's address everywhere.

| Step | What you do | Time |
| --- | --- | --- |
| A.1 | Install the SSH add-on, find the Pi's address | 5 min |
| A.2 | Download the app (`docker pull`) | 2–5 min |
| A.3–A.5 | Folders, certificate, settings file | 15 min |
| A.6 | Start the app | 1 min |
| A.7–A.8 | Trust the certificate on your phone, install the app | 5 min per device |

### A.1 Before you start

* Install the **Advanced SSH & Web Terminal** add-on (Settings → Add-ons → Add-on store). In its configuration set a
  username/password or your SSH key, turn **Protection mode off**, start it, and open its web terminal.
* Prefix **every** Docker command with `sudo`.
* **Only `/share` survives** add-on restarts. Everything for WatchTracker lives in `/share/watchtracker`.
* **Two views of the same folder:** inside the add-on it is `/share/...`; for Docker's `-v` options it is the *host* path
  **`/mnt/data/supervisor/share/...`**. You can check it once:
  `sudo docker inspect $(sudo docker ps -qf name=ssh) --format '{{json .Mounts}}'` → the entry with
  `"Destination":"/share"` shows the host path in `"Source"`.
* Paste commands **one at a time** (the web terminal can merge fast pastes).
* Find the Pi's address in Home Assistant under Settings → System → Network (e.g. `192.168.1.50`). Give it a fixed
  address in your router so it never changes.

### A.2 Download the app

```bash
sudo docker pull ghcr.io/filiphh1/watchtracker
```

This downloads the latest WatchTracker image from GitHub's container registry (about 110 MB to download, 320 MB on
disk; Docker picks the Raspberry Pi version automatically). Check that it is there:

```bash
sudo docker images ghcr.io/filiphh1/watchtracker     # one line, tag "latest"
```

The image is only the app: it does nothing until you start it in A.6, and it contains no settings or data.

### A.3 Folders

```bash
sudo mkdir -p /share/watchtracker/data /share/watchtracker/certs
sudo chown -R 1000:1000 /share/watchtracker/data
```

The app runs as the unprivileged user with id **1000** inside the container, so it must own its data folder.

### A.4 Certificate

Download the helper script and create the certificates for the address(es) you will use — the Pi's IP, and its name if
you use one:

```bash
cd /share/watchtracker
curl -fsSLO https://raw.githubusercontent.com/filiphh1/WatchTracker/main/scripts/make-certificates.sh
sudo sh make-certificates.sh /share/watchtracker/certs 192.168.1.50 homeassistant.local
sudo chown -R 1000:1000 /share/watchtracker/certs/app
```

This makes:

| File | What it is |
| --- | --- |
| `certs/app/server-cert.pem`, `server-key.pem` | the app's HTTPS certificate (valid 825 days; run the script again to renew) |
| `certs/ca/ca-cert.pem` | your own certificate authority — **install it on every device** (A.7) |
| `certs/ca/ca-key.pem` | the CA's private key — keep it private; only needed to renew. It is never given to the app |

### A.5 Settings: `/share/watchtracker/.env`

Create it with `sudo nano /share/watchtracker/.env` (one setting per line, **no quotes, no comments after values**):

```ini
NODE_ENV=production
PORT=3444
# The address you open on your phone. Used in e-mail links.
APP_URL=https://192.168.1.50:3444
# Your time zone (list: https://en.wikipedia.org/wiki/List_of_tz_database_time_zones)
TZ=Europe/London
HTTPS=true
# A long random secret. Generate with:  openssl rand -hex 32
SESSION_SECRET=<64 random hex characters>
# Set to false after you and your family have created accounts.
ALLOW_SIGNUP=true
TMDB_API_KEY=<your key or read-access token>
# --- e-mail (see "E-mail (SMTP)" below) ---
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=you@gmail.com
SMTP_PASS=<16-character app password>
MAIL_FROM=WatchTracker <you@gmail.com>
```

**Push notifications** need a key pair (VAPID) for your installation. Generate it with the app's image and add the
three lines to `.env`:

```bash
sudo docker run --rm ghcr.io/filiphh1/watchtracker node -e "console.log(require('web-push').generateVAPIDKeys())"
```

```ini
VAPID_PUBLIC_KEY=<publicKey>
VAPID_PRIVATE_KEY=<privateKey>
VAPID_SUBJECT=mailto:you@gmail.com
```

(New keys later = every device has to enable notifications again.)

Protect the file: `sudo chmod 600 /share/watchtracker/.env`. **Never share it.**

### A.6 Start the app

```bash
sudo docker run -d --name watchtracker --restart unless-stopped \
  -p 3444:3444 \
  --env-file /share/watchtracker/.env \
  -v /mnt/data/supervisor/share/watchtracker/data:/data \
  -v /mnt/data/supervisor/share/watchtracker/certs/app:/certs:ro \
  ghcr.io/filiphh1/watchtracker
```

* `--env-file` is read by the `docker` command inside the add-on, so it uses the `/share/...` path; the `-v` options
  use the host path (A.1).
* `:ro` — the certificate folder is mounted **read-only**.

Check it:

```bash
sudo docker logs -f watchtracker        # expect: "WatchTracker production listening on https://0.0.0.0:3444"
sudo docker inspect watchtracker --format '{{.State.Health.Status}}'   # "healthy" after ~30 s
```

### A.7 Install the CA on your devices (once per device)

Copy `/share/watchtracker/certs/ca/ca-cert.pem` to your computer (e.g. through the Samba share add-on or
`scp`) and send it to your phone (AirDrop, e-mail to yourself, cloud drive).

* **iPhone / iPad:** open the file → Settings shows **Profile Downloaded** → Install. Then **Settings → General →
  About → Certificate Trust Settings** → switch on full trust for "WatchTracker home CA".
* **Android:** Settings → Security → Encryption & credentials → Install a certificate → **CA certificate**.
* **Windows:** double-click → Install Certificate → Local Machine → "Trusted Root Certification Authorities".
* **macOS:** double-click → Keychain Access → open the certificate → Trust → "Always Trust".

### A.8 First use on the phone

1. Open `https://192.168.1.50:3444` (your address) in **Safari** on iPhone or **Chrome** on Android — no warning should
   appear.
2. Create your account, confirm the e-mail, log in.
3. **Share → Add to Home Screen** (Android: menu → Install app).
4. Open the app **from the Home Screen icon** → Profile → Notifications → **Enable notifications on this device** →
   Allow → **Send a test notification**. (iPhone: iOS 16.4 or newer, only in the Home Screen app.)
5. When everyone has an account, set `ALLOW_SIGNUP=false` in `.env` and recreate the container (A.10).

### A.9 Backups

**Automatic:** every night at 03:00 (and shortly after each start, if that day's copy is missing) the app writes a
consistent copy of its database to `data/backups/nightly-YYYY-MM-DD.db` and keeps the last 7.

**Manual**, e.g. before an update (never deleted automatically):

```bash
sudo docker exec watchtracker node server/dist/backup.js
# → /share/watchtracker/data/backups/watchtracker-YYYY-MM-DD-HHMM.db
```

**Off the Pi:** a *full* Home Assistant backup (Settings → System → Backups) includes `/share`, i.e. the database,
the nightly copies, uploaded pictures, `.env` and the certificates. Because it contains secrets, keep backup encryption
on. Without Home Assistant backups, copy `/share/watchtracker` to another machine regularly.

**Restore:** stop the container, replace `data/watchtracker.db` with a backup copy (and delete `watchtracker.db-wal` /
`-shm` next to it), start the container.

### A.10 Updating, rolling back, uninstalling

```bash
sudo docker pull ghcr.io/filiphh1/watchtracker
sudo docker stop watchtracker && sudo docker rm watchtracker
# run the command from A.6 again — data and settings are outside the container, nothing is lost
```

Database upgrades (migrations) run automatically at start-up. **Rollback:** every published image also has a tag named
after its commit (`sha-1a2b3c4`, see the repository's *Packages* page); run A.6 with
`ghcr.io/filiphh1/watchtracker:sha-…` and restore the backup from before the update if the newer version had already
upgraded the database. **Uninstall:** `sudo docker rm -f watchtracker && sudo docker rmi ghcr.io/filiphh1/watchtracker`,
then delete `/share/watchtracker` if you no longer need the data.

### A.11 Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Container restarts, log says `Invalid configuration: …` | a value in `.env` is missing or wrong — the message names it (never the value) |
| `EACCES … server-key.pem` | the key is not readable for uid 1000 → the `chown` in A.4 |
| `SQLITE_CANTOPEN` / `EACCES /data` | data folder not owned by 1000 → A.3 |
| Phone shows a certificate warning | the CA is not installed/trusted on that device (A.7), or you used an address the certificate does not contain → run A.4 again with all addresses and restart the container |
| No e-mail arrives | `sudo docker logs watchtracker \| grep -i mail` — "E-mail could not be sent" means wrong SMTP settings; also check the spam folder |
| Search says "catalogue is not configured" | `TMDB_API_KEY` missing or rejected (the log says which) |
| "Push notifications are not set up on this server" | `VAPID_*` missing in `.env` (A.5) |
| No "Enable notifications" button on iPhone | open the app from the Home Screen icon, not in Safari; iOS ≥ 16.4; the certificate must be trusted |
| `unhealthy` | `sudo docker inspect watchtracker --format '{{json .State.Health}}'` shows the last checks |

---

## B. Any machine with Docker

Same image and settings as A, without the Home Assistant specifics. In a folder of your choice:

```bash
docker pull ghcr.io/filiphh1/watchtracker      # download the app
mkdir -p data && sudo chown 1000:1000 data
curl -fsSLO https://raw.githubusercontent.com/filiphh1/WatchTracker/main/scripts/make-certificates.sh
sh make-certificates.sh certs 192.168.1.50      # your server's address (or skip both lines and use a proxy, below)
sudo chown -R 1000:1000 certs/app
# create .env as in A.5, then:
docker run -d --name watchtracker --restart unless-stopped -p 3444:3444 \
  --env-file .env -v "$PWD/data:/data" -v "$PWD/certs/app:/certs:ro" ghcr.io/filiphh1/watchtracker
```

Or with Docker Compose (`docker compose up -d` next to this `compose.yaml`):

```yaml
services:
  watchtracker:
    image: ghcr.io/filiphh1/watchtracker
    restart: unless-stopped
    ports: ['3444:3444']
    env_file: .env
    volumes:
      - ./data:/data
      - ./certs/app:/certs:ro
```

**Behind a reverse proxy** that already does HTTPS (Caddy, nginx, Tailscale Serve): set `HTTPS=false`, leave out the
`/certs` volume, publish the port only locally (`-p 127.0.0.1:3444:3444`) and set `APP_URL` to the public `https://`
address. With `NODE_ENV=production` and `HTTPS=false` the app trusts one proxy hop for the client address and protocol.
The proxy must pass WebSocket upgrades on `/socket.io` (real-time sync).

**Build the image yourself** instead of pulling it: `git clone https://github.com/filiphh1/WatchTracker.git`,
`cd WatchTracker && docker build -t watchtracker .`, then use `watchtracker` as the image name.

---

## C. Development

Requirements: Node.js 24, Docker (for Mailpit, a mail catcher).

```bash
npm install
cp .env.example .env          # NODE_ENV=development, HTTPS=false, APP_URL=http://localhost:3444, SMTP_HOST=localhost, SMTP_PORT=1025
docker compose up -d          # Mailpit
npm run dev                   # http://localhost:3444  (Vite runs inside Express: one port, hot reload)
```

* Every e-mail the app sends appears in **Mailpit: <http://localhost:8025>** — nothing reaches real inboxes.
* Push notifications in development: generate keys with `npx web-push generate-vapid-keys`, put them in `.env`, and use
  Chrome or Edge on `http://localhost:3444` (browsers treat `localhost` as secure).
* Checks: `npm run lint`, `npm run format:check`, `npm run typecheck`. Production build: `npm run build && npm start`.
* Data goes to `./data` (git-ignored).

---

## E-mail (SMTP)

Sending straight from a home connection ends up in spam, so use a relay:

| Provider | Settings |
| --- | --- |
| **Gmail** | `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER=you@gmail.com`, `SMTP_PASS=` an **App password** (Google account → Security → 2-Step Verification must be on → App passwords), `MAIL_FROM=WatchTracker <you@gmail.com>` (must be your Gmail address). Fine for a family; Google limits the daily volume. |
| **Brevo** (free tier) | `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, user and key from Brevo → SMTP & API, `MAIL_FROM` a sender address verified in Brevo. |
| Port 465 providers | `SMTP_PORT=465`, `SMTP_SECURE=true`. |

The app sends: the confirmation link after registration, password-reset links, a notice to the old address after an
e-mail change, and the optional weekly digest.

## Security checklist

- [ ] `.env`, `certs/` and `data/` are never shared or committed.
- [ ] `SESSION_SECRET` is long and random; `ALLOW_SIGNUP=false` once accounts exist.
- [ ] `certs/ca/ca-key.pem` stays private.
- [ ] No router port-forwarding to the app; for access from outside use a VPN such as Tailscale.
- [ ] Backups of `data/` and `.env` exist on another machine, and a restore has been tried once.

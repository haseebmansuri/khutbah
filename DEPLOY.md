# Put the backend online for free

The web app is already on Vercel (https://khutbah-green.vercel.app). It needs the backend for
accounts, mosque broadcasts, the directory and translation. These steps put it online with free
services. You need about 30 minutes and an email address. No card is needed.

| Part | Default (free) | Alternative |
|---|---|---|
| Server | Railway, Free plan | Render free (`render.yaml`), or any Docker host (`app/server/Dockerfile`) |
| Database | Neon Postgres, Free plan | Supabase free; any Postgres 15+ with pgvector |
| Sign-in emails | Brevo API, 300 emails a day | Gmail SMTP with an app password (not on Railway/Render free: they block SMTP) |

Make two long random strings first, one for `AUTH_SECRET` and one for `ADMIN_TOKEN`. Keep them
in your password manager:

```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## 1. Database: Neon

1. Sign up at neon.tech and create a project. Pick the region **AWS Asia Pacific (Singapore)**.
2. Open **Connect** and copy the connection string (`postgresql://...neon.tech/neondb?sslmode=require`).
   This is `DATABASE_URL`.
3. The server creates its tables and the `vector` extension when it first starts. If the first
   start fails with an error about `vector`, open Neon's **SQL Editor**, run
   `CREATE EXTENSION IF NOT EXISTS vector;`, then redeploy.

The free database sleeps after 5 idle minutes. The next request wakes it in a few seconds.

## 2. Sign-in emails: Brevo

1. Sign up at brevo.com (free plan).
2. Go to **Senders, domains & dedicated IPs > Senders** and add the address the codes come from.
   Confirm it from the email Brevo sends you. This is `MAIL_FROM`. An address on your own domain
   reaches inboxes best. A Gmail address works, but codes may land in spam.
3. Go to **SMTP & API > API keys** and create a key (it starts with `xkeysib-`). This is `BREVO_API_KEY`.
4. Go to **Security > Authorised IPs** and turn off blocking of unknown IP addresses. Railway's
   addresses change, and Brevo would refuse them.

## 3. Server: Railway

1. Sign up at railway.com with GitHub. Choose **New project > Deploy from GitHub repo** and pick
   `haseebmansuri/khutbah`.
2. Open the service's **Settings**:
   - **Root Directory**: `app/server`. Railway builds `app/server/Dockerfile` automatically.
   - **Healthcheck Path**: `/healthz`.
   - **Config file** (if offered): `/app/server/railway.json`. It holds the same settings.
   - **Region**: Southeast Asia (Singapore), near the database.
   - **Networking > Generate Domain**. Note the address, for example `https://khutbah-server.up.railway.app`.
3. Open **Variables** and add:

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | from Neon |
| `AUTH_SECRET` | your first random string |
| `ADMIN_TOKEN` | your second random string |
| `AUTH_DELIVERY` | `brevo` |
| `BREVO_API_KEY` | from Brevo |
| `MAIL_FROM` | the confirmed sender, for example `Khutbah <codes@yourdomain.org>` |
| `CORS_ORIGINS` | `https://khutbah-green.vercel.app` (add any custom domain, comma-separated) |
| `TRUST_PROXY` | `1` |
| `SUPER_ADMINS` | leave out for now (step 6) |

Railway sets `PORT` itself. The server listens on `0.0.0.0:$PORT`.

4. Deploy. Then open `https://YOUR-SERVER/healthz`. It should show `{"ok":true,"db":"postgres",...}`.
   Open `https://YOUR-SERVER/api/capabilities`. It should show `"signIn":true`.

## 4. Point the web app at the server

1. Vercel > the khutbah project > **Settings > Environment Variables**: add
   `EXPO_PUBLIC_API_URL` = `https://YOUR-SERVER` (no trailing slash) for Production.
2. **Deployments** > the latest one > **Redeploy**. The address is built into the app, so it
   must be rebuilt.

## 5. Keep it awake on Fridays

Free servers sleep when idle. The first visit then waits for a cold start, and Railway may show
a 502 error while the server starts. Two free helpers ping `/healthz` before and during Jumu'ah:

- **GitHub** (already in the repo, `.github/workflows/keep-awake.yml`): repository **Settings >
  Secrets and variables > Actions > Variables** > add `SERVER_URL` = `https://YOUR-SERVER`. It
  pings every 10 minutes on Fridays from 06:00 to 14:00 UTC. GitHub runs it on a best-effort
  basis, so runs can be late or skipped.
- **cron-job.org** (dependable; recommended as well): create a free job that calls
  `https://YOUR-SERVER/healthz` every 5 minutes on Fridays, starting 1 hour before the khutbah
  and ending after it.

## 6. First sign-in and super-admins

1. In the web app, open **For masjids** (Mosque dashboard). Choose **Use the server's admin
   token** and paste `ADMIN_TOKEN`. You are now the server operator, with full rights.
2. In Railway's **Variables**, add `SUPER_ADMINS` = your email (several: comma-separated).
   Railway redeploys.
3. Sign out. Sign in with that email. The code arrives by email, and you are a super-admin.
   Use the admin token only when email doesn't work.

Phone numbers get "Sign in with an email address" until SMS codes are added.

## Backup host: Render

Render > **New > Blueprint** > pick the repository. `render.yaml` creates a free Docker web
service (Singapore) and asks for `DATABASE_URL`, `ADMIN_TOKEN`, `BREVO_API_KEY`, `MAIL_FROM` and
`SUPER_ADMINS`. It generates `AUTH_SECRET` itself. Render sleeps after 15 minutes without
requests, and the first request then takes about a minute. Use the same steps 4 to 6 with the
`onrender.com` address.

## If something fails

- `healthz` shows `ok:false`, or the deploy fails: check `DATABASE_URL`, and the Railway logs.
- Sign-in says "The email could not be sent": the log line `sign-in email` shows Brevo's answer.
  Usually the key is wrong, the sender isn't confirmed, or the IP was blocked (step 2.4).
- The app says the server isn't reachable: check `EXPO_PUBLIC_API_URL`, redeploy Vercel, and check
  that `CORS_ORIGINS` names the exact site address.
- Diagnostics: open `https://YOUR-SERVER/admin?token=ADMIN_TOKEN` once; a cookie keeps you in.
  These anonymous diagnostics are kept on the server's own disk, so a redeploy clears them
  (a Railway volume mounted at `/app/data` keeps them). Accounts and masjids are in Neon and stay.

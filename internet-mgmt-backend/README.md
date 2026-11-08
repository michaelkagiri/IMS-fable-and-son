# Internet Management Backend

Node.js + Express + MongoDB backend for a WiFi hotspot / cyber café billing system.
Customers pick a package on your captive portal, pay with M-Pesa (Daraja STK Push), and the
backend creates a hotspot account on your MikroTik router. Access is removed when time runs out.

## Stack (latest as of November 2026)

| Package | Version | Role |
|---|---|---|
| Node.js | 22 LTS or newer | Runtime (uses built-in `--env-file`, `--watch`, `fetch`, test runner) |
| express | 5.x | HTTP API (async errors are caught automatically) |
| mongoose | 9.x | MongoDB models |
| zod | 4.x | Env and request validation |
| helmet, cors, express-rate-limit | 8.x / 2.x / 8.x | Security headers, CORS, rate limits |
| jsonwebtoken, bcryptjs | 9.x / 3.x | Admin auth |
| pino, pino-http | 10.x / 11.x | Logging |
| undici | 8.x | HTTPS to the router (self-signed cert option) |

MikroTik is driven through the **RouterOS v7 REST API** with plain `fetch`, so there is no
RouterOS client library to maintain.

## Quick start

```bash
npm install
cp .env.example .env        # fill in the values
SEED_ADMIN_PASSWORD='a-long-password' npm run seed   # first admin + 4 starter packages
npm run dev
npm test
```

## Prepare the MikroTik router (RouterOS 7)

1. Enable HTTPS API access: `/ip service set www-ssl certificate=<your-cert> disabled=no`
   (the REST API lives at `https://<router>/rest`). Use `MIKROTIK_INSECURE_TLS=true` only for a self-signed cert on a private link.
2. Create a dedicated API user in a group with only the policies it needs (read, write, test,
   and the API/REST policies your RouterOS version lists). Do not use the `admin` account.
3. Set up the Hotspot (`/ip hotspot setup`) and create user profiles that carry speed limits, e.g.
   `/ip hotspot user profile add name=5mbps rate-limit=5M/5M shared-users=1`.
   Put the profile name in each package's `mikrotikProfile`.
4. Add your portal host to the walled garden so unauthenticated users can load it:
   `/ip hotspot walled-garden add dst-host=portal.example.com`
5. Make sure the backend can reach the router (VPN such as WireGuard is recommended over exposing it to the internet).

## Payment flow

1. Portal calls `GET /api/packages`, user picks one.
2. Portal calls `POST /api/checkout` with `{ packageId, phone, mac? }`; the user gets an STK prompt.
3. Safaricom calls `POST /api/payments/callback/<MPESA_CALLBACK_SECRET>`; the backend verifies the amount, marks the payment paid, and creates the hotspot user (limit-uptime, data limit, optional MAC lock).
4. Portal polls `GET /api/payments/:ref/status`. When `accessStatus` is `active` it returns `credentials`; the portal submits them to the router's hotspot login form.
5. A background job (every 60 s) removes expired users, queries Daraja for payments whose callback never arrived, and retries failed router activations.

## API

Public:

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Liveness and DB status |
| GET | `/api/packages` | Active packages |
| POST | `/api/checkout` | Start STK Push (5 req/min/IP) |
| GET | `/api/payments/:ref/status` | Poll payment and access status |
| POST | `/api/payments/callback/:secret` | Daraja callback |

Admin (`Authorization: Bearer <token>`):

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/admin/login` | Get a token |
| GET | `/api/admin/me`, `/stats` | Profile, revenue and activity numbers |
| GET/POST | `/api/admin/packages` | List, create |
| PATCH/DELETE | `/api/admin/packages/:id` | Edit, delete (only if it has no history) |
| GET | `/api/admin/payments?status=&accessStatus=&q=&page=` | Search payments by phone or receipt |
| POST | `/api/admin/payments/:id/activate` | Retry router activation |
| GET | `/api/admin/sessions` | Live hotspot sessions |
| POST | `/api/admin/sessions/disconnect` | Kick or remove a user |
| GET | `/api/admin/router/status` | Router identity, version, uptime |
| GET/POST | `/api/admin/vouchers` | List, bulk-generate (up to 200) |
| DELETE | `/api/admin/vouchers/:id` | Revoke voucher |

## Production notes

- Run behind HTTPS (Caddy or nginx) and set `TRUST_PROXY=1` so rate limits see real IPs.
- `PUBLIC_BASE_URL` must be reachable by Safaricom. To go live, switch `MPESA_ENV=production` and use your own shortcode, passkey and keys.
- Optionally set `MPESA_CALLBACK_IPS` to Safaricom's published callback IPs.
- Run MongoDB with authentication enabled and take backups.
- Time-based access ends by wall clock (the expiry job) and also by the router's `limit-uptime`, whichever comes first. Vouchers rely on `limit-uptime` only.

## Not yet covered

PPPoE/monthly ISP plans, SMS notifications, per-admin roles, and refunds. They fit the current structure when you need them.

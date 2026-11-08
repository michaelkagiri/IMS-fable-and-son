# Internet Management Frontend

React app with two parts, on a black background:

- **Captive portal** (`/`): customers pick a plan, pay with M-Pesa, and get logged into the hotspot automatically. They can also connect with a voucher code.
- **Admin dashboard** (`/admin`): overview and revenue, payments (search, retry failed connections), live users, packages, and voucher generation.

It talks to the `internet-mgmt-backend` API.

## Stack (latest as of November 2026)

React 19, React Router 8, Vite 8. Plain CSS, no UI library. System fonts only, because a captive portal
often can't load web fonts before the customer is logged in.

## Run it

```bash
npm install
cp .env.example .env     # optional in development
npm run dev              # http://localhost:5173, /api is proxied to http://localhost:4000
npm run build            # static files in dist/
```

Start the backend first (`npm run dev` in `internet-mgmt-backend`), then sign in at `/admin` with the admin you created using `npm run seed`.

## Settings (`.env`)

| Variable | Meaning |
|---|---|
| `VITE_API_URL` | Public URL of the backend in production, e.g. `https://api.example.com`. Leave empty in development. |
| `VITE_NETWORK_NAME` | Name shown at the top of the portal. |

In production, add this app's URL to the backend's `CORS_ORIGINS`.

## Connect it to the MikroTik hotspot

The portal reads three values the router passes in the URL: `mac`, `login` (the router's login URL) and `dst` (the page the customer wanted).
Replace the hotspot's `login.html` (in the router's `hotspot` folder) with a redirect to your portal:

```html
<html>
  <head>
    <meta http-equiv="refresh" content="0; url=https://portal.example.com/?mac=$(mac-esc)&login=$(link-login-only-esc)&dst=$(link-orig-esc)">
  </head>
  <body></body>
</html>
```

Then allow unauthenticated devices to reach your servers by adding both hosts to the walled garden:

```
/ip hotspot walled-garden add dst-host=portal.example.com
/ip hotspot walled-garden add dst-host=api.example.com
```

After payment the portal posts the credentials to the router's login URL. If the portal is served over HTTPS and the router's login URL is plain HTTP, some browsers show an "insecure form" warning. Test this on a real phone, and consider enabling HTTPS login on the hotspot profile.

## How the portal behaves

- A payment in progress survives a page refresh (the reference is kept in the browser tab), which helps on flaky connections.
- If the payment succeeds but the router can't be reached, the customer sees a short reference to give the staff. Staff can paste it into the Payments search box and press "Connect user".
- Voucher codes are used as both username and password, matching how the backend creates them.

## Admin notes

- The admin token is kept in `localStorage` and removed automatically when the backend says it expired.
- Dashboard numbers refresh every 30 seconds, payments every 20, live users every 15.

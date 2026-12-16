# Internet Management System - Frontend

React 19 + Vite 8 frontend for the captive portal and admin dashboard.

## Features

- **Captive Portal** (`/`): Package selection, M-Pesa payment, voucher login
- **Admin Dashboard** (`/admin`): Overview, payments, live users, packages, vouchers, router management
- **Black theme** with system fonts (works before user login)
- **Responsive** - works on mobile and desktop

## Quick Start

```bash
cd frontend
npm install
npm run dev
```

The dev server runs on `http://localhost:5173` and proxies `/api` to `http://localhost:3000`.

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `VITE_API_URL` | Backend API base URL | `/api` (proxied in dev) |
| `VITE_ROUTER_LOGIN_URL` | MikroTik hotspot login URL | `http://10.10.0.1/login` |

## Pages

### Customer Portal
- `/` - Package selection, phone entry, M-Pesa STK Push, voucher login
- `/success` - Payment success, auto-login to router
- `/pending` - Polling for payment callback status

### Admin Dashboard (requires login)
- `/admin` - Overview with revenue stats, router status, top packages
- `/admin/payments` - Search payments, connect users manually
- `/admin/users` - Database users + live router sessions, disconnect/disable/remove
- `/admin/packages` - CRUD for internet packages
- `/admin/vouchers` - Generate batches, download CSV, revoke/delete
- `/admin/router` - Router identity, profiles, active sessions, all users

## Router Login Page Setup

The captive portal auto-logs users into the MikroTik hotspot by submitting a form to the router's login URL. You need to:

1. **Replace the router's login.html** with a redirect page:

```html
<!-- Save as login.html on the router (Files → Web Fig → Hotspot → Login Page) -->
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Redirecting...</title>
  <meta http-equiv="refresh" content="0; url=https://portal.yourdomain.com/?mac=$(mac)&ip=$(ip)&username=$(username)&password=$(password)">
</head>
<body>
  <p>Redirecting to payment portal...</p>
  <script>
    window.location.href = "https://portal.yourdomain.com/?mac=" + "$(mac)" + "&ip=" + "$(ip)";
  </script>
</body>
</html>
```

2. **Add walled garden entries** so unauthenticated users can reach your portal:

```routeros
/ip hotspot walled-garden add dst-host=portal.yourdomain.com
/ip hotspot walled-garden add dst-host=api.yourdomain.com
```

3. **Enable HTTP-PAP login** on the hotspot profile (required for form POST):

```routeros
/ip hotspot profile set [find default=yes] login-by=http-pap
```

4. **Set environment variable** for the router login URL:
```bash
VITE_ROUTER_LOGIN_URL=http://10.10.0.1/login
```

## HTTPS Note

If your portal is HTTPS but the router login is HTTP, browsers will show an "insecure form" warning. Solutions:
- Use HTTPS on the router (upload a valid cert)
- Use a self-signed cert and accept the warning (test only)
- Run both on HTTP in local testing

## Building for Production

```bash
npm run build
```

Output is in `dist/`. Serve with any static file server (Caddy, Nginx, etc.) or embed in the backend Docker image.

## Deployment with Backend

See `../DEPLOY.md` for full Docker + Caddy deployment.

## Browser Support

- Chrome/Edge 90+
- Firefox 88+
- Safari 14+
- Mobile Safari/Chrome (captive portal detection)

## Customization

### Colors
Edit CSS variables in `src/styles/main.css`:
```css
:root {
  --primary: #3b82f6;
  --success: #10b981;
  --warning: #f59e0b;
  --danger: #ef4444;
}
```

### Package Display
Packages use `label`, `color`, and `speedProfile` fields for the portal UI.

## License

MIT
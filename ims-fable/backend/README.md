# Internet Management System - Backend

Node.js/Express backend for hotspot/ISP management with M-Pesa payments and MikroTik router integration.

## Features

- **Authentication**: JWT-based admin authentication with role-based access
- **Package Management**: Create and manage internet packages (time/data/speed)
- **M-Pesa Integration**: STK Push (Till/Buy Goods), callbacks, status queries, retry logic
- **MikroTik Router Control**: Hotspot user management via RouterOS REST API
- **Voucher System**: Generate, revoke, and manage voucher codes
- **Background Jobs**: Auto-expire users, retry failed payments, sync router state
- **Admin Dashboard API**: Revenue stats, live users, router health, audit logs

## Tech Stack

- Node.js 22+
- Express 5
- Mongoose 8 (MongoDB)
- Zod 3 (validation)
- Pino (logging)
- Helmet, express-rate-limit (security)

## Quick Start

```bash
cd backend
npm install
cp .env.example .env
# Edit .env with your settings
SEED_ADMIN_PASSWORD='your-secure-password' npm run seed
npm run dev
```

## Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `MONGODB_URI` | MongoDB connection string | Yes |
| `JWT_SECRET` | 32+ char secret for JWT | Yes |
| `JWT_EXPIRES_IN` | Token expiry (default: 7d) | No |
| `CORS_ORIGINS` | Comma-separated allowed origins | No |
| `MIKROTIK_URL` | RouterOS REST API URL (https://ip) | Yes |
| `MIKROTIK_USER` | API username | Yes |
| `MIKROTIK_PASSWORD` | API password | Yes |
| `MPESA_ENV` | `sandbox` or `production` | Yes |
| `MPESA_TRANSACTION_TYPE` | `CustomerPayBillOnline` or `CustomerBuyGoodsOnline` | Yes |
| `MPESA_SHORTCODE` | Daraja shortcode | Yes |
| `MPESA_TILL_NUMBER` | Till number (for Buy Goods) | If using Till |
| `MPESA_CONSUMER_KEY` | Daraja consumer key | Yes |
| `MPESA_CONSUMER_SECRET` | Daraja consumer secret | Yes |
| `MPESA_PASSKEY` | Daraja passkey | Yes |
| `MPESA_CALLBACK_SECRET` | 24+ char secret for callback auth | Yes |
| `MPESA_CALLBACK_URL` | Public callback URL | Yes |
| `MPESA_TIMEOUT_URL` | Public timeout URL | Yes |
| `PUBLIC_BASE_URL` | Public backend URL | Yes |
| `VITE_API_URL` | Frontend API URL | Yes |

## API Endpoints

### Authentication
- `POST /api/auth/login` - Admin login
- `GET /api/auth/me` - Get current admin
- `POST /api/auth/change-password` - Change password
- `POST /api/auth/admins` - Create admin (superadmin only)

### Packages (Public)
- `GET /api/packages/public` - List active packages for portal

### Packages (Admin)
- `GET /api/packages` - List all packages
- `GET /api/packages/:id` - Get package
- `POST /api/packages` - Create package
- `PATCH /api/packages/:id` - Update package
- `DELETE /api/packages/:id` - Delete package (superadmin only)

### Payments
- `POST /api/payments/initiate` - Start STK Push (portal)
- `GET /api/payments/status/:customerRef` - Check payment status (portal)
- `POST /api/payments/callback` - M-Pesa callback (Daraja)
- `POST /api/payments/timeout` - M-Pesa timeout (Daraja)
- `GET /api/payments` - List payments (admin)
- `POST /api/payments/:id/connect` - Manually connect user (admin)

### Users (Hotspot)
- `GET /api/users` - List hotspot users (admin)
- `GET /api/users/active` - Live active users from router (admin)
- `GET /api/users/:id` - Get user
- `POST /api/users/:id/disconnect` - Logout user from router
- `DELETE /api/users/:id` - Remove user completely
- `POST /api/users/:id/disable` - Disable on router
- `POST /api/users/:id/enable` - Enable on router
- `POST /api/users/voucher-login` - Voucher login (portal)

### Vouchers
- `POST /api/vouchers/generate` - Generate voucher batch
- `GET /api/vouchers` - List vouchers
- `GET /api/vouchers/batches` - List batches
- `GET /api/vouchers/batch/:batch` - Get batch vouchers
- `GET /api/vouchers/:id` - Get voucher
- `POST /api/vouchers/:id/revoke` - Revoke voucher
- `DELETE /api/vouchers/:id` - Delete voucher (superadmin only)

### Admin Dashboard
- `GET /api/admin/overview` - Revenue stats, active users, router status
- `GET /api/admin/revenue` - Revenue time series
- `GET /api/admin/router-logs` - Router API audit logs
- `GET /api/admin/health` - System health

### Router Management
- `GET /api/router/test` - Test connection
- `GET /api/router/identity` - Router identity
- `GET /api/router/profiles` - List user profiles
- `POST /api/router/profiles` - Create user profile
- `GET /api/router/active` - Active sessions
- `GET /api/router/users` - All hotspot users

## Router Setup (MikroTik RouterOS 7)

### 1. Network Basics
```routeros
/interface bridge add name=bridge-hotspot
/interface bridge port add bridge=bridge-hotspot interface=ether2
/ip address add address=10.10.0.1/24 interface=bridge-hotspot
/ip pool add name=hs-pool ranges=10.10.0.10-10.10.0.250
/ip dhcp-server add name=hs-dhcp interface=bridge-hotspot address-pool=hs-pool disabled=no
/ip dhcp-server network add address=10.10.0.0/24 gateway=10.10.0.1 dns-server=10.10.0.1
/ip dns set allow-remote-requests=yes servers=1.1.1.1,8.8.8.8
/ip firewall nat add chain=srcnat out-interface=ether1 action=masquerade
```

### 2. Hotspot Setup
Run `/ip hotspot setup`, select `bridge-hotspot`, accept defaults.

### 3. Speed Profiles (match package `speedProfile`)
```routeros
/ip hotspot user profile add name=2mbps rate-limit=2M/2M shared-users=1
/ip hotspot user profile add name=5mbps rate-limit=5M/5M shared-users=1
/ip hotspot user profile add name=10mbps rate-limit=10M/10M shared-users=1
/ip hotspot user profile add name=20mbps rate-limit=20M/20M shared-users=1
/ip hotspot user profile add name=30mbps rate-limit=30M/30M shared-users=1
```

### 4. Login Page Redirect
Replace `/ip hotspot/login.html` with the redirect page (see frontend README).

### 5. Walled Garden
```routeros
/ip hotspot walled-garden add dst-host=portal.yourdomain.com
/ip hotspot walled-garden add dst-host=api.yourdomain.com
```

### 6. API User
```routeros
/ip service set www-ssl certificate=<your-cert> disabled=no address=<backend-ip>/32
/user group add name=billing policy=read,write,test,api,rest-api
/user add name=billing group=billing password=<strong-password>
```

## Background Jobs

Runs every minute:
1. **Expire users** - Disconnects and removes users whose paid time expired
2. **Retry payments** - Queries Daraja for pending payments (max 3 retries)
3. **Retry router sync** - Re-syncs users that failed router creation (max 5 retries)
4. **Expire vouchers** - Marks unused vouchers past expiry as expired

## Testing

```bash
npm test           # Run tests once
npm run test:watch # Watch mode
```

## Production Deployment

See `../DEPLOY.md` for full deployment guide with Docker, Caddy, and WireGuard.

## Security Notes

- Use HTTPS in production (Caddy handles this automatically)
- Restrict MikroTik API access to backend IP only
- Use strong JWT secrets (64+ chars)
- Rotate M-Pesa credentials periodically
- Monitor router logs for suspicious activity
- Keep RouterOS updated

## License

MIT
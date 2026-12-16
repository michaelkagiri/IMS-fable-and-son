# Internet Management System - Deployment Guide

This guide takes you from a fresh Ubuntu/Debian VPS to a production-ready hotspot management system.

## Prerequisites

- **VPS**: Ubuntu 22.04+ or Debian 12+, 2GB+ RAM, 20GB+ disk
- **Domain**: A domain name (e.g., `hotspot.example.com`) with DNS pointing to your VPS
- **MikroTik Router**: RouterOS 7+ with hotspot configured
- **M-Pesa Daraja**: Production credentials (or sandbox for testing)

## Quick Start (Automated)

```bash
# On your VPS as root
git clone https://github.com/your-repo/internet-mgmt-system.git
cd internet-mgmt-system
chmod +x deploy/*.sh
./deploy/setup-server.sh
```

## Manual Step-by-Step

### 1. Server Setup

```bash
# Update system
apt update && apt upgrade -y

# Install Docker & Docker Compose
curl -fsSL https://get.docker.com | sh
usermod -aG docker $USER
# Log out and back in

# Install Caddy (for HTTPS)
apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
apt update && apt install caddy
```

### 2. Clone & Configure

```bash
# Clone repository
git clone https://github.com/your-repo/internet-mgmt-system.git
cd internet-mgmt-system

# Copy environment template
cp backend/.env.example .env
```

### 3. Generate Secrets

```bash
# Generate JWT secret
JWT_SECRET=$(openssl rand -hex 48)
echo "JWT_SECRET=$JWT_SECRET" >> .env

# Generate M-Pesa callback secret
CALLBACK_SECRET=$(openssl rand -hex 32)
echo "MPESA_CALLBACK_SECRET=$CALLBACK_SECRET" >> .env

# Generate WireGuard keys (run on server)
cd deploy
wg genkey | tee server_private.key | wg pubkey > server_public.key
wg genkey | tee router_private.key | wg pubkey > router_public.key
```

### 4. Configure Environment (.env)

Edit `.env` with your values:

```bash
# Required
MONGODB_URI=mongodb://mongodb:27017/internet-mgmt
JWT_SECRET=your-generated-secret
MIKROTIK_URL=https://10.13.13.2    # Router's WireGuard IP
MIKROTIK_USER=billing
MIKROTIK_PASSWORD=strong-router-password

# M-Pesa (Till/Buy Goods)
MPESA_ENV=production
MPESA_TRANSACTION_TYPE=CustomerBuyGoodsOnline
MPESA_SHORTCODE=your-daraja-shortcode
MPESA_TILL_NUMBER=your-till-number
MPESA_CONSUMER_KEY=your-consumer-key
MPESA_CONSUMER_SECRET=your-consumer-secret
MPESA_PASSKEY=your-passkey
MPESA_CALLBACK_SECRET=your-generated-callback-secret
MPESA_CALLBACK_URL=https://portal.yourdomain.com/api/payments/callback
MPESA_TIMEOUT_URL=https://portal.yourdomain.com/api/payments/timeout

# Domain
PUBLIC_BASE_URL=https://portal.yourdomain.com
VITE_API_URL=https://portal.yourdomain.com/api
VITE_ROUTER_LOGIN_URL=http://10.13.13.2/login
CORS_ORIGINS=https://portal.yourdomain.com
```

### 5. Configure Caddy

Edit `Caddyfile`:

```
portal.yourdomain.com {
    # ... (rest of config stays the same)
}
```

### 6. Configure MikroTik Router

#### Option A: WireGuard Tunnel (Recommended)

On router, configure WireGuard to connect to your server:

```routeros
# Generate keys on router first:
# /interface wireguard add name=wireguard1 listen-port=51820 private-key="ROUTER_PRIVATE_KEY"
# Note the public key shown

/interface wireguard peers add interface=wireguard1 \
    public-key="SERVER_PUBLIC_KEY" \
    allowed-address=10.13.13.0/24 \
    endpoint-address=YOUR_SERVER_PUBLIC_IP \
    endpoint-port=51820 \
    persistent-keepalive=25

/ip address add address=10.13.13.2/24 interface=wireguard1
```

On server (in `deploy/wireguard.conf`):
```
[Peer]
PublicKey = ROUTER_PUBLIC_KEY
AllowedIPs = 10.13.13.2/32
PersistentKeepalive = 25
```

#### Option B: Direct Public Access (Less Secure)

If router has public IP, restrict API access:

```routeros
/ip service set www-ssl certificate=web-cert disabled=no address=YOUR_SERVER_IP/32
```

### 7. Run Hotspot Setup on Router

Upload `deploy/setup.rsc` to router and run:
```routeros
/system script add name=hotspot-setup source=[/file get setup.rsc contents]
/system script run hotspot-setup
```

Or paste commands manually via Winbox/terminal.

### 8. Upload Login Page

Upload `deploy/login.html` to router:
- Files → Upload → login.html
- IP → Hotspot → Server Profiles → hs-profile → HTML Directory → hotspot
- Move login.html to hotspot folder

### 9. Deploy with Docker

```bash
# Build and start
docker compose up -d --build

# Check logs
docker compose logs -f backend
docker compose logs -f caddy
```

### 10. Seed Admin User

```bash
# Generate admin password
ADMIN_PASS=$(openssl rand -base64 16)
echo "Admin password: $ADMIN_PASS"

# Run seed
docker compose exec backend node --env-file=.env src/scripts/seed.js
# Or with custom password:
SEED_ADMIN_PASSWORD="$ADMIN_PASS" docker compose exec backend node --env-file=.env src/scripts/seed.js
```

### 11. Test Everything

1. **Admin Dashboard**: Visit `https://portal.yourdomain.com/admin`, login with seeded credentials
2. **Router Connection**: Check `/admin/router` - should show router identity
3. **Packages**: Create packages with matching speed profiles on router
4. **M-Pesa Test**: Use sandbox credentials first, test a KES 1 payment
5. **Hotspot Test**: Connect phone to hotspot, verify portal loads, test payment flow

### 12. Set Up Backups

```bash
# Make backup script executable
chmod +x deploy/backup.sh deploy/restore.sh

# Add to crontab (runs daily at 2 AM)
crontab -e
# Add: 0 2 * * * /opt/internet-mgmt/deploy/backup.sh >> /var/log/internet-mgmt-backup.log 2>&1
```

### 13. Monitoring & Maintenance

```bash
# View logs
docker compose logs -f backend
docker compose logs -f caddy

# Restart services
docker compose restart backend

# Update
git pull
docker compose up -d --build

# Backup manually
./deploy/backup.sh

# Restore
./deploy/restore.sh /opt/internet-mgmt/backups/internet-mgmt-20241216-020000.tar.gz
```

## Production Checklist

- [ ] Strong JWT secret (64+ hex chars)
- [ ] Strong MikroTik API password
- [ ] M-Pesa production credentials (not sandbox)
- [ ] Caddy issuing valid HTTPS certificates
- [ ] WireGuard tunnel working (check `wg show` on both ends)
- [ ] Router API accessible from backend (`curl -k https://10.13.13.2/rest/system/resource`)
- [ ] Hotspot login redirects to portal
- [ ] Walled garden allows portal domain
- [ ] M-Pesa callbacks reach backend (test with ngrok first if needed)
- [ ] Daily backups running
- [ ] Admin password changed from seed
- [ ] Monitoring/alerting set up (Uptime Kuma, Prometheus, etc.)

## Troubleshooting

### Backend can't connect to MongoDB
```bash
docker compose logs mongodb
# Check network: docker compose exec backend ping mongodb
```

### Caddy not issuing certs
```bash
docker compose logs caddy
# Check domain DNS points to server IP
# Check ports 80/443 open on firewall
```

### Router API connection fails
```bash
# From backend container:
docker compose exec backend curl -k -u billing:password https://10.13.13.2/rest/system/resource
# Should return JSON with router info
```

### M-Pesa callbacks not received
- Check `MPESA_CALLBACK_URL` is publicly accessible HTTPS
- Check Caddy logs for `/api/payments/callback` requests
- Verify `MPESA_CALLBACK_SECRET` matches in backend and Daraja portal

### Portal doesn't auto-login
- Check `VITE_ROUTER_LOGIN_URL` matches router's login URL
- Check browser console for mixed content errors (HTTPS portal → HTTP router)
- Verify router has `login-by=http-pap` in hotspot profile

## Security Notes

- Change all default passwords
- Use WireGuard for router-backend communication
- Restrict MikroTik API to backend IP only
- Keep RouterOS and Docker images updated
- Monitor router logs for unauthorized access attempts
- Rotate M-Pesa credentials periodically
- Use strong admin passwords and 2FA if possible

## Support

Check logs first:
```bash
docker compose logs -f backend | grep -i error
docker compose logs -f caddy | grep -i error
```

For MikroTik issues, check:
```routeros
/log print where topics~"hotspot"
/log print where topics~"api"
```
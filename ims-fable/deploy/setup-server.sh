#!/bin/bash
# Automated server setup for Internet Management System
# Run as root on fresh Ubuntu 22.04+ or Debian 12+

set -euo pipefail

echo "=== Internet Management System - Server Setup ==="

# Check if running as root
if [ "$EUID" -ne 0 ]; then
    echo "Please run as root (sudo)"
    exit 1
fi

# Get domain from user
read -p "Enter your domain (e.g., portal.example.com): " DOMAIN
if [ -z "$DOMAIN" ]; then
    echo "Domain is required"
    exit 1
fi

# Update system
echo "Updating system..."
apt update && apt upgrade -y

# Install Docker
echo "Installing Docker..."
curl -fsSL https://get.docker.com | sh

# Install Docker Compose plugin
echo "Installing Docker Compose..."
apt install -y docker-compose-plugin

# Install Caddy
echo "Installing Caddy..."
apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
apt update && apt install -y caddy

# Install WireGuard tools
echo "Installing WireGuard..."
apt install -y wireguard-tools

# Install Node.js 22 (for local development/testing)
echo "Installing Node.js 22..."
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs

# Create project directory
PROJECT_DIR="/opt/internet-mgmt"
mkdir -p "$PROJECT_DIR"
cd "$PROJECT_DIR"

# Clone repository (replace with your actual repo)
echo "Cloning repository..."
if [ ! -d ".git" ]; then
    # git clone https://github.com/your-repo/internet-mgmt-system.git .
    echo "Repository not cloned - please clone manually:"
    echo "  git clone https://github.com/your-repo/internet-mgmt-system.git $PROJECT_DIR"
fi

# Generate secrets
echo "Generating secrets..."
JWT_SECRET=$(openssl rand -hex 48)
CALLBACK_SECRET=$(openssl rand -hex 32)

# Generate WireGuard keys
echo "Generating WireGuard keys..."
cd deploy
wg genkey | tee server_private.key | wg pubkey > server_public.key
wg genkey | tee router_private.key | wg pubkey > router_public.key
cd ..

# Create .env template
echo "Creating .env template..."
cat > .env << EOF
# Server
PORT=3000
NODE_ENV=production

# Database
MONGODB_URI=mongodb://mongodb:27017/internet-mgmt

# JWT
JWT_SECRET=$JWT_SECRET
JWT_EXPIRES_IN=7d

# CORS
CORS_ORIGINS=https://$DOMAIN

# Logging
LOG_LEVEL=info

# MikroTik Router (WireGuard IP)
MIKROTIK_URL=https://10.13.13.2
MIKROTIK_USER=billing
MIKROTIK_PASSWORD=CHANGE_THIS_TO_STRONG_PASSWORD

# M-Pesa Daraja (Till/Buy Goods)
MPESA_ENV=production
MPESA_TRANSACTION_TYPE=CustomerBuyGoodsOnline
MPESA_SHORTCODE=YOUR_DARAJA_SHORTCODE
MPESA_TILL_NUMBER=YOUR_TILL_NUMBER
MPESA_CONSUMER_KEY=YOUR_CONSUMER_KEY
MPESA_CONSUMER_SECRET=YOUR_CONSUMER_SECRET
MPESA_PASSKEY=YOUR_PASSKEY
MPESA_CALLBACK_SECRET=$CALLBACK_SECRET
MPESA_CALLBACK_URL=https://$DOMAIN/api/payments/callback
MPESA_TIMEOUT_URL=https://$DOMAIN/api/payments/timeout

# Public URLs
PUBLIC_BASE_URL=https://$DOMAIN
VITE_API_URL=https://$DOMAIN/api
VITE_ROUTER_LOGIN_URL=http://10.13.13.2/login

# Optional: Africa's Talking SMS
AT_USERNAME=
AT_API_KEY=
AT_SENDER_ID=
EOF

# Update Caddyfile with domain
echo "Updating Caddyfile..."
sed -i "s/portal.yourdomain.com/$DOMAIN/g" Caddyfile
sed -i "s/api.yourdomain.com/api.$DOMAIN/g" Caddyfile

# Update login.html with domain
echo "Updating login.html..."
sed -i "s/portal.yourdomain.com/$DOMAIN/g" deploy/login.html

# Set permissions
chmod +x deploy/backup.sh deploy/restore.sh

# Create backup directory
mkdir -p /opt/internet-mgmt/backups

# Add backup cron job
echo "Setting up daily backup cron..."
(crontab -l 2>/dev/null | grep -v "backup.sh"; echo "0 2 * * * $PROJECT_DIR/deploy/backup.sh >> /var/log/internet-mgmt-backup.log 2>&1") | crontab -

# Enable and start Caddy
systemctl enable caddy
systemctl start caddy

echo ""
echo "=== Setup Complete ==="
echo ""
echo "Next steps:"
echo "1. Edit .env with your M-Pesa credentials and router password"
echo "2. Configure MikroTik router:"
echo "   - Run deploy/setup.rsc on router"
echo "   - Upload deploy/login.html to router Files"
echo "   - Configure WireGuard on router (see deploy/wireguard.conf)"
echo "3. Start the stack:"
echo "   cd $PROJECT_DIR && docker compose up -d --build"
echo "4. Seed admin user:"
echo "   docker compose exec backend node --env-file=.env src/scripts/seed.js"
echo "5. Access admin at: https://$DOMAIN/admin"
echo ""
echo "WireGuard Keys (save these!):"
echo "Server Private: $(cat deploy/server_private.key)"
echo "Server Public:  $(cat deploy/server_public.key)"
echo "Router Private: $(cat deploy/router_private.key)"
echo "Router Public:  $(cat deploy/router_public.key)"
echo ""
echo "Add to router WireGuard peer:"
echo "  /interface wireguard peers add interface=wireguard1 public-key=\"$(cat deploy/server_public.key)\" allowed-address=10.13.13.0/24 endpoint-address=YOUR_SERVER_IP endpoint-port=51820 persistent-keepalive=25"
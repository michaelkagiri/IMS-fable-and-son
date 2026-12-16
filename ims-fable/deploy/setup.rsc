# MikroTik RouterOS 7 Hotspot Setup Script
# Run this on your router via terminal or Winbox
# Replace placeholder values with your actual configuration

# ============================================
# 1. NETWORK CONFIGURATION
# ============================================

# Bridge for hotspot interface (change ether2 to your WiFi/AP interface)
/interface bridge add name=bridge-hotspot comment="Hotspot Bridge"
/interface bridge port add bridge=bridge-hotspot interface=ether2 comment="Hotspot AP"

# IP address for hotspot network
/ip address add address=10.10.0.1/24 interface=bridge-hotspot comment="Hotspot Gateway"

# DHCP pool for clients
/ip pool add name=hs-pool ranges=10.10.0.10-10.10.0.250 comment="Hotspot DHCP Pool"

# DHCP server
/ip dhcp-server add name=hs-dhcp interface=bridge-hotspot address-pool=hs-pool disabled=no
/ip dhcp-server network add address=10.10.0.0/24 gateway=10.10.0.1 dns-server=10.10.0.1

# DNS settings
/ip dns set allow-remote-requests=yes servers=1.1.1.1,8.8.8.8

# NAT for internet access (change ether1 to your WAN interface)
/ip firewall nat add chain=srcnat out-interface=ether1 action=masquerade comment="Hotspot NAT"

# ============================================
# 2. HOTSPOT SETUP (run wizard or use below)
# ============================================

# Hotspot profile
/ip hotspot profile add name=hs-profile \
    hotspot-address=10.10.0.1 \
    dns-name=portal.yourdomain.com \
    html-directory=hotspot \
    login-by=http-pap \
    use-radius=no \
    radius-accounting=no \
    radius-default-domain="" \
    radius-interim-update=0s \
    radius-location-id="" \
    radius-location-name="" \
    radius-mac-format=XX:XX:XX:XX:XX:XX \
    rate-limit="" \
    idle-timeout=10m \
    keepalive-timeout=2m \
    session-timeout=0s \
    shared-users=1 \
    status-autorefresh=1m \
    status-https-redirect=no

# Hotspot on bridge
/ip hotspot add name=hotspot1 interface=bridge-hotspot profile=hs-profile address-pool=hs-pool disabled=no

# Hotspot user profile (default)
/ip hotspot user profile set [find default=yes] \
    name=default \
    rate-limit=2M/2M \
    shared-users=1 \
    idle-timeout=10m \
    keepalive-timeout=2m \
    address-pool=hs-pool \
    session-timeout=0s \
    transparent-proxy=no \
    open-status-page=always \
    advertise=no \
    advertise-url="" \
    advertise-interval=0s

# ============================================
# 3. SPEED PROFILES (must match package speedProfile)
# ============================================

/ip hotspot user profile add name=2mbps rate-limit=2M/2M shared-users=1 idle-timeout=10m keepalive-timeout=2m
/ip hotspot user profile add name=5mbps rate-limit=5M/5M shared-users=1 idle-timeout=10m keepalive-timeout=2m
/ip hotspot user profile add name=10mbps rate-limit=10M/10M shared-users=1 idle-timeout=10m keepalive-timeout=2m
/ip hotspot user profile add name=20mbps rate-limit=20M/20M shared-users=1 idle-timeout=10m keepalive-timeout=2m
/ip hotspot user profile add name=30mbps rate-limit=30M/30M shared-users=1 idle-timeout=10m keepalive-timeout=2m

# ============================================
# 4. WALLED GARDEN (allow portal access before login)
# ============================================

/ip hotspot walled-garden add dst-host=portal.yourdomain.com comment="Customer Portal"
/ip hotspot walled-garden add dst-host=api.yourdomain.com comment="API Backend"

# ============================================
# 5. API USER FOR BACKEND
# ============================================

# Enable HTTPS API (restrict to backend IP)
# Get backend IP: /ip address print where interface=wireguard1 (or your tunnel interface)
/ip service set www-ssl certificate=web-cert disabled=no address=10.13.13.2/32

# Create user group with API permissions
/user group add name=billing policy=read,write,test,api,rest-api

# Create API user (CHANGE PASSWORD!)
/user add name=billing group=billing password=CHANGE_THIS_TO_STRONG_PASSWORD

# ============================================
# 6. LOGIN PAGE REDIRECT
# ============================================

# Replace the default login.html with a redirect to your portal
# Upload login.html to Files → hotspot → login.html on router
# See deploy/login.html for the redirect page content

# ============================================
# 7. OPTIONAL: RADIUS (if using FreeRADIUS instead of direct API)
# ============================================

# /radius add service=hotspot address=10.13.13.2 secret=RADIUS_SECRET authentication-port=1812 accounting-port=1813 timeout=2s
# /ip hotspot profile set hs-profile use-radius=yes radius-accounting=yes

# ============================================
# TEST COMMANDS
# ============================================

# Test hotspot user creation
# /ip hotspot user add name=testuser password=testpass profile=2mbps limit-uptime=10m

# Check active users
# /ip hotspot active print

# Check hotspot status
# /ip hotspot print

# Check user profiles
# /ip hotspot user profile print
#!/bin/sh
set -e

TOR_DATA="/var/lib/tor"

echo "[INIT] Running as root, fixing permissions for Tor data directory..."

# 修复宿主机挂载目录的属主与权限
chown -R tor:tor "$TOR_DATA" || echo "[WARN] chown failed"
chmod 700 "$TOR_DATA" || echo "[WARN] chmod failed"

# 修复 onion 秘钥权限
if [ -d "$TOR_DATA" ]; then
    find "$TOR_DATA" -type f -name "hs_ed25519_secret_key" -exec chmod 600 {} \; 2>/dev/null || true
    find "$TOR_DATA" -type f -name "hs_ed25519_public_key" -exec chmod 644 {} \; 2>/dev/null || true
    find "$TOR_DATA" -type f -name "hostname" -exec chmod 644 {} \; 2>/dev/null || true
fi

echo "[INIT] Permission fix completed."

echo "[INIT] Dropping privileges to user tor..."
exec su tor -s /bin/sh -c "tor -f /etc/tor/torrc"
#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="/root/legacy/legacy-portal-v4"
DOMAIN="legacyrp.se"
WWW_DOMAIN="www.legacyrp.se"
SERVER_IP="193.181.23.197"
BASE_URL="http://${DOMAIN}"

cd "$PROJECT_DIR"

echo "[1/8] Stoppar gammal React dev-service om den finns..."
sudo systemctl disable --now legacy-react-dev 2>/dev/null || true

echo "[2/8] Installerar paket..."
npm install

echo "[3/8] Uppdaterar .env säkert utan att skriva över tokens..."
node <<'NODE'
const fs = require('fs');
const crypto = require('crypto');
const path = '.env';
let lines = [];
if (fs.existsSync(path)) lines = fs.readFileSync(path, 'utf8').split(/\r?\n/);
const map = new Map();
for (const line of lines) {
  const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
  if (m) map.set(m[1], m[2]);
}
function set(key, value, overwrite = true) {
  if (overwrite || !map.has(key) || !String(map.get(key) || '').trim()) map.set(key, value);
}
function secret(bytes = 32) { return crypto.randomBytes(bytes).toString('hex'); }
set('PORT', '3000');
set('BASE_URL', 'http://legacyrp.se');
set('CLIENT_ORIGIN', 'http://legacyrp.se');
set('ALLOWED_ORIGINS', 'http://legacyrp.se,http://www.legacyrp.se,http://193.181.23.197');
set('DISCORD_CALLBACK_URL', 'http://legacyrp.se/auth/discord/callback');
set('TRUST_PROXY', 'true');
set('COOKIE_SECURE', 'false');
set('SESSION_SECRET', secret(32), false);
set('TWO_FACTOR_ENCRYPTION_KEY', secret(32), false);
set('QUEUE_SHARED_SECRET', secret(32), false);
set('QUEUE_IP_HASH_SECRET', secret(32), false);
set('FIVEM_REPORT_SHARED_SECRET', secret(32), false);
const keepOrder = [
  'PORT','SESSION_SECRET','CLIENT_ORIGIN','BASE_URL','ALLOWED_ORIGINS','TRUST_PROXY','COOKIE_SECURE',
  'DISCORD_CLIENT_ID','DISCORD_CLIENT_SECRET','DISCORD_CALLBACK_URL','TWO_FACTOR_ENCRYPTION_KEY',
  'DISCORD_BOT_TOKEN','DISCORD_GUILD_ID','LEGACY_BOT_API_URL','LEGACY_BOT_API_HOST','LEGACY_BOT_API_PORT',
  'SERVER_STATUS_URL','SERVER_MAX_PLAYERS','FIVEM_CONNECT_URL'
];
const out = [];
const written = new Set();
for (const key of keepOrder) {
  if (map.has(key)) { out.push(`${key}=${map.get(key)}`); written.add(key); }
}
for (const [key, value] of map) if (!written.has(key)) out.push(`${key}=${value}`);
fs.writeFileSync(path, out.join('\n') + '\n');
NODE

echo "[4/8] Bygger React till dist/..."
npm run build

echo "[5/8] Skriver Nginx config..."
sudo tee /etc/nginx/sites-available/legacy > /dev/null <<EOF_NGINX
server {
    listen 80;
    listen [::]:80;

    server_name ${DOMAIN} ${WWW_DOMAIN} ${SERVER_IP};

    client_max_body_size 10m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;

        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;

        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
EOF_NGINX
sudo rm -f /etc/nginx/sites-enabled/default
sudo rm -f /etc/nginx/sites-enabled/legacy
sudo ln -s /etc/nginx/sites-available/legacy /etc/nginx/sites-enabled/legacy
sudo nginx -t

echo "[6/8] Skriver systemd service för webben..."
sudo tee /etc/systemd/system/legacy-portal.service > /dev/null <<'EOF_SERVICE'
[Unit]
Description=Legacy Portal Website
After=network.target

[Service]
Type=simple
WorkingDirectory=/root/legacy/legacy-portal-v4
ExecStart=/usr/bin/npm run start:web
Restart=always
RestartSec=5
Environment=NODE_ENV=production
Environment=PORT=3000

[Install]
WantedBy=multi-user.target
EOF_SERVICE

echo "[7/8] Startar om tjänster..."
sudo systemctl daemon-reload
sudo systemctl enable legacy-portal
sudo systemctl restart legacy-portal
sudo systemctl restart nginx

echo "[8/8] Testar..."
sleep 2
sudo systemctl status legacy-portal --no-pager || true
curl -I http://127.0.0.1:3000/ || true
curl -I "${BASE_URL}/" || true

echo ""
echo "KLART. Öppna: ${BASE_URL}"
echo "Discord redirect ska vara exakt: ${BASE_URL}/auth/discord/callback"
echo "När HTTP funkar, kör HTTPS: sudo certbot --nginx -d ${DOMAIN} -d ${WWW_DOMAIN}"
echo "Efter HTTPS: ändra BASE_URL/CLIENT_ORIGIN/DISCORD_CALLBACK_URL till https och COOKIE_SECURE=true i .env, starta om legacy-portal."

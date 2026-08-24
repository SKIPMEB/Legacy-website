#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="/root/legacy/legacy-portal-v4"
DOMAIN="legacyrp.se"
WWW_DOMAIN="www.legacyrp.se"
BASE_URL="https://${DOMAIN}"
DISCORD_INVITE="https://discord.gg/tuXBpTKj9S"

cd "$PROJECT_DIR"

echo "[1/6] Installerar paket om något saknas..."
npm install

echo "[2/6] Uppdaterar .env för HTTPS/domän utan att skriva över tokens..."
node <<'NODE'
const fs = require('fs');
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
set('BASE_URL', 'https://legacyrp.se');
set('CLIENT_ORIGIN', 'https://legacyrp.se');
set('ALLOWED_ORIGINS', 'https://legacyrp.se,https://www.legacyrp.se,http://legacyrp.se,http://www.legacyrp.se,http://193.181.23.197');
set('DISCORD_CALLBACK_URL', 'https://legacyrp.se/auth/discord/callback');
set('TRUST_PROXY', 'true');
set('COOKIE_SECURE', 'true');
set('DISCORD_INVITE_URL', 'https://discord.gg/tuXBpTKj9S');
const priority = [
  'PORT','SESSION_SECRET','CLIENT_ORIGIN','BASE_URL','ALLOWED_ORIGINS','TRUST_PROXY','COOKIE_SECURE','DISCORD_INVITE_URL',
  'DISCORD_CLIENT_ID','DISCORD_CLIENT_SECRET','DISCORD_CALLBACK_URL','DISCORD_BOT_TOKEN','DISCORD_GUILD_ID',
  'LEGACY_BOT_API_URL','LEGACY_BOT_API_HOST','LEGACY_BOT_API_PORT','SERVER_STATUS_URL','SERVER_MAX_PLAYERS','FIVEM_CONNECT_URL'
];
const out = [];
const written = new Set();
for (const key of priority) {
  if (map.has(key)) { out.push(`${key}=${map.get(key)}`); written.add(key); }
}
for (const [key, value] of map) if (!written.has(key)) out.push(`${key}=${value}`);
fs.writeFileSync(path, out.join('\n') + '\n');
NODE

echo "[3/6] Bygger frontend med ny SEO/Open Graph/Discord-länk..."
npm run build

echo "[4/6] Startar om webben, boten om den finns, och Nginx..."
sudo systemctl restart legacy-portal
sudo systemctl restart legacy-bot 2>/dev/null || true
sudo nginx -t
sudo systemctl restart nginx

echo "[5/6] Testar viktiga filer..."
curl -I "${BASE_URL}/" || true
curl -I "${BASE_URL}/og-image.png" || true
curl -I "${BASE_URL}/robots.txt" || true
curl -I "${BASE_URL}/sitemap.xml" || true

echo "[6/6] Klart."
echo "Öppna: ${BASE_URL}"
echo "Discord invite: ${DISCORD_INVITE}"
echo "Discord OAuth redirect ska finnas i Developer Portal: ${BASE_URL}/auth/discord/callback"
echo "Skicka sitemap till Google Search Console: ${BASE_URL}/sitemap.xml"

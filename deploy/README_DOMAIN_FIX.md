# Legacy domain fix

Det här paketet fixar problemet med:

- Vite 404 på port 5173
- `Cannot resolve entry module index.html`
- fel API-port
- Nginx som pekar fel
- Discord redirect via IP/domän
- session-cookie som inte funkar på HTTP

## Rekommenderad drift

För server/produktion ska du inte köra Vite dev som publik hemsida. Kör:

```txt
legacyrp.se -> Nginx -> Node på 127.0.0.1:3000
```

Node serverar både React builden och API/auth.

## Installera på servern

Ladda upp filerna till `/root/legacy/legacy-portal-v4` och kör:

```bash
cd /root/legacy/legacy-portal-v4
bash deploy/apply-legacy-domain-fix.sh
```

## Discord Developer Portal

Lägg till denna redirect:

```txt
http://legacyrp.se/auth/discord/callback
```

Valfritt också:

```txt
http://www.legacyrp.se/auth/discord/callback
http://193.181.23.197/auth/discord/callback
```

När HTTPS är klart, lägg även till:

```txt
https://legacyrp.se/auth/discord/callback
https://www.legacyrp.se/auth/discord/callback
```

## HTTPS efter HTTP fungerar

```bash
sudo apt install certbot python3-certbot-nginx -y
sudo certbot --nginx -d legacyrp.se -d www.legacyrp.se
```

Sedan ändra `.env`:

```env
BASE_URL=https://legacyrp.se
CLIENT_ORIGIN=https://legacyrp.se
DISCORD_CALLBACK_URL=https://legacyrp.se/auth/discord/callback
COOKIE_SECURE=true
TRUST_PROXY=true
```

Starta om:

```bash
sudo systemctl restart legacy-portal nginx
```

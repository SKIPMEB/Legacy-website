# Legacy Roleplay - SEO, Discord invite och snygg Open Graph

Det här paketet lägger till:

- Discord invite-länk: https://discord.gg/tuXBpTKj9S
- Snygg Open Graph-preview för Discord/Facebook med `og-image.png`
- SEO-title, description, keywords, canonical och JSON-LD
- `robots.txt`
- `sitemap.xml`
- Synlig SEO-text på startsidan för sökord som svensk FiveM server, GTA RP Sverige, Legacy RP och whitelist

## Installera på Ubuntu

Ladda upp zippen till `/root/legacy` och kör:

```bash
cd /root/legacy
cp -a legacy-portal-v4 legacy-portal-v4-backup-$(date +%F-%H%M)
unzip -o legacy-seo-discord-og.zip
rsync -a legacy-seo-discord-og/ legacy-portal-v4/
cd /root/legacy/legacy-portal-v4
bash deploy/apply-seo-discord-og.sh
```

## Discord Developer Portal

Lägg till exakt denna redirect om du kör HTTPS:

```txt
https://legacyrp.se/auth/discord/callback
```

Ha gärna även:

```txt
https://www.legacyrp.se/auth/discord/callback
http://legacyrp.se/auth/discord/callback
http://www.legacyrp.se/auth/discord/callback
```

## Testa

```bash
curl -I https://legacyrp.se/
curl -I https://legacyrp.se/og-image.png
curl -I https://legacyrp.se/robots.txt
curl -I https://legacyrp.se/sitemap.xml
```

## Google

Lägg till domänen i Google Search Console och skicka in:

```txt
https://legacyrp.se/sitemap.xml
```

Det kan ta dagar eller veckor innan Google visar sidan bra. SEO-koden hjälper Google förstå sidan, men garanterar inte förstaplats direkt.

## Discord preview-cache

Discord kan cacha gammal preview. I `client/index.html` används `og-image.png?v=3` för att tvinga ny cache. Om du byter bild, ändra till `?v=4` och kör build igen.

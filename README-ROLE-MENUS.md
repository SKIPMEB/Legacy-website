# Legacy Portal V4 - Rollmenyer

Roller styrs från Discord-roll-ID i `.env`.

## Prioritet på profilkort
1. Ägare
2. Utvecklare
3. Admin
4. Staff
5. Whitelisted
6. Sökande / icke-whitelist

## Menyregler
- **Ägare** ser allt: whitelist, admin, dev och tickets.
- **Utvecklare** ser allt: whitelist, admin, dev och tickets.
- **Admin** ser adminverktyg, ansökningar, innehåll, annonseringar och staff tickets. Admin ser inte dev-sidor.
- **Staff** ser whitelist-sidor och staff tickets. Staff ser inte ansökningar, innehåll, annonseringar eller dev-sidor.
- **Whitelisted** ser whitelist-sidor och sina egna tickets.
- **Icke whitelist** ser Ansök och Din ansökan, men inga whitelist/admin/dev-sidor.

## .env
```env
OWNER_ROLE_IDS=
OWNER_DISCORD_IDS=
ADMIN_ROLE_IDS=
ADMIN_DISCORD_IDS=
STAFF_ROLE_IDS=
STAFF_DISCORD_IDS=
DISCORD_BUG_TICKET_WEBHOOK_URL=
DISCORD_STAFF_TICKET_WEBHOOK_URL=
DEV_ROLE_IDS=
DEV_DISCORD_IDS=
WHITELIST_ROLE_ID=
WHITELIST_ROLE_IDS=
```

Skapa två Discord-webhooks och lägg deras URL:er i variablerna ovan. Bugg-tickets
skickas till dev-webhooken. Frågor och spelarrapporter skickas till staff/admin-webhooken.

Efter du ändrat roller i Discord: logga ut/in igen på websidan så rollerna hämtas om.

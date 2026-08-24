# Legacy GDPR pre-login acceptans

Denna version ändrar flödet så att användaren får upp ett fönster direkt när hen klickar på **Logga in / Ansök med Discord**.

## Flöde

1. Användaren klickar på Logga in / Ansök med Discord.
2. Portalen öppnar ett GDPR-/villkorsfönster innan Discord.
3. Användaren måste kryssa i:
   - Jag accepterar användarvillkoren.
   - Jag har läst och förstått integritetspolicyn.
4. Portalen sparar ett signerat pre-login-godkännande i en HTTP-only cookie.
5. Användaren skickas vidare till `/auth/discord`.
6. Efter lyckad Discord-login kopplas godkännandet till användarens Discord-ID i databasen.
7. Har användaren redan godkänt samma version behöver rutan inte visas igen.

## Databas

Ny tabell:

```sql
legal_preauth_acceptances
```

Den sparar pre-login-godkännanden med:

- token_hash
- terms_version
- privacy_version
- IP-adress
- user-agent
- accepted_at
- linked_user_id när Discord-login är klar
- linked_discord_id när Discord-login är klar

Den vanliga tabellen `legal_acceptances` används fortfarande för godkännandet som kopplas till Discord-kontot.

## Viktigt

Om du ändrar villkor eller integritetspolicy, höj versionen i `.env`:

```env
LEGAL_TERMS_VERSION=1.1
LEGAL_PRIVACY_VERSION=1.2
```

Då måste användaren godkänna igen nästa gång.

## Installera

```bash
cd /root/legacy
cp -a legacy-portal-v4 legacy-portal-v4-backup-$(date +%F-%H%M)
unzip -o legacy-gdpr-prelogin-discord.zip
rsync -a legacy-gdpr-legal-modal/ legacy-portal-v4/
cd legacy-portal-v4
npm install
npm run build
sudo systemctl restart legacy-portal
sudo systemctl restart nginx
```

## Test

```bash
curl -I https://legacyrp.se
curl -s https://legacyrp.se/api/legal/preauth/status
sudo journalctl -u legacy-portal -n 80 --no-pager
```

Klicka sedan på Logga in på hemsidan. Rutan ska komma före Discord.

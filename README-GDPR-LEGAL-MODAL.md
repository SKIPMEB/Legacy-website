# Legacy GDPR Legal Modal

Denna version lägger till:

- Första-inloggning modal för användarvillkor och integritetspolicy
- Aktivt godkännande med två checkboxar
- Sparar godkännande i SQLite med Discord-ID, user_id, version, IP, user-agent och tidpunkt
- Nya API endpoints:
  - `GET /api/legal/status`
  - `POST /api/legal/accept`
- Uppdaterade `/terms` och `/privacy` som passar Legacy Portal
- Policytexter som listar uppgifter portalen behandlar: Discord, whitelist, tickets, FiveM-kö, rapporter, moderering, säkerhet, cookies och 2FA

## Installera

Ladda upp zippen till `/root/legacy/legacy-gdpr-legal-modal.zip` och kör:

```bash
cd /root/legacy
cp -a legacy-portal-v4 legacy-portal-v4-backup-$(date +%F-%H%M)
unzip -o legacy-gdpr-legal-modal.zip
rsync -a legacy-gdpr-legal-modal/ legacy-portal-v4/
cd legacy-portal-v4
npm install
npm run build
sudo systemctl restart legacy-portal
sudo systemctl restart nginx
```

## Testa

```bash
curl -I https://legacyrp.se
sudo systemctl status legacy-portal --no-pager
journalctl -u legacy-portal -n 80 --no-pager
```

Logga in med en användare. Om användaren inte tidigare har accepterat version 1.0 visas rutan automatiskt.

## Ändra version vid uppdaterade villkor

I `server/index.js`:

```js
const LEGAL_TERMS_VERSION = process.env.LEGAL_TERMS_VERSION || '1.0';
const LEGAL_PRIVACY_VERSION = process.env.LEGAL_PRIVACY_VERSION || '1.0';
```

Du kan sätta i `.env`:

```env
LEGAL_TERMS_VERSION=1.1
LEGAL_PRIVACY_VERSION=1.1
```

När versionen höjs måste alla användare godkänna igen vid nästa inloggning.

## Juridisk notis

Texten är GDPR-anpassad för projektets funktioner men är inte juridisk rådgivning. Låt gärna en jurist kontrollera slutversionen innan publicering.


## Lagringstid tillagd i version 1.1

Integritetspolicyn innehåller nu en tydlig lagringsplan för hur länge olika uppgifter normalt sparas:

- konto/Discord-uppgifter
- whitelist-ansökningar
- tickets/support/rapporter
- serverkö och sessioner
- FiveM-identifierare
- moderering, bans och bevis
- audit logs och säkerhetsloggar
- IP-adresser och tekniska loggar
- 2FA-data för staff
- cookieval och lokala inställningar
- godkännande av villkor/policy
- backuper

Eftersom integritetspolicyn ändrats bör `LEGAL_PRIVACY_VERSION` höjas till `1.1`, så att användarna får upp popupen igen och bekräftar den nya versionen.

# Legacy Portal V4

React + Tailwind + Node/Express portal for a FiveM whitelist server.

## Included

- React + Vite frontend
- Tailwind CSS modern responsive design
- Discord OAuth login
- Role-based navigation
- Whitelist application system
- Admin application review
- Website tickets
  - Questions
  - Bug reports
  - Player reports
  - Admin replies
  - Open/close tickets
- Admin announcements on homepage
- Admin content editor for:
  - Regler
  - Lagbok
  - Kortkommandon
- FiveM player count from `dynamic.json`
- Light/dark/auto theme setting

## Important

Do not upload `.env` to GitHub. Never share Discord bot tokens or client secrets.

## Install

Use Node 22 LTS. Node 24 can break native SQLite packages.

```bash
npm install
```

## Local .env

Copy the example:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
copy .env.example .env
```

Edit `.env`:

```env
PORT=3000
SESSION_SECRET=change_this_to_a_long_random_text
CLIENT_ORIGIN=http://localhost:5173
BASE_URL=http://localhost:3000

DISCORD_CLIENT_ID=your_client_id
DISCORD_CLIENT_SECRET=your_client_secret
DISCORD_CALLBACK_URL=http://localhost:3000/auth/discord/callback

DISCORD_BOT_TOKEN=
DISCORD_GUILD_ID=
WHITELIST_ROLE_ID=
ADMIN_ROLE_IDS=
ADMIN_DISCORD_IDS=your_discord_user_id_for_local_admin

SERVER_STATUS_URL=http://YOUR_SERVER_IP:30120/dynamic.json
SERVER_MAX_PLAYERS=128

```

## Discord Developer Portal

Add this redirect URL for local testing:

```txt
http://localhost:3000/auth/discord/callback
```

For production, use your real domain, for example:

```txt
https://legacyrp.se/auth/discord/callback
```

Then update `.env`:

```env
CLIENT_ORIGIN=https://legacyrp.se
BASE_URL=https://legacyrp.se
DISCORD_CALLBACK_URL=https://legacyrp.se/auth/discord/callback
```

## Run dev mode

This starts backend and React dev server:

```bash
npm run dev
```

Open:

```txt
http://localhost:5173
```

## Build and run production mode

```bash
npm run build
npm start
```

Open:

```txt
http://localhost:3000
```

## Windows PowerShell npm error

If PowerShell blocks npm, use this instead:

```powershell
npm.cmd install
npm.cmd run dev
```

Or use Command Prompt.

## Admin access

For local testing, put your Discord user ID in `.env`:

```env
ADMIN_DISCORD_IDS=123456789012345678
```

You can also use Discord roles:

```env
DISCORD_BOT_TOKEN=your_bot_token
DISCORD_GUILD_ID=your_server_id
ADMIN_ROLE_IDS=role_id_1,role_id_2
WHITELIST_ROLE_ID=your_whitelist_role_id
```

If the bot token is not set, login still works, but role checks from Discord will not work. Admin can still work with `ADMIN_DISCORD_IDS`.

## Gemensam Legacy-bot

`npm start` startar nu både portalen och [`legacy-bot`](./legacy-bot). Under
utveckling startar `npm run dev` webbservern, Vite och samma bot tillsammans.
Använd samma `DISCORD_BOT_TOKEN` och `DISCORD_GUILD_ID` i projektets vanliga
`.env`; en andra Discord-bot behövs inte.

```env
LEGACY_BOT_API_URL=http://127.0.0.1:3190
LEGACY_BOT_API_HOST=127.0.0.1
LEGACY_BOT_API_PORT=3190
LEGACY_BOT_API_SECRET=en_lang_slumpmassig_hemlighet
```

`LEGACY_BOT_API_SECRET` ska vara samma för webb och bot. Om den lämnas tom
använder båda `SESSION_SECRET`. API:t lyssnar endast på localhost som standard.
Portalen skickar whitelistroller, privata meddelanden, bans och guildsynkning
till `legacy-bot`; Discord OAuth ligger kvar i webbservern.

Bot-API:t har rate limiting och nekar externa nätverksadresser som standard.
Behåll `LEGACY_BOT_API_ALLOW_REMOTE=false`. Det tillåter endast den
konfigurerade whitelistrollen och blockerar bans av owner/staff/admin/dev även
om ett felaktigt API-anrop skulle nå boten.

Kör `/setup` som Discord-administratör efter första starten. Botten skapar
automatiskt kategorin **LEGACY BOT** med kanaler för alerts, loggar, driftstatus
och välkomstmeddelanden. Discord-ticketmenyn är borttagen; tickets hanteras bara
på hemsidan.

Botten kontrollerar webb, databas och FiveM via `/api/health`, varnar när något
går ner eller kommer tillbaka, kontrollerar sina Discord-behörigheter och
rollhierarkin samt larmar vid ovanligt många joins, nya konton eller bans.
Gränserna styrs med `ANTI_RAID_JOIN_LIMIT`, `ANTI_RAID_BAN_LIMIT` och
`ANTI_RAID_WINDOW_SECONDS`. `/status` visar en aktuell kontroll direkt i
Discord.

Om hemsidan får problem kan staff/admin köra `/tickets_start`. Botten skapar då
automatiskt kategorin **LEGACY RESERVTICKETS**, en panel med knappar och en
transcript-kanal. När hemsidan fungerar igen kör staff/admin `/tickets_stop`.
Reservläget sparas över omstarter, men är avstängt som standard.

`WELCOME_CHANNEL_ID=1318952155625029742` används för automatiska
välkomstmeddelanden. Staff/admin kan använda `/embed` för att skicka ett
formaterat meddelande till valfri textkanal med rubrik, text, header, footer,
hex-färg, stor bild och miniatyr. Bilder kan laddas upp direkt i kommandot eller
anges som en HTTPS-länk. Alla skickade embeds loggas.

När en admin godkänner en whitelistansökan läggs `WHITELIST_ROLE_ID` direkt på
spelarens Discord-konto; inget muntligt mellansteg används. Botten måste ha
behörigheten **Manage Roles**, och botrollen måste ligga ovanför whitelistrollen
i Discords rollhierarki. Om Discord nekar rolländringen förblir ansökan
oförändrad och admin får ett tydligt felmeddelande.

Efter godkännandet öppnar botten även ett DM till spelaren och skickar
bekräftelsen. Standardtexten kan ersättas med `WHITELIST_ACCEPTED_DM_MESSAGE`.
Om spelaren har stängt av DM behåller spelaren sin whitelistroll och admin får
en leveransvarning i ansökningspanelen.

## Tickets

Tickets are only visible for whitelisted users and admins.

Categories:

- Fråga
- Bugg
- Rapportera spelare

Admins can reply and close/open tickets from the website.

## Database

Database is created automatically in:

```txt
data/legacy-v4.db
```

Reset database:

```bash
npm run db:reset
```

## If sqlite fails on Mac

Delete `node_modules` and reinstall on that machine:

```bash
rm -rf node_modules package-lock.json
npm install
```

Use Node 22 LTS.


## V4 FIX NOTES

- Fixed Express 5 fallback route crash.
- If the browser shows a blank white page, run `npm run build` and check the terminal for React/Vite errors.
- Recommended Node version: 22 LTS.


## Developer-only bug tickets

Bug tickets are separated from normal admin tickets.

Add your developer role ID in `.env`:

```env
DEV_ROLE_IDS=123456789012345678
```

Only users with this Discord role can see the **Dev → Bugg tickets** section and reply to bug reports. Normal admins without the developer role will only see questions and player reports.


## Dev todo

Users with `DEV_ROLE_IDS` can open **Admin → Dev todo**.
They can create developer todos and drag them between:

- To do
- Under utveckling
- Under test
- Klar

Bugg-tickets are still only visible for developers.


## Dev todo claim

I Dev todo kan utvecklare vänsterklicka på ett kort för att ta det. Då syns vem som jobbar på uppgiften. Klickar samma utvecklare igen släpps uppgiften.

## Dev todo claim tags

In **Dev todo**, devs can left-click a card to claim or release it. The card shows a small green tag with the responsible dev's Discord name so the team can quickly see who is handling each task.

Left-click is used instead of right-click because it works better on mobile, laptops, touchpads, and browsers without opening the browser context menu.


## Dev panel v4 update

Den här versionen har fyra dev-sidor:

- **Dev > Bugg tickets**: bugg-tickets är bara för utvecklare.
- **Dev > Dev todo**: kanban, drag & drop, flera tags, akut, edit och vad som är gjort.
- **Dev > Changelog**: skapa interna/publika patch notes.
- **Dev > Dev notes**: interna anteckningar och pinned notes.

Behörighet styrs av `.env`:

```env
DEV_ROLE_IDS=DIN_DEV_ROLE_ID
```

Rekommenderad Node-version: **Node 20 eller Node 22 LTS**. Undvik Node 24 för SQLite-paket.
# FiveM serverkö

Portalen har ett kö- och gate-system som kräver att whitelisted spelare går via
**Whitelist → Serverkö** innan FiveM-servern släpper in dem.

Lägg till följande i portalens `.env`:

```env
FIVEM_CONNECT_URL=fivem://connect/DIN_SERVER_ADRESS:30120
QUEUE_SHARED_SECRET=EN_LÅNG_SLUMPMÄSSIG_HEMLIGHET
QUEUE_MAX_READY=5
QUEUE_STAFF_PRIORITY_BELOW=3
QUEUE_READY_SECONDS=300
QUEUE_RECONNECT_SECONDS=300
QUEUE_INACTIVE_SECONDS=120
QUEUE_ALLOW_SHARED_IP=true
QUEUE_IP_HASH_SECRET=EN_ANNAN_LÅNG_SLUMPMÄSSIG_HEMLIGHET
DISCORD_QUEUE_ALERT_WEBHOOK_URL=https://discord.com/api/webhooks/...
QUEUE_REQUIRE_SERVER_ONLINE=true
```

Installera därefter resursen i [`fivem-queue`](./fivem-queue) på FiveM-servern
och använd samma hemlighet där. Gate-resursen kontrollerar spelarens Discord-ID
under `playerConnecting` och blockerar alla som inte har en giltig köplats.
En väntande eller redo köplats tas bort när spelaren lämnar kösidan eller inte
har varit aktiv där under `QUEUE_INACTIVE_SECONDS`. Spelare som redan varit
ingame behåller fortfarande återanslutningstiden i `QUEUE_RECONNECT_SECONDS`.
Sidan visar en nedräkning och varnar efter 90 sekunders inaktivitet med
standardgränsen 120 sekunder. Samma Discord-konto kan aldrig ha flera platser,
Samma Discord-konto får bara ha en aktiv köplats, även från flera flikar eller
sessioner. Olika Discord-konton från samma hushåll tillåts som standard. Sätt
`QUEUE_ALLOW_SHARED_IP=false` om samma IP-nätverk också ska begränsas till en
aktiv plats. IP-adressen lagras endast som en saltad hash.

`DISCORD_QUEUE_ALERT_WEBHOOK_URL` tar emot varningar om bland annat blockerade
direktanslutningar, dubbla nätverksplatser och köplatser som tas bort för
inaktivitet.

Staff och admin prioriteras i väntelistan när färre än
`QUEUE_STAFF_PRIORITY_BELOW` staff/admin är online ingame. Sätt värdet till `0`
för att stänga av förturen. När bemanningen når gränsen används vanlig
ankomstordning igen.

Portalen använder dessutom säkerhetsheaders, sessionscookies som blir secure i
produktion, origin-kontroll för skrivande anrop och rate limiting för API/auth.
Om en betrodd reverse proxy används kan `TRUST_PROXY=true` sättas.

## Ingame reports

Resursen i [`fivem-reports`](./fivem-reports) kopplar ihop `/report` ingame med
staffpanelen på webben. Svar från webben levereras tillbaka till spelaren ingame.
Använd samma `FIVEM_REPORT_SHARED_SECRET` i portalens `.env` och FiveM-serverns
`server.cfg`.

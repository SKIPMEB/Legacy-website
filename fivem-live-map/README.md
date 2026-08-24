# Legacy live map

Det här FiveM-resourcet skickar livepositioner till Legacy Portal.

Kräver OneSync/serverside entity support för att servern ska kunna läsa
spelarnas ped-positioner.

Portalen tar informationen från:

- `GetPlayers()`
- `GetPlayerPed(source)`
- `GetEntityCoords(ped)`
- `GetEntityHeading(ped)`
- `GetEntityHealth(ped)`
- `GetPlayerPing(source)`
- Discord-ID via `GetPlayerIdentifiers(source)`
- Qbox-data om `qbx_core` körs: citizenid, karaktärsnamn, jobb, jobb-label och duty

Den skickar datan till:

```txt
POST /api/internal/players/snapshot
```

med header:

```txt
X-Report-Secret: samma hemlighet som portalen har i FIVEM_REPORT_SHARED_SECRET
```

## Installera

Kopiera mappen `fivem-live-map` till FiveM-serverns `resources` och lägg detta i
en privat cfg-fil, till exempel `queue.cfg`:

```cfg
set legacy_live_map_api "https://legacyrp.se"
set legacy_live_map_secret "SAMMA_HEMLIGHET_SOM_I_PORTALENS_ENV"
set legacy_live_map_interval "2500"
```

Ladda sedan cfg-filen och resourcet i `server.cfg`:

```cfg
exec queue.cfg
ensure fivem-live-map
```

I portalens `.env` ska samma hemlighet finnas:

```env
FIVEM_REPORT_SHARED_SECRET=SAMMA_HEMLIGHET_SOM_I_SERVER_CFG
```

## Testa

I serverkonsolen:

```txt
refresh
ensure fivem-live-map
legacymaptest
```

Om allt är rätt ska `/api/health` visa `liveMap.connected: true` och livekartan i portalen visa spelarna inom några sekunder. Om servern har 0 spelare är kopplingen ändå rätt när senaste snapshot visas som aktiv.

## Om ni redan kör `fivem-reports`

`fivem-reports` har också live-map snapshot inbyggt. Kör antingen:

- `fivem-reports`, om ni vill ha reports + livekarta i samma resource
- `fivem-live-map`, om ni bara vill ha livekartan separat

Kör inte båda samtidigt om ni vill undvika dubbla snapshot-requests.

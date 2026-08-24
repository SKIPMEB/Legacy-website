# Legacy Portal reports

Kopiera `fivem-reports` till FiveM-serverns `resources`-mapp och lägg till:

```cfg
set legacy_reports_api "https://din-portal.se"
set legacy_reports_secret "SAMMA_HEMLIGHET_SOM_I_PORTALENS_ENV"
set legacy_report_groups "admin,staff,mod"

add_ace group.staff legacy.staff allow
ensure fivem-reports
```

I portalens `.env`:

```env
FIVEM_REPORT_SHARED_SECRET=SAMMA_HEMLIGHET_SOM_I_SERVER_CFG
```

## Spelarkommando

- `/report [meddelande]`
- `/reportui` eller `F7` öppnar reportformuläret

## Staffkommandon

- `/reports`
- `/reportclaim [id]`
- `/reportreply [id] [meddelande]`
- `/reportclose [id]`
- `/reportgoto [id]`
- `/reportbring [id]`

Resursen använder Qbox `HasGroup` för grupperna i `legacy_report_groups` och
Qbox-notiser för nya reports och svar. ACE-rättigheten `legacy.staff` fungerar
också som fallback. `reportgoto` och `reportbring` kräver OneSync.

Resursen skickar även en live-snapshot med Qbox-spelarnas position, jobb, duty,
hälsa och ping till den staff-skyddade livekartan på portalen. En egen GTA-karta
kan anges med `FIVEM_MAP_IMAGE_URL` i portalens `.env`.

## Koppla livekartan

1. `legacy_reports_api` måste vara portalens publika URL, till exempel
   `https://portal.dindomän.se`. Använd inte `localhost` om portalen körs på en
   annan maskin än FiveM-servern.
2. `legacy_reports_secret` i `server.cfg` måste vara exakt samma som
   `FIVEM_REPORT_SHARED_SECRET` i portalens `.env`.
3. Starta resursen efter `qbx_core` med `ensure fivem-reports`.
4. Öppna **Staff/Admin → Livekarta**. Telemetrin kommer automatiskt var tredje
   sekund.

För en riktig kartbakgrund:

```env
FIVEM_MAP_IMAGE_URL=https://din-cdn.se/gta-map.webp
FIVEM_MAP_MIN_X=-4000
FIVEM_MAP_MAX_X=4500
FIVEM_MAP_MIN_Y=-4500
FIVEM_MAP_MAX_Y=8000
```

Koordinatgränserna kan finjusteras så markörerna passar den kartbild ni använder.

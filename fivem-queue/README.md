# Legacy Portal FiveM-kö

Resourcet blockerar direktanslutningar om spelaren inte är `ready` i Legacy
Portals kö.

## Installera

1. Kopiera mappen `fivem-queue` till FiveM-serverns `resources`-mapp.
2. Lägg hemligheten i en separat cfg, exempelvis `queue.cfg`:

```cfg
set legacy_queue_api "http://127.0.0.1:3000"
set legacy_queue_secret "SAMMA_LÅNGA_HEMLIGHET_SOM_I_PORTALENS_ENV"
```

3. Lägg till detta i `server.cfg`:

```cfg
exec queue.cfg
ensure fivem-queue
```

`legacy_queue_api` måste kunna nås från FiveM-servern. Kör portalen på samma
maskin är `http://127.0.0.1:3000` bäst.

Hemligheten måste vara identisk med `QUEUE_SHARED_SECRET` i portalens `.env`.

Om Qbox interna kö är aktiv bör den stängas av så inte två köer krockar:

```cfg
set qbx:enableQueue "false"
```

## Testa från FXServer-konsolen

```txt
legacyqueuetest
```

Förväntat svar är att portalen svarar men nekar dummy-kontot:

```txt
[legacy-queue] Portal svarade. allowed=false error=Gå med i serverkön via portalen först.
```

## Screen

Om servern kör i screen kan resourcet laddas utan full restart:

```bash
screen -S <screen-session> -p 0 -X stuff $'exec queue.cfg\r'
screen -S <screen-session> -p 0 -X stuff $'refresh\r'
screen -S <screen-session> -p 0 -X stuff $'ensure fivem-queue\r'
```

Full serverrestart rekommenderas efter att `server.cfg` ändrats så Qbox
interna queue-setting säkert laddas från start.

# Role Profile Cards

The sidebar profile card now changes style depending on the user's Discord role.

## Add role IDs in `.env`

```env
OWNER_ROLE_IDS=
OWNER_DISCORD_IDS=
ADMIN_ROLE_IDS=
ADMIN_DISCORD_IDS=
DEV_ROLE_IDS=
DEV_DISCORD_IDS=
STAFF_ROLE_IDS=
STAFF_DISCORD_IDS=
WHITELIST_ROLE_ID=
WHITELIST_ROLE_IDS=
```

You can use comma separated values:

```env
OWNER_ROLE_IDS=123,456
DEV_ROLE_IDS=789
```

## Role priority

The first matching role wins:

```txt
Ägare -> Admin -> Utvecklare -> Staff -> Whitelisted -> Sökande
```

## Color

The base color is `#7197c4`, with neon shades for each role.


## Fix i denna version

Roll-visningen är ändrad så en användare med bara `DEV_ROLE_IDS` visas som **UTVECKLARE** och inte **ADMIN**. Gamla sparade admin-värden i databasen ska inte längre vinna över dev-rollen i profilkortet.

Efter uppdatering: logga ut och logga in igen så Discord-rollerna hämtas om.

# Legacy Portal V4 - Dev panel

Tillagt i denna version:

- Dev > Bugg tickets: buggrapporter visas bara för devs med `DEV_ROLE_IDS`.
- Dev > Dev todo: kanban med To do, Under utveckling, Under test och Klar.
- Dev > Changelog: devs kan skapa, editera och ta bort patch notes. Varje changelog kan markeras som publik eller intern.
- Dev > Dev notes: interna anteckningar för devs med pinned notes.

Sätt detta i `.env`:

```env
DEV_ROLE_IDS=DIN_DEV_ROLE_ID
```

Starta:

```bash
npm install
npm run dev
```

Production:

```bash
npm run build
npm start
```

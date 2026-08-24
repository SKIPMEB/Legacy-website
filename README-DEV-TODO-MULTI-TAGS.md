# Dev todo multi-tags

Ändring:

- Flera utvecklare kan nu ta samma todo.
- Vänsterklick på ett todo-kort lägger till eller tar bort din egen Discord-tagg.
- Kortet visar bara små taggar, till exempel `@melvin`, `@dev2`.
- Gammal `assigned_to` migreras automatiskt till nya tabellen `dev_task_assignees` när servern startar.

Starta som vanligt:

```bash
npm install
npm run dev
```

För produktion:

```bash
npm run build
npm start
```

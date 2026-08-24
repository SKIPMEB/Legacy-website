# Node 24 install fix

This version removes `better-sqlite3` and uses Node built-in `node:sqlite` instead.

That means `npm install` should not need Visual Studio C++ Build Tools for SQLite.

Recommended commands on Windows:

```powershell
cd legacy-portal-v4
Remove-Item -Recurse -Force node_modules -ErrorAction SilentlyContinue
Remove-Item package-lock.json -ErrorAction SilentlyContinue
npm install
npm run dev
```

Node 22 or newer is required. Node 24 works with this version.

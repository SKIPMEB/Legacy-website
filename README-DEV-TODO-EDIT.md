# Dev todo edit update

Added for developer todos:

- Edit button on every todo card.
- Edit title, description, status and priority anytime.
- Mark as `Akut` from the edit panel.
- New field `Vad är gjort?` so devs can write what has been completed.
- Todo cards show only Discord tags for assigned devs.
- Multiple devs can still assign themselves to the same todo by left-clicking the card.
- Existing databases migrate automatically with the new `progress_text` column.

Run:

```bash
npm install
npm run dev
```

Production:

```bash
npm run build
npm start
```

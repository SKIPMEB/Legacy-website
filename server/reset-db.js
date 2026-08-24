import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = path.join(__dirname, '..', 'data', 'legacy-v4.db');

if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
console.log('Database removed. Start the server to recreate it.');

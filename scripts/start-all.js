import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const services = [
  { name: 'portal', entry: path.join(root, 'server', 'index.js') },
  { name: 'legacy-bot', entry: path.join(root, 'legacy-bot', 'index.js') }
];
const children = new Set();
let stopping = false;

function stop(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill('SIGTERM');
  setTimeout(() => process.exit(exitCode), 500).unref();
}

for (const service of services) {
  const child = spawn(process.execPath, [service.entry], {
    cwd: root,
    env: process.env,
    stdio: 'inherit'
  });
  children.add(child);
  child.on('exit', (code, signal) => {
    children.delete(child);
    if (!stopping) {
      console.error(`${service.name} stopped (${signal || code}). Stopping all Legacy services.`);
      stop(code || 1);
    }
  });
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

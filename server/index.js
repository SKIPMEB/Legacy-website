import dotenv from 'dotenv';
import compression from 'compression';
import express from 'express';
import session from 'express-session';
import * as Sentry from '@sentry/node';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual
} from 'crypto';
import { isIP } from 'net';
import { backup as sqliteBackup, DatabaseSync } from 'node:sqlite';
import QRCode from 'qrcode';
import sanitizeHtml from 'sanitize-html';
import { db, databasePath, getPublicUser, safeJson } from './db.js';

dotenv.config();

const sentryDsn = String(process.env.SENTRY_DSN || '').trim();
Sentry.init({
  dsn: sentryDsn || undefined,
  enabled: Boolean(sentryDsn),
  environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
  release: process.env.SENTRY_RELEASE || undefined,
  sendDefaultPii: false,
  tracesSampleRate: Math.max(0, Math.min(1, Number(process.env.SENTRY_TRACES_SAMPLE_RATE || 0.05)))
});
process.on('unhandledRejection', (reason) => {
  Sentry.captureException(reason instanceof Error ? reason : new Error(String(reason)), {
    tags: { source: 'unhandledRejection' }
  });
});
process.on('uncaughtExceptionMonitor', (error) => {
  Sentry.captureException(error, { tags: { source: 'uncaughtException' } });
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET = String(process.env.SESSION_SECRET || '');
if (SESSION_SECRET.length < 32) {
  throw new Error('SESSION_SECRET måste vara minst 32 tecken. Servern startades inte.');
}

// Public domain used by Nginx/Discord.
// For production behind Nginx set:
// BASE_URL=http://legacyrp.se or https://legacyrp.se
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || BASE_URL;
const CALLBACK_URL = process.env.DISCORD_CALLBACK_URL || `${BASE_URL}/auth/discord/callback`;
const FIVEM_SERVER_CONFIG_DIR = path.resolve(process.env.FIVEM_SERVER_CONFIG_DIR || '/root/legacy/server/txData/Qbox_4BF6E5.base');
const FIVEM_DEV_CONFIG_FILE = 'portal-dev-resources.cfg';
const FIVEM_CONFIG_BACKUP_DIR = path.resolve(
  process.env.FIVEM_CONFIG_BACKUP_DIR || path.join(__dirname, '..', 'data', 'fivem-config-backups')
);
fs.mkdirSync(FIVEM_CONFIG_BACKUP_DIR, { recursive: true, mode: 0o700 });
fs.chmodSync(FIVEM_CONFIG_BACKUP_DIR, 0o700);
const COOKIE_SECURE = process.env.COOKIE_SECURE
  ? ['1', 'true', 'yes'].includes(String(process.env.COOKIE_SECURE).toLowerCase())
  : BASE_URL.startsWith('https://');
const SESSION_COOKIE_DOMAIN = String(process.env.SESSION_COOKIE_DOMAIN || '').trim();
const SESSION_COOKIE_NAME = String(process.env.SESSION_COOKIE_NAME || 'legacy.sid').trim() || 'legacy.sid';
const SESSION_IDLE_TIMEOUT_MS = Math.max(
  60_000,
  Number(process.env.SESSION_IDLE_TIMEOUT_MS || 15 * 60_000)
);

const LEGAL_TERMS_VERSION = process.env.LEGAL_TERMS_VERSION || '2.0';
const LEGAL_PRIVACY_VERSION = process.env.LEGAL_PRIVACY_VERSION || '2.0';
const LEGAL_PREAUTH_COOKIE = 'legacy_legal_preauth';
const LEGAL_PREAUTH_COOKIE_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 365;
const GITEA_BASE_URL = String(process.env.GITEA_BASE_URL || '').replace(/\/+$/, '');
const GITEA_PUBLIC_URL = String(process.env.GITEA_PUBLIC_URL || process.env.GITEA_BASE_URL || '').replace(/\/+$/, '');
const GITEA_OWNER = String(process.env.GITEA_OWNER || '').trim();
const GITEA_REPO = String(process.env.GITEA_REPO || '').trim();
const GITEA_DEFAULT_BRANCH = String(process.env.GITEA_DEFAULT_BRANCH || 'main').trim() || 'main';
const GITEA_WEBHOOK_URL = String(process.env.GITEA_WEBHOOK_URL || '').trim();
const DEV_INSTALLER_SOURCE_ZIP = process.env.DEV_INSTALLER_SOURCE_ZIP
  ? path.resolve(process.env.DEV_INSTALLER_SOURCE_ZIP)
  : path.join(__dirname, '..', 'data', 'dev-installer', 'fivem_git_deploy_installer.zip');
const DEV_INSTALLER_PACKAGE_DIR = process.env.DEV_INSTALLER_PACKAGE_DIR
  ? path.resolve(process.env.DEV_INSTALLER_PACKAGE_DIR)
  : path.join(__dirname, '..', 'data', 'dev-installer', 'packages');
const DEV_INSTALLER_SOURCE_META_FILE = path.join(path.dirname(DEV_INSTALLER_SOURCE_ZIP), 'source-metadata.json');
const DEV_INSTALLER_FALLBACK_BUILD_VERSION = 'v2026.07.22.1';
const GITEA_SQLITE_PATH = process.env.GITEA_SQLITE_PATH
  ? path.resolve(process.env.GITEA_SQLITE_PATH)
  : '/opt/gitea/gitea/gitea.db';
const GITEA_AVATAR_DIR = process.env.GITEA_AVATAR_DIR
  ? path.resolve(process.env.GITEA_AVATAR_DIR)
  : '/opt/gitea/gitea/avatars';

function cleanInstallerVersion(value) {
  return String(value || '')
    .trim()
    .replace(/[^A-Za-z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

function installerVersionOnly(value) {
  const groups = String(value || '').match(/\d+/g);
  if (!groups?.length) return '';
  return `v${groups.slice(0, 6).join('.')}`.slice(0, 80);
}

function defaultInstallerUploadVersion(date = new Date()) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  const hour = String(date.getUTCHours()).padStart(2, '0');
  const minute = String(date.getUTCMinutes()).padStart(2, '0');
  return `v${year}.${month}.${day}.${hour}${minute}`;
}

function readDevInstallerSourceMetadata() {
  try {
    return JSON.parse(fs.readFileSync(DEV_INSTALLER_SOURCE_META_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function fileSha256(filePath) {
  return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function currentDevInstallerBuildVersion() {
  const meta = readDevInstallerSourceMetadata();
  const version = installerVersionOnly(meta.version);
  if (version) return version;
  return DEV_INSTALLER_FALLBACK_BUILD_VERSION;
}

function devInstallerSourceInfo() {
  const exists = fs.existsSync(DEV_INSTALLER_SOURCE_ZIP);
  const meta = readDevInstallerSourceMetadata();
  const stat = exists ? fs.statSync(DEV_INSTALLER_SOURCE_ZIP) : null;
  return {
    ready: exists,
    version: currentDevInstallerBuildVersion(),
    filename: meta.filename || path.basename(DEV_INSTALLER_SOURCE_ZIP),
    size: Number(meta.size || stat?.size || 0),
    sha256: meta.sha256 || '',
    uploadedAt: meta.uploadedAt || (stat ? stat.mtime.toISOString() : null),
    uploadedBy: meta.uploadedBy || '',
    notes: meta.notes || ''
  };
}

function readSecretValue(value, filePath) {
  const direct = String(value || '').trim();
  if (direct) return direct;
  const resolvedPath = String(filePath || '').trim();
  if (!resolvedPath) return '';
  try {
    return fs.readFileSync(resolvedPath, 'utf8').trim();
  } catch {
    return '';
  }
}

function giteaToken() {
  return readSecretValue(process.env.GITEA_TOKEN, process.env.GITEA_TOKEN_FILE);
}

const ntfyAlertCooldowns = new Map();

function ntfyAlertEndpoint() {
  const explicitUrl = String(process.env.NTFY_ALERT_URL || process.env.NTFY_TOPIC_URL || '').trim();
  if (explicitUrl) return explicitUrl;
  const topic = readSecretValue(process.env.NTFY_ALERT_TOPIC || process.env.NTFY_TOPIC, process.env.NTFY_ALERT_TOPIC_FILE || process.env.NTFY_TOPIC_FILE);
  if (!topic) return '';
  const server = String(process.env.NTFY_SERVER || process.env.NTFY_ALERT_SERVER || 'https://ntfy.sh').trim().replace(/\/+$/, '');
  return `${server}/${encodeURIComponent(topic)}`;
}

function ntfyAlertHeaders(title, options = {}) {
  const headers = {
    'Content-Type': 'text/plain; charset=utf-8',
    Title: String(options.title || `Legacy: ${title || 'Kritisk händelse'}`).slice(0, 120),
    Priority: String(process.env.NTFY_ALERT_PRIORITY || 'urgent'),
    Tags: String(process.env.NTFY_ALERT_TAGS || 'rotating_light,warning')
  };
  const token = readSecretValue(process.env.NTFY_TOKEN || process.env.NTFY_ALERT_TOKEN, process.env.NTFY_TOKEN_FILE || process.env.NTFY_ALERT_TOKEN_FILE);
  if (token) {
    headers.Authorization = token.toLowerCase().startsWith('bearer ') ? token : `Bearer ${token}`;
  } else if (process.env.NTFY_USERNAME && process.env.NTFY_PASSWORD) {
    headers.Authorization = `Basic ${Buffer.from(`${process.env.NTFY_USERNAME}:${process.env.NTFY_PASSWORD}`).toString('base64')}`;
  }
  const clickUrl = String(process.env.NTFY_ALERT_CLICK_URL || process.env.PUBLIC_BASE_URL || '').trim();
  if (clickUrl) headers.Click = clickUrl;
  return headers;
}

async function sendNtfyCriticalAlert(title, description, options = {}) {
  const endpoint = ntfyAlertEndpoint();
  if (!endpoint) return { sent: false, reason: 'NTFY_ALERT_TOPIC eller NTFY_ALERT_URL saknas' };
  const cooldownKey = String(options.cooldownKey || title || 'critical').trim().toLowerCase();
  const cooldownMs = Math.max(60_000, Number(process.env.NTFY_ALERT_COOLDOWN_MS || 10 * 60_000));
  const now = Date.now();
  const cooldownUntil = ntfyAlertCooldowns.get(cooldownKey) || 0;
  if (cooldownUntil > now) return { sent: false, suppressed: true };
  ntfyAlertCooldowns.set(cooldownKey, now + cooldownMs);

  const message = [
    String(description || '').trim(),
    '',
    `Tid: ${new Date().toISOString()}`
  ].filter(Boolean).join('\n').slice(0, 3500) || 'Kritisk händelse i Legacy-systemet.';

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: ntfyAlertHeaders(title, options),
      body: message,
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`ntfy alert failed (${response.status})${detail ? `: ${detail.slice(0, 300)}` : ''}`);
    }
    return { sent: true };
  } catch (error) {
    ntfyAlertCooldowns.delete(cooldownKey);
    throw error;
  }
}

function giteaAdminToken() {
  return readSecretValue(process.env.GITEA_ADMIN_TOKEN, process.env.GITEA_ADMIN_TOKEN_FILE);
}

function giteaWebhookSecret() {
  return readSecretValue(process.env.GITEA_WEBHOOK_SECRET, process.env.GITEA_WEBHOOK_SECRET_FILE);
}

function giteaConfigured() {
  return Boolean(GITEA_BASE_URL && GITEA_OWNER && GITEA_REPO && giteaToken());
}

function installerEncryptionKey() {
  const source = String(process.env.TWO_FACTOR_ENCRYPTION_KEY || process.env.SESSION_SECRET || '');
  if (!source) throw new Error('TWO_FACTOR_ENCRYPTION_KEY eller SESSION_SECRET måste konfigureras');
  return scryptSync(source, 'legacy-dev-installer-v1', 32);
}

function encryptInstallerSecret(secret) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', installerEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(secret || ''), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64url')).join('.');
}

function decryptInstallerSecret(value) {
  const [ivValue, tagValue, encryptedValue] = String(value || '').split('.');
  if (!ivValue || !tagValue || !encryptedValue) return '';
  const decipher = createDecipheriv('aes-256-gcm', installerEncryptionKey(), Buffer.from(ivValue, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagValue, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedValue, 'base64url')),
    decipher.final()
  ]).toString('utf8');
}

function parseCookies(cookieHeader = '') {
  const cookies = new Map();
  for (const part of String(cookieHeader || '').split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!name) continue;
    try {
      cookies.set(name, decodeURIComponent(value));
    } catch {
      cookies.set(name, value);
    }
  }
  return cookies;
}

function base64UrlJson(value) {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function signLegalValue(value) {
  return createHmac('sha256', SESSION_SECRET).update(String(value)).digest('base64url');
}

function safeEqualString(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  return left.length === right.length && timingSafeEqual(left, right);
}

function hashLegalCookieValue(value) {
  return createHash('sha256').update(String(value || '')).digest('hex');
}

function createLegalPreauthCookieValue(payload) {
  const body = base64UrlJson(payload);
  return `${body}.${signLegalValue(body)}`;
}

function readLegalPreauth(req) {
  const raw = parseCookies(req.headers.cookie || '').get(LEGAL_PREAUTH_COOKIE);
  if (!raw || !raw.includes('.')) return null;
  const [body, signature] = raw.split('.', 2);
  if (!body || !signature || !safeEqualString(signature, signLegalValue(body))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (payload.termsVersion !== LEGAL_TERMS_VERSION) return null;
    if (payload.privacyVersion !== LEGAL_PRIVACY_VERSION) return null;
    if (Number(payload.expiresAt || 0) <= Date.now()) return null;
    if (!payload.acceptedTerms || !payload.acknowledgedPrivacy) return null;
    return { raw, payload, tokenHash: hashLegalCookieValue(raw) };
  } catch {
    return null;
  }
}

function setLegalPreauthCookie(res, cookieValue) {
  res.cookie(LEGAL_PREAUTH_COOKIE, cookieValue, {
    httpOnly: true,
    sameSite: 'lax',
    secure: COOKIE_SECURE,
    maxAge: LEGAL_PREAUTH_COOKIE_MAX_AGE_MS,
    path: '/'
  });
}

function createLegalPreauth(req, res) {
  const payload = {
    acceptedTerms: true,
    acknowledgedPrivacy: true,
    termsVersion: LEGAL_TERMS_VERSION,
    privacyVersion: LEGAL_PRIVACY_VERSION,
    acceptedAt: new Date().toISOString(),
    expiresAt: Date.now() + LEGAL_PREAUTH_COOKIE_MAX_AGE_MS,
    nonce: randomBytes(16).toString('hex')
  };
  const cookieValue = createLegalPreauthCookieValue(payload);
  setLegalPreauthCookie(res, cookieValue);
  const tokenHash = hashLegalCookieValue(cookieValue);
  db.prepare(`
    INSERT INTO legal_preauth_acceptances (
      token_hash,
      terms_version,
      privacy_version,
      accepted_terms,
      acknowledged_privacy,
      ip_address,
      user_agent
    ) VALUES (?, ?, ?, 1, 1, ?, ?)
    ON CONFLICT(token_hash) DO UPDATE SET
      ip_address = excluded.ip_address,
      user_agent = excluded.user_agent
  `).run(
    tokenHash,
    LEGAL_TERMS_VERSION,
    LEGAL_PRIVACY_VERSION,
    req.ip || '',
    String(req.get('user-agent') || '').slice(0, 1000)
  );
  return { cookieValue, tokenHash, payload };
}

function saveLegalAcceptanceForUser(user, req, source = 'post_login') {
  if (!user?.id || !user?.discord_id) return null;
  const existing = getLegalAcceptance(user.id);
  if (existing) return existing;
  db.prepare(`
    INSERT INTO legal_acceptances (
      user_id,
      discord_id,
      terms_version,
      privacy_version,
      accepted_terms,
      acknowledged_privacy,
      ip_address,
      user_agent
    ) VALUES (?, ?, ?, ?, 1, 1, ?, ?)
  `).run(
    user.id,
    user.discord_id,
    LEGAL_TERMS_VERSION,
    LEGAL_PRIVACY_VERSION,
    req.ip || '',
    `${String(req.get('user-agent') || '').slice(0, 920)}${source ? `; source=${source}` : ''}`.slice(0, 1000)
  );
  return getLegalAcceptance(user.id);
}

function originVariants(value) {
  const variants = new Set();
  try {
    const url = new URL(String(value));
    variants.add(url.origin);
    if (url.hostname.startsWith('www.')) {
      url.hostname = url.hostname.slice(4);
      variants.add(url.origin);
    } else if (!url.hostname.match(/^\d+\.\d+\.\d+\.\d+$/) && url.hostname !== 'localhost') {
      url.hostname = `www.${url.hostname}`;
      variants.add(url.origin);
    }
  } catch {}
  return variants;
}

const ALLOWED_ORIGINS = new Set([
  ...originVariants(CLIENT_ORIGIN),
  ...originVariants(BASE_URL),
  ...String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
]);

app.use(compression({ threshold: 1024 }));
const DISCORD_API_BASE_URL = process.env.DISCORD_API_BASE_URL || 'https://discord.com/api/v10';
const PORTAL_UPDATE_CHANNEL_ID = process.env.PORTAL_UPDATE_CHANNEL_ID || '1318952518310694942';
const PORTAL_ANNOUNCEMENT_CHANNEL_ID = process.env.PORTAL_ANNOUNCEMENT_CHANNEL_ID || '1318951853693603860';
const SYSTEM_ALERT_CHANNEL_ID = process.env.SYSTEM_ALERT_CHANNEL_ID || '1523451842170847393';
const DISCORD_SYSTEM_ALERT_WEBHOOK_URL = String(
  process.env.DISCORD_SYSTEM_ALERT_WEBHOOK_URL || process.env.DISCORD_BOT_DOWN_WEBHOOK_URL || ''
).trim();

app.disable('x-powered-by');
app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : false);

const rateLimitBuckets = new Map();
const actorRateLimitBuckets = new Map();

function rateLimit({ windowMs, max, prefix }) {
  return (req, res, next) => {
    const now = Date.now();
    const key = `${prefix}:${req.ip}`;
    let bucket = rateLimitBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      rateLimitBuckets.set(key, bucket);
    }
    bucket.count += 1;
    res.set('RateLimit-Limit', String(max));
    res.set('RateLimit-Remaining', String(Math.max(0, max - bucket.count)));
    res.set('RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));
    if (bucket.count > max) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({ error: 'För många förfrågningar. Försök igen om en stund.', retryAfter });
    }
    next();
  };
}

function actorRateLimit({ windowMs, max, prefix }) {
  return (req, res, next) => {
    const actor = req.session?.userId ? `user:${req.session.userId}` : `ip:${req.ip}`;
    const key = `${prefix}:${actor}`;
    const now = Date.now();
    let bucket = actorRateLimitBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      actorRateLimitBuckets.set(key, bucket);
    }
    bucket.count += 1;
    res.set('RateLimit-Limit', String(max));
    res.set('RateLimit-Remaining', String(Math.max(0, max - bucket.count)));
    res.set('RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));
    if (bucket.count > max) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({
        error: `För många känsliga åtgärder. Försök igen om ${retryAfter} sekunder.`,
        retryAfter
      });
    }
    next();
  };
}

setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of rateLimitBuckets) {
    if (bucket.resetAt <= now) rateLimitBuckets.delete(key);
  }
  for (const [key, bucket] of actorRateLimitBuckets) {
    if (bucket.resetAt <= now) actorRateLimitBuckets.delete(key);
  }
}, 60_000).unref();

class BetterSqliteSessionStore extends session.Store {
  constructor(database) {
    super();
    this.db = database;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        sid TEXT PRIMARY KEY,
        sess TEXT NOT NULL,
        expired_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL DEFAULT 0,
        last_seen_at INTEGER NOT NULL DEFAULT 0,
        ip_address TEXT NOT NULL DEFAULT '',
        user_agent TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_expired_at ON sessions (expired_at);
      DELETE FROM sessions WHERE expired_at <= ${Date.now()};
    `);
    for (const migration of [
      'ALTER TABLE sessions ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0',
      'ALTER TABLE sessions ADD COLUMN last_seen_at INTEGER NOT NULL DEFAULT 0',
      'ALTER TABLE sessions ADD COLUMN ip_address TEXT NOT NULL DEFAULT \'\'',
      'ALTER TABLE sessions ADD COLUMN user_agent TEXT NOT NULL DEFAULT \'\''
    ]) {
      try {
        this.db.prepare(migration).run();
      } catch (error) {
        if (!String(error.message || '').includes('duplicate column name')) throw error;
      }
    }
    this.db.prepare(`
      UPDATE sessions
      SET created_at = CASE WHEN created_at = 0 THEN ? ELSE created_at END,
          last_seen_at = CASE WHEN last_seen_at = 0 THEN ? ELSE last_seen_at END
    `).run(Date.now(), Date.now());
  }

  get(sid, callback) {
    try {
      const row = this.db.prepare('SELECT sess, expired_at, last_seen_at FROM sessions WHERE sid = ?').get(sid);
      if (!row) return callback(null, null);
      if (row.expired_at <= Date.now() || (Number(row.last_seen_at || 0) > 0 && Number(row.last_seen_at) + SESSION_IDLE_TIMEOUT_MS <= Date.now())) {
        this.destroy(sid, () => callback(null, null));
        return;
      }
      callback(null, JSON.parse(row.sess));
    } catch (error) {
      callback(error);
    }
  }

  set(sid, sess, callback = () => {}) {
    try {
      const maxAge = sess?.cookie?.originalMaxAge || SESSION_IDLE_TIMEOUT_MS;
      const expiredAt = Date.now() + maxAge;
      const now = Date.now();
      this.db.prepare(`
        INSERT INTO sessions (sid, sess, expired_at, created_at, last_seen_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(sid) DO UPDATE SET
          sess = excluded.sess,
          expired_at = excluded.expired_at,
          last_seen_at = excluded.last_seen_at
      `).run(sid, JSON.stringify(sess), expiredAt, now, now);
      callback(null);
    } catch (error) {
      callback(error);
    }
  }

  destroy(sid, callback = () => {}) {
    try {
      this.db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
      callback(null);
    } catch (error) {
      callback(error);
    }
  }

  touch(sid, sess, callback = () => {}) {
    try {
      const maxAge = sess?.cookie?.originalMaxAge || SESSION_IDLE_TIMEOUT_MS;
      this.db.prepare('UPDATE sessions SET expired_at = ?, last_seen_at = ? WHERE sid = ?').run(Date.now() + maxAge, Date.now(), sid);
      callback(null);
    } catch (error) {
      callback(error);
    }
  }
}

app.use((req, res, next) => {
  let sentryConnectOrigin = '';
  try {
    const browserSentryDsn = String(process.env.VITE_SENTRY_DSN || sentryDsn);
    sentryConnectOrigin = browserSentryDsn ? new URL(browserSentryDsn).origin : '';
  } catch {}
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Content-Security-Policy': [
      "default-src 'self'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "object-src 'none'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https:",
      `connect-src 'self'${sentryConnectOrigin ? ` ${sentryConnectOrigin}` : ''}`
    ].join('; ')
  });
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});

app.use((req, res, next) => {
  if (req.method === 'TRACE' || req.method === 'CONNECT') {
    res.set('Allow', 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS');
    return res.status(405).send('HTTP-metoden är inte tillåten.');
  }
  next();
});

function normalizeIpAddress(value) {
  const address = String(value || '').trim();
  return address.startsWith('::ffff:') && isIP(address.slice(7)) === 4
    ? address.slice(7)
    : address;
}

app.use((req, res, next) => {
  // Internal FiveM/bot integrations use separate authentication and must not
  // be disabled by a website IP ban.
  if (req.path.startsWith('/api/internal/')) return next();
  const ipAddress = normalizeIpAddress(req.ip);
  if (!ipAddress || !isIP(ipAddress)) return next();
  const banned = db.prepare(`
    SELECT id, reason, created_at
    FROM ip_bans
    WHERE ip_address = ? AND revoked_at IS NULL
    ORDER BY created_at DESC
    LIMIT 1
  `).get(ipAddress);
  if (!banned) return next();
  res.status(403);
  if (req.path.startsWith('/api/')) {
    return res.json({ error: 'Din IP-adress är blockerad från Legacy Portal.' });
  }
  return res.send('Din IP-adress är blockerad från Legacy Portal.');
});

app.post(
  '/api/integrations/gitea/webhook',
  express.raw({ type: '*/*', limit: '2mb' }),
  handleGiteaWebhook
);

app.use(express.json({ limit: '8mb', strict: true }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use('/auth', rateLimit({ windowMs: 15 * 60_000, max: 30, prefix: 'auth' }));
app.use('/api', rateLimit({ windowMs: 60_000, max: 300, prefix: 'api' }));
app.use((req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (!origin) return next();
  if (!ALLOWED_ORIGINS.has(origin)) {
    return res.status(403).json({ error: 'Otillåten begäran från en annan webbplats.' });
  }
  next();
});
app.use('/api', (req, res, next) => {
  const publicResource = req.method === 'GET' && (
    req.path === '/home'
    || req.path === '/announcements'
    || req.path.startsWith('/pages/')
    || req.path.startsWith('/announcement-media/')
  );
  res.set(
    'Cache-Control',
    publicResource
      ? 'public, max-age=15, stale-while-revalidate=45'
      : 'no-store'
  );
  next();
});
app.use((req, res, next) => {
  if (SESSION_COOKIE_NAME !== 'connect.sid' && String(req.headers.cookie || '').includes('connect.sid=')) {
    res.clearCookie('connect.sid', { path: '/' });
    if (SESSION_COOKIE_DOMAIN) res.clearCookie('connect.sid', { path: '/', domain: SESSION_COOKIE_DOMAIN });
  }
  next();
});
app.use(
  session({
    name: SESSION_COOKIE_NAME,
    store: new BetterSqliteSessionStore(db),
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      // Must be false while running on http://. Set COOKIE_SECURE=true after HTTPS is enabled.
      secure: COOKIE_SECURE,
      ...(SESSION_COOKIE_DOMAIN ? { domain: SESSION_COOKIE_DOMAIN } : {}),
      maxAge: SESSION_IDLE_TIMEOUT_MS
    }
  })
);

app.use((req, _res, next) => {
  if (req.session) {
    req.session.cookie.maxAge = SESSION_IDLE_TIMEOUT_MS;
  }
  next();
});

setInterval(() => {
  try {
    db.prepare('DELETE FROM sessions WHERE expired_at <= ?').run(Date.now());
  } catch (error) {
    console.error('Kunde inte rensa utgångna sessioner:', error.message);
  }
}, 60 * 60_000).unref();

const webPresenceWrites = new Map();
const sessionPresenceWrites = new Map();
app.use((req, _res, next) => {
  const userId = Number(req.session?.userId);
  if (!Number.isInteger(userId) || userId < 1) return next();
  const now = Date.now();
  if (now - Number(webPresenceWrites.get(userId) || 0) >= 60_000) {
    webPresenceWrites.set(userId, now);
    db.prepare('UPDATE users SET last_web_seen_at = CURRENT_TIMESTAMP WHERE id = ?').run(userId);
  }
  if (req.sessionID && now - Number(sessionPresenceWrites.get(req.sessionID) || 0) >= 60_000) {
    sessionPresenceWrites.set(req.sessionID, now);
    db.prepare(`
      UPDATE sessions
      SET last_seen_at = ?, ip_address = ?, user_agent = ?
      WHERE sid = ?
    `).run(
      now,
      normalizeIpAddress(req.ip).slice(0, 64),
      String(req.get('user-agent') || '').slice(0, 300),
      req.sessionID
    );
  }
  next();
});

function createStaffNotification(type, title, body, href, audience = 'staff') {
  db.prepare(`
    INSERT INTO staff_notifications (type, audience, title, body, href)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    String(type || 'info').slice(0, 40),
    ['staff', 'admin', 'dev'].includes(audience) ? audience : 'staff',
    String(title || 'Ny notis').slice(0, 160),
    String(body || '').slice(0, 500),
    String(href || '').slice(0, 300)
  );
}

function writeAuditLog(user, action, targetType, targetId, summary, metadata = {}) {
  if (!user) return;
  db.prepare(`
    INSERT INTO audit_logs (
      actor_id, actor_discord_id, actor_name, action,
      target_type, target_id, summary, metadata_json
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    user.id,
    user.discord_id || '',
    user.global_name || user.username || 'Okänd staff',
    String(action || '').slice(0, 100),
    String(targetType || '').slice(0, 80),
    String(targetId || '').slice(0, 100),
    String(summary || '').slice(0, 500),
    JSON.stringify(metadata)
  );
}

function auditMetadata(body) {
  if (!body || typeof body !== 'object') return {};
  const allowed = ['status', 'kind', 'userId', 'title', 'reason', 'changeSummary', 'file', 'ipAddress', 'pinned', 'isPublished'];
  return Object.fromEntries(allowed
    .filter((key) => body[key] !== undefined)
    .map((key) => [key, String(body[key]).slice(0, key === 'reason' ? 300 : 120)]));
}

app.use('/api', (req, res, next) => {
  const mutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
  const tracked = /^\/(staff|admin|dev)(?:\/|$)/.test(req.path)
    || /^\/tickets\/[^/]+\/(messages|status)$/.test(req.path);
  const ignored = req.path === '/staff/action-confirmations'
    || req.path.startsWith('/staff/notifications');
  if (!mutation || !tracked || ignored) return next();
  res.on('finish', () => {
    if (res.statusCode < 200 || res.statusCode >= 300 || !req.session?.userId) return;
    try {
      const actor = req.currentUser || db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
      const segments = req.path.split('/').filter(Boolean);
      const targetType = segments[1] || segments[0] || 'portal';
      const targetId = segments.findLast((segment) => /^\d+$/.test(segment)) || segments.at(-1) || '';
      writeAuditLog(
        actor,
        `${req.method} ${req.path}`,
        targetType,
        targetId,
        `${req.method} ${req.path}`,
        auditMetadata(req.body)
      );
    } catch (error) {
      console.error('Could not write audit log:', error);
    }
  });
  next();
});

function isMaintenanceEnabled() {
  return db.prepare(`
    SELECT value FROM portal_settings WHERE key = 'maintenance_mode'
  `).get()?.value === 'true';
}

const BOT_CONFIG_SETTING_KEY = 'discord_bot_config';
const PORTAL_OWNER_CONFIG_SETTING_KEY = 'portal_owner_config';
const PORTAL_ACCESS_LEVELS = ['open', 'whitelist', 'staff', 'admin', 'dev', 'owner'];
const PORTAL_PAGE_DEFINITIONS = Object.freeze([
  { key: 'admin-dashboard', label: 'Administrationspanel', path: '/admin', group: 'Administration', defaultRole: 'staff' },
  { key: 'staff-search', label: 'Global sökning', path: '/admin/search', group: 'Personal', defaultRole: 'staff' },
  { key: 'player-reports-live', label: 'Spelrapporter live', path: '/admin/reports', group: 'Personal', defaultRole: 'staff' },
  { key: 'support-questions', label: 'Supportfrågor', path: '/admin/tickets/questions', group: 'Personal', defaultRole: 'staff' },
  { key: 'player-reports', label: 'Spelarrapporter', path: '/admin/tickets/reports', group: 'Personal', defaultRole: 'staff' },
  { key: 'staff-tickets', label: 'Alla staffärenden', path: '/admin/tickets', group: 'Personal', defaultRole: 'staff' },
  { key: 'appeals', label: 'Överklaganden', path: '/admin/appeals', group: 'Personal', defaultRole: 'staff' },
  { key: 'warnings', label: 'Varningar & strikes', path: '/admin/warnings', group: 'Personal', defaultRole: 'staff' },
  { key: 'staff-notes', label: 'Personalanteckningar', path: '/admin/staff-notes', group: 'Personal', defaultRole: 'staff' },
  { key: 'application-history', label: 'Ansökningshistorik', path: '/admin/application-history', group: 'Personal', defaultRole: 'staff' },
  { key: 'two-factor', label: 'Tvåfaktor', path: '/admin/two-factor', group: 'Säkerhet', defaultRole: 'staff' },
  { key: 'applications', label: 'Ansökningar', path: '/admin/applications', group: 'Administration', defaultRole: 'admin' },
  { key: 'closed-tickets', label: 'Stängda ärenden', path: '/admin/closed-tickets', group: 'Administration', defaultRole: 'admin' },
  { key: 'ban-reviews', label: 'Ban review', path: '/admin/ban-reviews', group: 'Administration', defaultRole: 'admin' },
  { key: 'content', label: 'Innehåll', path: '/admin/content', group: 'Administration', defaultRole: 'admin' },
  { key: 'announcements', label: 'Annonseringar', path: '/admin/announcements', group: 'Administration', defaultRole: 'admin' },
  { key: 'staff-activity', label: 'Personallogg', path: '/admin/staff-activity', group: 'Administration', defaultRole: 'admin' },
  { key: 'ip-bans', label: 'IP-blockeringar', path: '/admin/ip-bans', group: 'Säkerhet', defaultRole: 'admin' },
  { key: 'dev-tickets', label: 'Utvecklarärenden', path: '/admin/dev-tickets', group: 'Utveckling', defaultRole: 'dev' },
  { key: 'dev-todo', label: 'Utvecklaruppgifter', path: '/admin/dev-todo', group: 'Utveckling', defaultRole: 'dev' },
  { key: 'system-status', label: 'Systemstatus', path: '/admin/dev-system-status', group: 'Utveckling', defaultRole: 'dev' },
  { key: 'live-map', label: 'Livekarta', path: '/admin/dev-live-map', group: 'Utveckling', defaultRole: 'dev' },
  { key: 'backups', label: 'Databasbackup', path: '/admin/dev-backups', group: 'Utveckling', defaultRole: 'dev' },
  { key: 'dev-gitea', label: 'Gitea dashboard', path: '/admin/dev-gitea', group: 'Utveckling', defaultRole: 'dev' },
  { key: 'dev-installer', label: 'Dev-installer', path: '/admin/dev-installer', group: 'Utveckling', defaultRole: 'dev' },
  { key: 'fivem-configs', label: 'FiveM configs', path: '/admin/dev-fivem-configs', group: 'Utveckling', defaultRole: 'dev' },
  { key: 'dev-changelog', label: 'Ändringslogg', path: '/admin/dev-changelog', group: 'Utveckling', defaultRole: 'dev' },
  { key: 'dev-notes', label: 'Utvecklaranteckningar', path: '/admin/dev-notes', group: 'Utveckling', defaultRole: 'dev' },
  { key: 'dev-sessions', label: 'Aktiva sessioner', path: '/admin/dev-sessions', group: 'Säkerhet', defaultRole: 'dev' },
  { key: 'dev-audit-log', label: 'Auditlogg', path: '/admin/dev-audit-log', group: 'Säkerhet', defaultRole: 'dev' },
  { key: 'maintenance', label: 'Underhållsläge', path: '/admin/maintenance', group: 'Drift', defaultRole: 'dev' },
  { key: 'owner-gitea', label: 'Gitea-devkonton', path: '/admin/owner-gitea', group: 'Owner', defaultRole: 'owner', locked: true },
  { key: 'owner-discord-bot', label: 'Discord-bot config', path: '/admin/owner-discord-bot', group: 'Owner', defaultRole: 'owner', locked: true },
  { key: 'owner-roles', label: 'Roll & behörigheter', path: '/admin/owner-roles', group: 'Owner', defaultRole: 'owner', locked: true },
  { key: 'owner-security', label: 'Owner-säkerhet', path: '/admin/owner-security', group: 'Owner', defaultRole: 'owner', locked: true },
  { key: 'owner-tests', label: 'Testcenter', path: '/admin/owner-tests', group: 'Owner', defaultRole: 'owner', locked: true },
  { key: 'owner-portal-settings', label: 'Portalinställningar', path: '/admin/owner-portal-settings', group: 'Owner', defaultRole: 'owner', locked: true }
]);
const DEFAULT_PORTAL_OWNER_CONFIG = Object.freeze({
  general: {
    portalName: 'Legacy Roleplay Portal',
    portalSubtitle: 'Roleplay Portal',
    supportNotice: 'Skapa en ticket om du behöver hjälp.',
    maintenanceMessage: 'Portalen är i underhållsläge. Försök igen senare.'
  },
  security: {
    hideLockedMenuItems: true,
    showPermissionHints: true,
    confirmPermissionChanges: true
  },
  pages: Object.fromEntries(PORTAL_PAGE_DEFINITIONS.map((page) => [
    page.key,
    { enabled: true, showInMenu: true, minRole: page.defaultRole }
  ]))
});

const DEFAULT_AUTOMOD_PRESET_BAD_WORDS = Object.freeze([
  'hora',
  'horunge',
  'fitta',
  'kuk',
  'knulla',
  'jävla',
  'idiot',
  'cp',
  'mongo',
  'äckel',
  'cunt',
  'fuck',
  'fucking',
  'bitch',
  'whore',
  'retard',
  'kys',
  'kill yourself'
]);

const DISCORD_STATUS_TEMPLATE_KEYS = Object.freeze(['custom', 'players', 'staffTickets', 'giteaLastPush']);

const DEFAULT_DISCORD_BOT_CONFIG = Object.freeze({
  tempvoices: {
    enabled: true,
    categoryId: '',
    lobbyChannelId: '',
    channelNameTemplate: '{user}s kanal',
    userLimit: 0,
    bitrate: 64000,
    autoDeleteEmpty: true,
    allowUserRename: true,
    allowUserLimitEdit: true
  },
  welcome: {
    enabled: true,
    channelId: '',
    dmEnabled: false,
    message: 'Välkommen {user} till Legacy Roleplay! Läs reglerna och skapa en ticket om du behöver hjälp.',
    dmMessage: 'Välkommen till Legacy Roleplay, {user}! Kul att ha dig här.'
  },
  moderation: {
    logChannelId: '',
    reportChannelId: '',
    deleteCommandMessages: true,
    staffDmOnTicket: true
  },
  automod: {
    enabled: false,
    inviteFilter: true,
    linkFilter: false,
    capsFilter: false,
    badWordsFilter: false,
    presetBadWordsFilter: true,
    presetBadWordsCsv: DEFAULT_AUTOMOD_PRESET_BAD_WORDS.join('\n'),
    badWordsList: '',
    badWordsMatchMode: 'word',
    badWordsBanFilter: false,
    badWordsBanList: '',
    repeatTextFilter: true,
    repeatTextWindowSeconds: 30,
    repeatTextLimit: 3,
    repeatTextSimilarity: 90,
    mentionLimit: 8,
    emojiLimit: 25,
    lineLimit: 12,
    messageLengthLimit: 1800,
    timeoutMinutes: 10,
    punishment: 'warn',
    ignoredRoleIdsCsv: '',
    ignoredChannelIdsCsv: ''
  },
  status: {
    enabled: true,
    presenceType: 'watching',
    presenceText: 'Legacy Roleplay',
    rotatePresence: false,
    rotationSeconds: 30,
    presenceTemplatesCsv: 'custom'
  },
  alerts: {
    criticalEnabled: true,
    orangeEnabled: true,
    cooldownMinutes: 10
  },
  channels: {
    logChannelId: '',
    welcomeChannelId: '',
    healthAlertChannelId: '',
    statusChannelId: '',
    ticketChannelId: '',
    ticketCategoryId: '',
    transcriptLogChannelId: '',
    portalUpdateChannelId: '',
    portalAnnouncementChannelId: '',
    systemAlertChannelId: '',
    streamAnnouncementChannelId: ''
  },
  roles: {
    staffRoleId: '',
    developerRoleId: '',
    streamerRoleId: '',
    systemAlertDeveloperRoleId: '',
    devInstallerApprovalUserId: '',
    whitelistRoleIdsCsv: '',
    allowedRoleIdsCsv: '',
    protectedRoleIdsCsv: ''
  },
  health: {
    enabled: true,
    portalHealthUrl: 'http://127.0.0.1:3000/api/health',
    checkIntervalSeconds: 60,
    antiRaidWindowSeconds: 60,
    antiRaidJoinLimit: 8,
    antiRaidBanLimit: 5,
    alertOnRecovery: true
  },
  emergencyTickets: {
    enabled: false,
    categoryName: 'LEGACY RESERVTICKETS',
    panelChannelName: 'starta-reservticket',
    transcriptsChannelName: 'reservticket-transcripts',
    panelTitle: 'Ticket System',
    panelDescription: 'Välj en kategori för din ticket:'
  },
  streamer: {
    enabled: true,
    messageTemplate: '{user} streamar nu!'
  },
  commands: {
    moderationEnabled: true,
    clearEnabled: true,
    embedEnabled: true,
    setupEnabled: true,
    ticketsEnabled: true,
    invitesEnabled: true,
    statusEnabled: true,
    discordIdEnabled: true,
    pingEnabled: true
  },
  menus: {
    allowAdministrators: true,
    tempvoiceManagerRoleIdsCsv: '',
    ticketManagerRoleIdsCsv: '',
    setupRoleIdsCsv: '',
    moderationRoleIdsCsv: '',
    embedRoleIdsCsv: ''
  },
  api: {
    rateLimitPerMinute: 120,
    allowRemote: false
  }
});

function clampInt(value, min, max, fallback) {
  const number = Number.parseInt(value, 10);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function cleanDiscordId(value) {
  return String(value || '').trim().replace(/[^\d]/g, '').slice(0, 32);
}

function cleanDiscordIdList(value) {
  return [...new Set(String(value || '')
    .split(',')
    .map((item) => cleanDiscordId(item))
    .filter(Boolean))]
    .join(',');
}

function cleanConfigText(value, maxLength = 1000) {
  return String(value || '').replace(/\r\n/g, '\n').trim().slice(0, maxLength);
}

function envSetting(key, fallback = '') {
  return String(process.env[key] || fallback || '').trim();
}

function envCsv(...keys) {
  return keys.flatMap((key) => envSetting(key).split(',')).map((item) => item.trim()).filter(Boolean).join(',');
}

function deepMergeConfig(base, override) {
  const output = { ...(base || {}) };
  for (const [key, value] of Object.entries(override || {})) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      output[key] = deepMergeConfig(output[key] || {}, value);
    } else if (value !== undefined) {
      output[key] = value;
    }
  }
  return output;
}

function discordBotEnvConfig() {
  return {
    tempvoices: {
      categoryId: envSetting('TEMP_CATEGORY_CHANNEL_ID'),
      lobbyChannelId: envSetting('LOBBY_CHANNEL_ID')
    },
    welcome: {
      channelId: envSetting('WELCOME_CHANNEL_ID')
    },
    moderation: {
      logChannelId: envSetting('LOG_CHANNEL_ID')
    },
    channels: {
      logChannelId: envSetting('LOG_CHANNEL_ID'),
      welcomeChannelId: envSetting('WELCOME_CHANNEL_ID'),
      healthAlertChannelId: envSetting('HEALTH_ALERT_CHANNEL_ID', envSetting('LOG_CHANNEL_ID')),
      statusChannelId: envSetting('STATUS_CHANNEL_ID'),
      ticketChannelId: envSetting('TICKET_CHANNEL_ID'),
      ticketCategoryId: envSetting('TICKET_CATEGORY_ID'),
      transcriptLogChannelId: envSetting('TRANSCRIPT_LOG_CHANNEL_ID'),
      portalUpdateChannelId: envSetting('PORTAL_UPDATE_CHANNEL_ID', '1318952518310694942'),
      portalAnnouncementChannelId: envSetting('PORTAL_ANNOUNCEMENT_CHANNEL_ID', '1318951853693603860'),
      systemAlertChannelId: envSetting('SYSTEM_ALERT_CHANNEL_ID', '1523451842170847393'),
      streamAnnouncementChannelId: envSetting('STREAM_ANNOUNCEMENT_CHANNEL_ID')
    },
    roles: {
      staffRoleId: envSetting('STAFF_ROLE_ID', envCsv('STAFF_ROLE_IDS').split(',')[0] || ''),
      developerRoleId: envSetting('DEVELOPER_ROLE_ID', envCsv('DEV_ROLE_IDS').split(',')[0] || ''),
      streamerRoleId: envSetting('STREAMER_ROLE_ID'),
      systemAlertDeveloperRoleId: envSetting('SYSTEM_ALERT_DEVELOPER_ROLE_ID', '1264697741049597972'),
      devInstallerApprovalUserId: envSetting('DEV_INSTALLER_APPROVAL_USER_ID', '689071933098426389'),
      whitelistRoleIdsCsv: envCsv('WHITELIST_ROLE_ID', 'WHITELIST_ROLE_IDS'),
      allowedRoleIdsCsv: envCsv('ALLOWED_ROLES'),
      protectedRoleIdsCsv: envCsv('OWNER_ROLE_IDS', 'ADMIN_ROLE_IDS', 'STAFF_ROLE_IDS', 'DEV_ROLE_IDS', 'DEVELOPER_ROLE_IDS')
    },
    health: {
      portalHealthUrl: envSetting('PORTAL_HEALTH_URL', DEFAULT_DISCORD_BOT_CONFIG.health.portalHealthUrl),
      checkIntervalSeconds: envSetting('HEALTH_CHECK_INTERVAL_SECONDS', DEFAULT_DISCORD_BOT_CONFIG.health.checkIntervalSeconds),
      antiRaidWindowSeconds: envSetting('ANTI_RAID_WINDOW_SECONDS', DEFAULT_DISCORD_BOT_CONFIG.health.antiRaidWindowSeconds),
      antiRaidJoinLimit: envSetting('ANTI_RAID_JOIN_LIMIT', DEFAULT_DISCORD_BOT_CONFIG.health.antiRaidJoinLimit),
      antiRaidBanLimit: envSetting('ANTI_RAID_BAN_LIMIT', DEFAULT_DISCORD_BOT_CONFIG.health.antiRaidBanLimit)
    },
    api: {
      rateLimitPerMinute: envSetting('LEGACY_BOT_API_RATE_LIMIT', DEFAULT_DISCORD_BOT_CONFIG.api.rateLimitPerMinute),
      allowRemote: envSetting('LEGACY_BOT_API_ALLOW_REMOTE', 'false').toLowerCase() === 'true'
    }
  };
}

function normalizeDiscordBotConfig(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const tempvoices = source.tempvoices && typeof source.tempvoices === 'object' ? source.tempvoices : {};
  const welcome = source.welcome && typeof source.welcome === 'object' ? source.welcome : {};
  const moderation = source.moderation && typeof source.moderation === 'object' ? source.moderation : {};
  const automod = source.automod && typeof source.automod === 'object' ? source.automod : {};
  const status = source.status && typeof source.status === 'object' ? source.status : {};
  const alerts = source.alerts && typeof source.alerts === 'object' ? source.alerts : {};
  const channels = source.channels && typeof source.channels === 'object' ? source.channels : {};
  const roles = source.roles && typeof source.roles === 'object' ? source.roles : {};
  const health = source.health && typeof source.health === 'object' ? source.health : {};
  const emergencyTickets = source.emergencyTickets && typeof source.emergencyTickets === 'object' ? source.emergencyTickets : {};
  const streamer = source.streamer && typeof source.streamer === 'object' ? source.streamer : {};
  const commands = source.commands && typeof source.commands === 'object' ? source.commands : {};
  const menus = source.menus && typeof source.menus === 'object' ? source.menus : {};
  const api = source.api && typeof source.api === 'object' ? source.api : {};

  const presenceType = ['playing', 'watching', 'listening', 'competing'].includes(String(status.presenceType || '').toLowerCase())
    ? String(status.presenceType).toLowerCase()
    : DEFAULT_DISCORD_BOT_CONFIG.status.presenceType;
  const presenceTemplatesCsv = [...new Set(String(status.presenceTemplatesCsv || DEFAULT_DISCORD_BOT_CONFIG.status.presenceTemplatesCsv)
    .split(',')
    .map((item) => item.trim())
    .filter((item) => DISCORD_STATUS_TEMPLATE_KEYS.includes(item)))]
    .join(',') || DEFAULT_DISCORD_BOT_CONFIG.status.presenceTemplatesCsv;
  const punishment = ['none', 'warn', 'timeout', 'delete'].includes(String(automod.punishment || '').toLowerCase())
    ? String(automod.punishment).toLowerCase()
    : DEFAULT_DISCORD_BOT_CONFIG.automod.punishment;
  const badWordsMatchMode = ['word', 'contains'].includes(String(automod.badWordsMatchMode || '').toLowerCase())
    ? String(automod.badWordsMatchMode).toLowerCase()
    : DEFAULT_DISCORD_BOT_CONFIG.automod.badWordsMatchMode;

  return {
    tempvoices: {
      enabled: Boolean(tempvoices.enabled),
      categoryId: cleanDiscordId(tempvoices.categoryId),
      lobbyChannelId: cleanDiscordId(tempvoices.lobbyChannelId),
      channelNameTemplate: cleanConfigText(tempvoices.channelNameTemplate || DEFAULT_DISCORD_BOT_CONFIG.tempvoices.channelNameTemplate, 80),
      userLimit: clampInt(tempvoices.userLimit, 0, 99, DEFAULT_DISCORD_BOT_CONFIG.tempvoices.userLimit),
      bitrate: clampInt(tempvoices.bitrate, 8000, 384000, DEFAULT_DISCORD_BOT_CONFIG.tempvoices.bitrate),
      autoDeleteEmpty: tempvoices.autoDeleteEmpty !== false,
      allowUserRename: tempvoices.allowUserRename !== false,
      allowUserLimitEdit: tempvoices.allowUserLimitEdit !== false
    },
    welcome: {
      enabled: Boolean(welcome.enabled),
      channelId: cleanDiscordId(welcome.channelId),
      dmEnabled: Boolean(welcome.dmEnabled),
      message: cleanConfigText(welcome.message || DEFAULT_DISCORD_BOT_CONFIG.welcome.message, 1800),
      dmMessage: cleanConfigText(welcome.dmMessage || DEFAULT_DISCORD_BOT_CONFIG.welcome.dmMessage, 1800)
    },
    moderation: {
      logChannelId: cleanDiscordId(moderation.logChannelId),
      reportChannelId: cleanDiscordId(moderation.reportChannelId),
      deleteCommandMessages: moderation.deleteCommandMessages !== false,
      staffDmOnTicket: moderation.staffDmOnTicket !== false
    },
    automod: {
      enabled: Boolean(automod.enabled),
      inviteFilter: automod.inviteFilter !== false,
      linkFilter: Boolean(automod.linkFilter),
      capsFilter: Boolean(automod.capsFilter),
      badWordsFilter: Boolean(automod.badWordsFilter),
      presetBadWordsFilter: automod.presetBadWordsFilter !== false,
      presetBadWordsCsv: cleanConfigText(automod.presetBadWordsCsv ?? DEFAULT_DISCORD_BOT_CONFIG.automod.presetBadWordsCsv, 4000),
      badWordsList: cleanConfigText(automod.badWordsList, 4000),
      badWordsMatchMode,
      badWordsBanFilter: Boolean(automod.badWordsBanFilter),
      badWordsBanList: cleanConfigText(automod.badWordsBanList, 4000),
      repeatTextFilter: automod.repeatTextFilter !== false,
      repeatTextWindowSeconds: clampInt(automod.repeatTextWindowSeconds, 5, 300, DEFAULT_DISCORD_BOT_CONFIG.automod.repeatTextWindowSeconds),
      repeatTextLimit: clampInt(automod.repeatTextLimit, 2, 20, DEFAULT_DISCORD_BOT_CONFIG.automod.repeatTextLimit),
      repeatTextSimilarity: clampInt(automod.repeatTextSimilarity, 60, 100, DEFAULT_DISCORD_BOT_CONFIG.automod.repeatTextSimilarity),
      mentionLimit: clampInt(automod.mentionLimit, 0, 50, DEFAULT_DISCORD_BOT_CONFIG.automod.mentionLimit),
      emojiLimit: clampInt(automod.emojiLimit, 0, 100, DEFAULT_DISCORD_BOT_CONFIG.automod.emojiLimit),
      lineLimit: clampInt(automod.lineLimit, 0, 100, DEFAULT_DISCORD_BOT_CONFIG.automod.lineLimit),
      messageLengthLimit: clampInt(automod.messageLengthLimit, 0, 4000, DEFAULT_DISCORD_BOT_CONFIG.automod.messageLengthLimit),
      timeoutMinutes: clampInt(automod.timeoutMinutes, 1, 1440, DEFAULT_DISCORD_BOT_CONFIG.automod.timeoutMinutes),
      punishment,
      ignoredRoleIdsCsv: cleanDiscordIdList(automod.ignoredRoleIdsCsv),
      ignoredChannelIdsCsv: cleanDiscordIdList(automod.ignoredChannelIdsCsv)
    },
    status: {
      enabled: status.enabled !== false,
      presenceType,
      presenceText: cleanConfigText(status.presenceText || DEFAULT_DISCORD_BOT_CONFIG.status.presenceText, 120),
      rotatePresence: Boolean(status.rotatePresence),
      rotationSeconds: clampInt(status.rotationSeconds, 15, 300, DEFAULT_DISCORD_BOT_CONFIG.status.rotationSeconds),
      presenceTemplatesCsv
    },
    alerts: {
      criticalEnabled: alerts.criticalEnabled !== false,
      orangeEnabled: alerts.orangeEnabled !== false,
      cooldownMinutes: clampInt(alerts.cooldownMinutes, 1, 1440, DEFAULT_DISCORD_BOT_CONFIG.alerts.cooldownMinutes)
    },
    channels: {
      logChannelId: cleanDiscordId(channels.logChannelId),
      welcomeChannelId: cleanDiscordId(channels.welcomeChannelId),
      healthAlertChannelId: cleanDiscordId(channels.healthAlertChannelId),
      statusChannelId: cleanDiscordId(channels.statusChannelId),
      ticketChannelId: cleanDiscordId(channels.ticketChannelId),
      ticketCategoryId: cleanDiscordId(channels.ticketCategoryId),
      transcriptLogChannelId: cleanDiscordId(channels.transcriptLogChannelId),
      portalUpdateChannelId: cleanDiscordId(channels.portalUpdateChannelId),
      portalAnnouncementChannelId: cleanDiscordId(channels.portalAnnouncementChannelId),
      systemAlertChannelId: cleanDiscordId(channels.systemAlertChannelId),
      streamAnnouncementChannelId: cleanDiscordId(channels.streamAnnouncementChannelId)
    },
    roles: {
      staffRoleId: cleanDiscordId(roles.staffRoleId),
      developerRoleId: cleanDiscordId(roles.developerRoleId),
      streamerRoleId: cleanDiscordId(roles.streamerRoleId),
      systemAlertDeveloperRoleId: cleanDiscordId(roles.systemAlertDeveloperRoleId),
      devInstallerApprovalUserId: cleanDiscordId(roles.devInstallerApprovalUserId),
      whitelistRoleIdsCsv: cleanDiscordIdList(roles.whitelistRoleIdsCsv),
      allowedRoleIdsCsv: cleanDiscordIdList(roles.allowedRoleIdsCsv),
      protectedRoleIdsCsv: cleanDiscordIdList(roles.protectedRoleIdsCsv)
    },
    health: {
      enabled: health.enabled !== false,
      portalHealthUrl: cleanConfigText(health.portalHealthUrl || DEFAULT_DISCORD_BOT_CONFIG.health.portalHealthUrl, 300),
      checkIntervalSeconds: clampInt(health.checkIntervalSeconds, 15, 3600, DEFAULT_DISCORD_BOT_CONFIG.health.checkIntervalSeconds),
      antiRaidWindowSeconds: clampInt(health.antiRaidWindowSeconds, 10, 3600, DEFAULT_DISCORD_BOT_CONFIG.health.antiRaidWindowSeconds),
      antiRaidJoinLimit: clampInt(health.antiRaidJoinLimit, 2, 200, DEFAULT_DISCORD_BOT_CONFIG.health.antiRaidJoinLimit),
      antiRaidBanLimit: clampInt(health.antiRaidBanLimit, 2, 200, DEFAULT_DISCORD_BOT_CONFIG.health.antiRaidBanLimit),
      alertOnRecovery: health.alertOnRecovery !== false
    },
    emergencyTickets: {
      enabled: Boolean(emergencyTickets.enabled),
      categoryName: cleanConfigText(emergencyTickets.categoryName || DEFAULT_DISCORD_BOT_CONFIG.emergencyTickets.categoryName, 80),
      panelChannelName: cleanConfigText(emergencyTickets.panelChannelName || DEFAULT_DISCORD_BOT_CONFIG.emergencyTickets.panelChannelName, 80),
      transcriptsChannelName: cleanConfigText(emergencyTickets.transcriptsChannelName || DEFAULT_DISCORD_BOT_CONFIG.emergencyTickets.transcriptsChannelName, 80),
      panelTitle: cleanConfigText(emergencyTickets.panelTitle || DEFAULT_DISCORD_BOT_CONFIG.emergencyTickets.panelTitle, 120),
      panelDescription: cleanConfigText(emergencyTickets.panelDescription || DEFAULT_DISCORD_BOT_CONFIG.emergencyTickets.panelDescription, 500)
    },
    streamer: {
      enabled: streamer.enabled !== false,
      messageTemplate: cleanConfigText(streamer.messageTemplate || DEFAULT_DISCORD_BOT_CONFIG.streamer.messageTemplate, 300)
    },
    commands: {
      moderationEnabled: commands.moderationEnabled !== false,
      clearEnabled: commands.clearEnabled !== false,
      embedEnabled: commands.embedEnabled !== false,
      setupEnabled: commands.setupEnabled !== false,
      ticketsEnabled: commands.ticketsEnabled !== false,
      invitesEnabled: commands.invitesEnabled !== false,
      statusEnabled: commands.statusEnabled !== false,
      discordIdEnabled: commands.discordIdEnabled !== false,
      pingEnabled: commands.pingEnabled !== false
    },
    menus: {
      allowAdministrators: menus.allowAdministrators !== false,
      tempvoiceManagerRoleIdsCsv: cleanDiscordIdList(menus.tempvoiceManagerRoleIdsCsv),
      ticketManagerRoleIdsCsv: cleanDiscordIdList(menus.ticketManagerRoleIdsCsv),
      setupRoleIdsCsv: cleanDiscordIdList(menus.setupRoleIdsCsv),
      moderationRoleIdsCsv: cleanDiscordIdList(menus.moderationRoleIdsCsv),
      embedRoleIdsCsv: cleanDiscordIdList(menus.embedRoleIdsCsv)
    },
    api: {
      rateLimitPerMinute: clampInt(api.rateLimitPerMinute, 20, 2000, DEFAULT_DISCORD_BOT_CONFIG.api.rateLimitPerMinute),
      allowRemote: Boolean(api.allowRemote)
    }
  };
}

function getDiscordBotConfig() {
  const raw = db.prepare('SELECT value FROM portal_settings WHERE key = ?').get(BOT_CONFIG_SETTING_KEY)?.value;
  return normalizeDiscordBotConfig(deepMergeConfig(discordBotEnvConfig(), raw ? safeJson(raw, {}) : {}));
}

function saveDiscordBotConfig(config, userId) {
  const normalized = normalizeDiscordBotConfig(config);
  db.prepare(`
    INSERT INTO portal_settings (key, value, updated_by, updated_at)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updated_by = excluded.updated_by,
      updated_at = CURRENT_TIMESTAMP
  `).run(BOT_CONFIG_SETTING_KEY, JSON.stringify(normalized), userId || null);
  return normalized;
}

function normalizePortalOwnerConfig(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const general = source.general && typeof source.general === 'object' ? source.general : {};
  const security = source.security && typeof source.security === 'object' ? source.security : {};
  const pageInput = source.pages && typeof source.pages === 'object' ? source.pages : {};
  const pages = {};

  for (const page of PORTAL_PAGE_DEFINITIONS) {
    const saved = pageInput[page.key] && typeof pageInput[page.key] === 'object' ? pageInput[page.key] : {};
    const requestedMinRole = String(saved.minRole || page.defaultRole || 'staff').trim().toLowerCase();
    const minRole = PORTAL_ACCESS_LEVELS.includes(requestedMinRole) ? requestedMinRole : page.defaultRole;
    pages[page.key] = {
      enabled: page.locked ? true : saved.enabled !== false,
      showInMenu: page.locked ? true : saved.showInMenu !== false,
      minRole: page.locked ? 'owner' : minRole
    };
  }

  return {
    general: {
      portalName: cleanConfigText(general.portalName || DEFAULT_PORTAL_OWNER_CONFIG.general.portalName, 80),
      portalSubtitle: cleanConfigText(general.portalSubtitle || DEFAULT_PORTAL_OWNER_CONFIG.general.portalSubtitle, 120),
      supportNotice: cleanConfigText(general.supportNotice || DEFAULT_PORTAL_OWNER_CONFIG.general.supportNotice, 300),
      maintenanceMessage: cleanConfigText(general.maintenanceMessage || DEFAULT_PORTAL_OWNER_CONFIG.general.maintenanceMessage, 300)
    },
    security: {
      hideLockedMenuItems: security.hideLockedMenuItems !== false,
      showPermissionHints: security.showPermissionHints !== false,
      confirmPermissionChanges: security.confirmPermissionChanges !== false
    },
    pages
  };
}

function getPortalOwnerConfig() {
  const raw = db.prepare('SELECT value FROM portal_settings WHERE key = ?').get(PORTAL_OWNER_CONFIG_SETTING_KEY)?.value;
  return normalizePortalOwnerConfig(raw ? safeJson(raw, {}) : {});
}

function savePortalOwnerConfig(config, userId) {
  const normalized = normalizePortalOwnerConfig(config);
  db.prepare(`
    INSERT INTO portal_settings (key, value, updated_by, updated_at)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updated_by = excluded.updated_by,
      updated_at = CURRENT_TIMESTAMP
  `).run(PORTAL_OWNER_CONFIG_SETTING_KEY, JSON.stringify(normalized), userId || null);
  return normalized;
}

function viewerHasPortalAccessLevel(viewer, level) {
  const required = String(level || 'staff').trim().toLowerCase();
  if (required === 'open') return true;
  if (!viewer) return false;
  if (viewer.isOwner || viewer.isHeadOfDevelopment) return true;
  if (required === 'whitelist') return Boolean(viewer.canAccessWhitelist);
  if (required === 'staff') return Boolean(viewer.canManageTickets);
  if (required === 'admin') return Boolean(viewer.canAccessAdmin);
  if (required === 'dev') return Boolean(viewer.canAccessDev);
  if (required === 'owner') return false;
  return false;
}

function portalPageAccessForViewer(viewer, config = getPortalOwnerConfig()) {
  return Object.fromEntries(PORTAL_PAGE_DEFINITIONS.map((page) => {
    const permission = config.pages?.[page.key] || DEFAULT_PORTAL_OWNER_CONFIG.pages[page.key];
    const canAccess = Boolean(permission?.enabled) && viewerHasPortalAccessLevel(viewer, permission?.minRole || page.defaultRole);
    return [page.key, {
      canAccess,
      enabled: Boolean(permission?.enabled),
      showInMenu: permission?.showInMenu !== false,
      minRole: permission?.minRole || page.defaultRole,
      locked: Boolean(page.locked)
    }];
  }));
}

function publicPortalOwnerConfig(config = getPortalOwnerConfig()) {
  return {
    general: config.general,
    security: config.security,
    pages: config.pages
  };
}

app.use('/api', (req, res, next) => {
  if (!isMaintenanceEnabled()) return next();
  if (req.path === '/me' || req.path === '/home' || req.path === '/maintenance' || req.path.startsWith('/internal/')) {
    return next();
  }
  const user = req.session.userId
    ? db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId)
    : null;
  if (user && roleFlags(user).canAccessDev) return next();
  return res.status(503).json({ error: 'Portalen är i underhållsläge. Endast utvecklare har åtkomst.' });
});

function splitIds(value) {
  return String(value || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}

const BUILTIN_OWNER_ROLE_IDS = ['1286375145908473896'];

function ownerRoleIds() {
  return [...new Set([...splitIds(process.env.OWNER_ROLE_IDS), ...BUILTIN_OWNER_ROLE_IDS])];
}

function ownerDiscordIds() {
  return splitIds(process.env.OWNER_DISCORD_IDS);
}

function isOwnerFromRoles(discordId, roles = []) {
  return ownerDiscordIds().includes(discordId) || roles.some((role) => ownerRoleIds().includes(role));
}

function adminRoleIds() {
  return splitIds(process.env.ADMIN_ROLE_IDS);
}

function adminDiscordIds() {
  return splitIds(process.env.ADMIN_DISCORD_IDS);
}

function isAdminFromRoles(discordId, roles = []) {
  return isOwnerFromRoles(discordId, roles) || adminDiscordIds().includes(discordId) || roles.some((role) => adminRoleIds().includes(role));
}

function staffRoleIds() {
  return splitIds(process.env.STAFF_ROLE_IDS);
}

function staffDiscordIds() {
  return splitIds(process.env.STAFF_DISCORD_IDS);
}

function isStaffFromRoles(discordId, roles = []) {
  return staffDiscordIds().includes(discordId) || roles.some((role) => staffRoleIds().includes(role));
}

function developerRoleIds() {
  return [...splitIds(process.env.DEV_ROLE_IDS), ...splitIds(process.env.DEVELOPER_ROLE_IDS)];
}

function developerDiscordIds() {
  return [...splitIds(process.env.DEV_DISCORD_IDS), ...splitIds(process.env.DEVELOPER_DISCORD_IDS)];
}

function isDeveloperFromRoles(discordId, roles = []) {
  return isOwnerFromRoles(discordId, roles) || developerDiscordIds().includes(discordId) || roles.some((role) => developerRoleIds().includes(role));
}

function isWhitelistedFromRoles(roles = []) {
  const roleIds = [...splitIds(process.env.WHITELIST_ROLE_ID), ...splitIds(process.env.WHITELIST_ROLE_IDS)];
  return roleIds.some((roleId) => roles.includes(roleId));
}

function whitelistRoleIds() {
  return [...splitIds(process.env.WHITELIST_ROLE_ID), ...splitIds(process.env.WHITELIST_ROLE_IDS)];
}

function ownerRoleConfig(role) {
  const key = String(role || '').trim().toLowerCase();
  const configs = {
    admin: { key: 'admin', label: 'Admin', ids: adminRoleIds(), localColumn: 'is_admin' },
    developer: { key: 'developer', label: 'Dev', ids: developerRoleIds(), localColumn: 'is_developer' },
    staff: { key: 'staff', label: 'Staff', ids: staffRoleIds(), localColumn: '' },
    whitelist: { key: 'whitelist', label: 'Whitelist', ids: whitelistRoleIds(), localColumn: 'whitelisted' }
  };
  return configs[key] || null;
}

function roleFlags(user) {
  if (!user) {
    return {
      isOwner: false,
      isDeveloper: false,
      isAdmin: false,
      isStaff: false,
      isWhitelisted: false,
      canAccessDev: false,
      canAccessAdmin: false,
      canManageTickets: false,
      canAccessWhitelist: false
    };
  }

  const roles = safeJson(user.roles_json, []);
  const isOwner = isOwnerFromRoles(user.discord_id, roles);
  const isDeveloper = isOwner || isDeveloperFromRoles(user.discord_id, roles) || Boolean(user.is_developer);
  const isAdmin = isOwner || isAdminFromRoles(user.discord_id, roles) || Boolean(user.is_admin);
  const isStaff = isStaffFromRoles(user.discord_id, roles);
  const isWhitelisted = Boolean(user.whitelisted) || isWhitelistedFromRoles(roles);

  const canAccessDev = isOwner || isDeveloper;
  // Developers should see everything, but staff should not get full admin tools.
  const canAccessAdmin = isOwner || isDeveloper || isAdmin;
  const canManageTickets = canAccessAdmin || isStaff;
  const canAccessWhitelist = isWhitelisted || canAccessAdmin || isStaff;

  return {
    isOwner,
    isDeveloper,
    isAdmin,
    isStaff,
    isWhitelisted,
    canAccessDev,
    canAccessAdmin,
    canManageTickets,
    canAccessWhitelist
  };
}

async function discordFetch(url, options = {}) {
  const res = await fetch(url, options);
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Discord request failed ${res.status}: ${text}`);
  }
  return res.json();
}

async function legacyBotRequest(route, options = {}) {
  const baseUrl = String(process.env.LEGACY_BOT_API_URL || '').replace(/\/+$/, '');
  if (!baseUrl) return null;
  const secret = String(process.env.LEGACY_BOT_API_SECRET || process.env.SESSION_SECRET || '');
  const response = await fetch(`${baseUrl}${route}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-Legacy-Bot-Secret': secret,
      ...(options.headers || {})
    },
    signal: AbortSignal.timeout(8000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Legacy bot API failed (${response.status})`);
  return payload;
}

function requireGiteaConfig() {
  const token = giteaToken();
  if (!GITEA_BASE_URL || !GITEA_OWNER || !GITEA_REPO || !token) {
    throw new Error('Gitea är inte färdigkonfigurerat. Kontrollera GITEA_BASE_URL, GITEA_OWNER, GITEA_REPO och token.');
  }
  return { token };
}

async function giteaRequest(apiPath, options = {}) {
  const { token } = requireGiteaConfig();
  const response = await fetch(`${GITEA_BASE_URL}/api/v1${apiPath}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `token ${token}`,
      ...(options.headers || {})
    },
    signal: options.signal || AbortSignal.timeout(10_000)
  });
  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(payload?.message || payload?.error || `Gitea API misslyckades (${response.status})`);
  }
  return payload;
}

async function giteaAdminRequest(apiPath, options = {}) {
  const token = giteaAdminToken();
  if (!GITEA_BASE_URL || !token) {
    throw new Error('Gitea admin-token saknas. Kontrollera GITEA_ADMIN_TOKEN_FILE.');
  }
  const response = await fetch(`${GITEA_BASE_URL}/api/v1${apiPath}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `token ${token}`,
      ...(options.headers || {})
    },
    signal: options.signal || AbortSignal.timeout(10_000)
  });
  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(payload?.message || payload?.error || `Gitea admin API misslyckades (${response.status})`);
  }
  return payload;
}

function giteaRepoPath() {
  return `/repos/${encodeURIComponent(GITEA_OWNER)}/${encodeURIComponent(GITEA_REPO)}`;
}

function publicGiteaUrl(pathname = '') {
  const base = GITEA_PUBLIC_URL || GITEA_BASE_URL;
  return `${base}/${String(pathname || '').replace(/^\/+/, '')}`;
}

function parseGiteaPrNumber(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const numeric = Number(raw);
  if (Number.isInteger(numeric) && numeric > 0) return numeric;
  const patterns = [
    /\/pulls\/(\d+)(?:\D|$)/i,
    /\/pull\/(\d+)(?:\D|$)/i,
    /(?:^|\s)#?(\d+)(?:\s|$)/
  ];
  for (const pattern of patterns) {
    const match = raw.match(pattern);
    if (match) return Number(match[1]);
  }
  return null;
}

function extractGiteaTaskId(payload) {
  const text = [
    payload?.pull_request?.body,
    payload?.pull_request?.title,
    payload?.issue?.body,
    payload?.issue?.title,
    payload?.body,
    payload?.title
  ].filter(Boolean).join('\n');
  const match = text.match(/(?:portal\s*)?(?:todo|task|uppgift)\s*#?(\d+)/i)
    || text.match(/legacy\s*todo\s*#?(\d+)/i);
  if (match) return Number(match[1]);
  const prNumber = Number(payload?.pull_request?.number || 0);
  if (prNumber > 0) {
    const task = db.prepare('SELECT id FROM dev_tasks WHERE gitea_pr_number = ?').get(prNumber);
    if (task) return Number(task.id);
  }
  const issueNumber = Number(payload?.issue?.number || 0);
  if (issueNumber > 0) {
    const task = db.prepare('SELECT id FROM dev_tasks WHERE gitea_issue_number = ?').get(issueNumber);
    if (task) return Number(task.id);
  }
  return null;
}

function verifyGiteaSignature(rawBody, signature) {
  const secret = giteaWebhookSecret();
  if (!secret) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  const provided = String(signature || '').replace(/^sha256=/i, '').trim();
  return safeEqualString(expected, provided);
}

async function latestGiteaActionsStatus() {
  try {
    const runs = await giteaRequest(`${giteaRepoPath()}/actions/runs?limit=1`);
    const latest = Array.isArray(runs?.workflow_runs) ? runs.workflow_runs[0] : Array.isArray(runs) ? runs[0] : null;
    if (!latest) return { available: true, status: 'Inga körningar' };
    return {
      available: true,
      status: latest.conclusion || latest.status || 'okänd',
      name: latest.name || latest.display_title || 'Actions',
      url: latest.html_url || latest.url || ''
    };
  } catch (error) {
    try {
      const branch = await giteaRequest(`${giteaRepoPath()}/branches/${encodeURIComponent(GITEA_DEFAULT_BRANCH)}`);
      const sha = branch?.commit?.id || branch?.commit?.sha || GITEA_DEFAULT_BRANCH;
      const statuses = await giteaRequest(`${giteaRepoPath()}/statuses/${encodeURIComponent(sha)}`);
      if (!Array.isArray(statuses) || statuses.length === 0) {
        return { available: true, status: 'Inga statusar', source: 'commit-status' };
      }
      const latest = statuses[0];
      return {
        available: true,
        status: latest.state || latest.status || 'okänd',
        name: latest.context || latest.target_url || 'Commit-status',
        url: latest.target_url || branch?.commit?.url || '',
        source: 'commit-status'
      };
    } catch (fallbackError) {
      return {
        available: false,
        status: 'Inte tillgängligt',
        error: String(fallbackError.message || error.message || error).slice(0, 300)
      };
    }
  }
}

async function getGiteaStatus() {
  const status = {
    configured: giteaConfigured(),
    baseUrl: GITEA_BASE_URL,
    publicUrl: GITEA_PUBLIC_URL || GITEA_BASE_URL,
    owner: GITEA_OWNER,
    repo: GITEA_REPO,
    defaultBranch: GITEA_DEFAULT_BRANCH,
    webhookUrl: GITEA_WEBHOOK_URL,
    repoOk: false,
    webhookOk: false,
    actions: { available: false, status: 'Inte kontrollerad' }
  };
  if (!status.configured) return status;
  const repo = await giteaRequest(giteaRepoPath());
  status.repoOk = Boolean(repo?.id);
  status.repoUrl = repo?.html_url || publicGiteaUrl(`${GITEA_OWNER}/${GITEA_REPO}`);
  status.private = Boolean(repo?.private);
  if (GITEA_WEBHOOK_URL) {
    const hooks = await giteaRequest(`${giteaRepoPath()}/hooks`);
    status.webhookOk = hooks.some((hook) => hook?.config?.url === GITEA_WEBHOOK_URL);
  }
  status.actions = await latestGiteaActionsStatus();
  return status;
}

async function latestGiteaPushPresence() {
  const fallbackEvent = db.prepare(`
    SELECT created_at, delivery_json
    FROM gitea_webhook_events
    WHERE event_type = 'push'
    ORDER BY datetime(created_at) DESC, id DESC
    LIMIT 1
  `).get();
  try {
    if (giteaConfigured()) {
      const commits = await giteaRequest(`${giteaRepoPath()}/commits?limit=1`);
      const latest = Array.isArray(commits) ? commits[0] : Array.isArray(commits?.commits) ? commits.commits[0] : null;
      if (latest) {
        const message = String(latest?.commit?.message || latest?.message || 'Push').split('\n')[0].trim();
        return {
          ok: true,
          source: 'gitea',
          message: message || 'Push',
          sha: String(latest.sha || latest.id || '').slice(0, 10),
          author: latest?.commit?.author?.name || latest?.author?.login || '',
          pushedAt: latest?.commit?.author?.date || latest?.created || latest?.created_at || null,
          url: latest.html_url || latest.url || ''
        };
      }
    }
  } catch (error) {
    // Fallback to stored webhook event below.
  }
  if (fallbackEvent) {
    const delivery = safeJson(fallbackEvent.delivery_json, {});
    return {
      ok: true,
      source: 'webhook',
      message: 'Push mottagen',
      sha: '',
      author: delivery.sender || '',
      pushedAt: fallbackEvent.created_at,
      url: ''
    };
  }
  return { ok: false, source: 'none', message: 'Ingen push hittad', sha: '', author: '', pushedAt: null, url: '' };
}

async function ensureGiteaWebhook() {
  if (!giteaConfigured() || !GITEA_WEBHOOK_URL || !giteaWebhookSecret()) return { ok: false, reason: 'Gitea webhook är inte konfigurerad' };
  const hooks = await giteaRequest(`${giteaRepoPath()}/hooks`);
  const existing = hooks.find((hook) => hook?.config?.url === GITEA_WEBHOOK_URL);
  if (existing) return { ok: true, id: existing.id, created: false };
  const hook = await giteaRequest(`${giteaRepoPath()}/hooks`, {
    method: 'POST',
    body: JSON.stringify({
      type: 'gitea',
      branch_filter: '*',
      active: true,
      events: ['issues', 'pull_request', 'push'],
      config: {
        url: GITEA_WEBHOOK_URL,
        content_type: 'json',
        secret: giteaWebhookSecret()
      }
    })
  });
  return { ok: true, id: hook.id, created: true };
}

function devInstallerUsername(user) {
  const base = String(user.username || user.global_name || 'dev')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24) || 'dev';
  const suffix = String(user.discord_id || user.id).slice(-6);
  return `dev-${base}-${suffix}`.slice(0, 39).replace(/-+$/g, '');
}

function randomPassword(length = 28) {
  return randomBytes(length).toString('base64url').slice(0, length);
}

function normalizeGiteaUsername(value) {
  const username = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 39);
  if (!username || username.length < 3) throw new Error('Ogiltigt Gitea-användarnamn.');
  return username;
}

function publicGiteaAccount(account) {
  return {
    id: account.id,
    username: account.login || account.username || account.name || '',
    full_name: account.full_name || '',
    email: account.email || '',
    is_admin: Boolean(account.is_admin),
    active: account.active !== false,
    restricted: Boolean(account.restricted),
    created: account.created || account.created_at || '',
    last_login: account.last_login || ''
  };
}

function giteaLoginUrl() {
  return GITEA_PUBLIC_URL || GITEA_BASE_URL;
}

function findPortalDeveloperByGiteaUsername(username) {
  const cleanUsername = normalizeGiteaUsername(username);
  return db.prepare(`
    SELECT id, discord_id, username, global_name, avatar, roles_json, is_admin, is_developer
    FROM users
    ORDER BY id DESC
    LIMIT 1000
  `).all()
    .filter((user) => roleFlags(user).canAccessDev)
    .find((user) => devInstallerUsername(user) === cleanUsername) || null;
}

function discordAvatarUrl(user, size = 512) {
  if (!user?.discord_id || !user?.avatar) return '';
  const safeSize = Math.min(1024, Math.max(64, Number(size) || 512));
  return `https://cdn.discordapp.com/avatars/${encodeURIComponent(String(user.discord_id))}/${encodeURIComponent(String(user.avatar))}.png?size=${safeSize}`;
}

async function syncGiteaUserDiscordAvatar(username, portalUser) {
  const cleanUsername = normalizeGiteaUsername(username);
  const avatarUrl = discordAvatarUrl(portalUser, 512);
  if (!cleanUsername || !avatarUrl) return { ok: false, skipped: true, reason: 'Discord-avatar saknas.' };
  if (!GITEA_SQLITE_PATH || !GITEA_AVATAR_DIR) return { ok: false, skipped: true, reason: 'Gitea avatar-sökväg saknas.' };

  const response = await fetch(avatarUrl, {
    headers: { 'User-Agent': 'LegacyPortal/1.0 (+https://legacyrp.se)' },
    signal: AbortSignal.timeout(10_000)
  });
  if (!response.ok) throw new Error(`Kunde inte hämta Discord-avatar (${response.status}).`);
  const contentType = String(response.headers.get('content-type') || '').toLowerCase();
  if (contentType && !contentType.startsWith('image/')) throw new Error('Discord svarade inte med en bild.');
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.length) throw new Error('Discord-avatar var tom.');
  if (buffer.length > 4 * 1024 * 1024) throw new Error('Discord-avatar är för stor.');

  fs.mkdirSync(GITEA_AVATAR_DIR, { recursive: true });
  const avatarName = createHash('md5')
    .update(`discord:${portalUser.discord_id}:${portalUser.avatar}:${cleanUsername}`)
    .digest('hex');
  const tmpPath = path.join(GITEA_AVATAR_DIR, 'tmp', `${avatarName}-${Date.now()}`);
  fs.mkdirSync(path.dirname(tmpPath), { recursive: true });
  fs.writeFileSync(tmpPath, buffer, { mode: 0o644 });
  const finalPath = path.join(GITEA_AVATAR_DIR, avatarName);
  fs.renameSync(tmpPath, finalPath);
  fs.chmodSync(finalPath, 0o644);

  const giteaDb = new DatabaseSync(GITEA_SQLITE_PATH);
  try {
    const result = giteaDb.prepare(`
      UPDATE user
      SET avatar = ?, use_custom_avatar = 1, updated_unix = ?
      WHERE lower_name = lower(?) OR name = ?
    `).run(avatarName, Math.floor(Date.now() / 1000), cleanUsername, cleanUsername);
    if (!result.changes) throw new Error(`Gitea-användaren ${cleanUsername} hittades inte för avatar-sync.`);
  } finally {
    giteaDb.close();
  }
  return { ok: true, avatar: avatarName };
}

async function listGiteaDeveloperAccounts() {
  if (!GITEA_BASE_URL || !giteaAdminToken()) throw new Error('Gitea adminintegration saknas.');
  const users = await giteaAdminRequest('/admin/users');
  return (Array.isArray(users) ? users : [])
    .map(publicGiteaAccount)
    .filter((account) => account.username && !account.is_admin && account.username !== 'legacy-portal-bot')
    .sort((a, b) => a.username.localeCompare(b.username));
}

async function upsertGiteaUserPassword({ username, email, fullName, password, mustChange = true, portalUser = null }) {
  let exists = true;
  try {
    await giteaAdminRequest(`/users/${encodeURIComponent(username)}`);
  } catch (error) {
    exists = false;
  }
  if (!exists) {
    await giteaAdminRequest('/admin/users', {
      method: 'POST',
      body: JSON.stringify({
        username,
        login_name: username,
        email,
        full_name: fullName || username,
        password,
        must_change_password: Boolean(mustChange),
        restricted: false,
        send_notify: false,
        visibility: 'private'
      })
    });
  } else {
    await giteaAdminRequest(`/admin/users/${encodeURIComponent(username)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        login_name: username,
        email,
        full_name: fullName || username,
        password,
        must_change_password: Boolean(mustChange),
        restricted: false,
        visibility: 'private'
      })
    });
  }
  await giteaAdminRequest(`${giteaRepoPath()}/collaborators/${encodeURIComponent(username)}`, {
    method: 'PUT',
    body: JSON.stringify({ permission: 'write' })
  }).catch((error) => {
    if (!String(error.message || '').includes('already')) throw error;
  });
  if (portalUser?.discord_id && portalUser?.avatar) {
    try {
      await syncGiteaUserDiscordAvatar(username, portalUser);
    } catch (error) {
      console.warn(`Could not sync Discord avatar to Gitea user ${username}:`, error.message);
    }
  }
  return giteaAdminRequest(`/users/${encodeURIComponent(username)}`).then(publicGiteaAccount);
}

async function ensureGiteaDeveloperAccess(user) {
  if (!GITEA_BASE_URL || !GITEA_OWNER || !GITEA_REPO || !giteaAdminToken()) {
    throw new Error('Gitea adminintegration saknas.');
  }
  const username = devInstallerUsername(user);
  const email = `${username}@legacy.local`;
  const initialPassword = randomPassword(18);
  await upsertGiteaUserPassword({
    username,
    email,
    fullName: user.global_name || user.username || username,
    password: initialPassword,
    mustChange: true,
    portalUser: user
  });
  await ensureGiteaRepoWriteAccess(username);
  const tokenName = `legacy-dev-${user.discord_id || user.id}-${Date.now()}`;
  const token = generateGiteaDeveloperToken(username, tokenName);
  return { username, token, tokenName, initialPassword, loginUrl: giteaLoginUrl() };
}

async function ensureGiteaRepoWriteAccess(username) {
  await giteaAdminRequest(`${giteaRepoPath()}/collaborators/${encodeURIComponent(username)}`, {
    method: 'PUT',
    body: JSON.stringify({ permission: 'write' })
  }).catch((error) => {
    if (!String(error.message || '').includes('already')) throw error;
  });
}

function generateGiteaDeveloperToken(username, tokenName) {
  const output = execFileSync('docker', [
    'exec',
    '-u',
    'git',
    'legacy-gitea',
    'gitea',
    'admin',
    'user',
    'generate-access-token',
    '--username',
    username,
    '--token-name',
    tokenName,
    '--scopes',
    'write:repository,read:user'
  ], { encoding: 'utf8', timeout: 20_000 });
  const token = String(output || '').match(/created:\s*([A-Za-z0-9_=-]+)/i)?.[1]?.trim();
  if (!token) throw new Error('Gitea skapade ingen token.');
  return token;
}

function zipPathSafe(filename) {
  const clean = path.basename(String(filename || ''));
  if (!clean || !clean.endsWith('.zip')) throw new Error('Ogiltigt paketnamn.');
  return path.join(DEV_INSTALLER_PACKAGE_DIR, clean);
}

function buildDevInstallerPackage(request, giteaAccess, options = {}) {
  if (!fs.existsSync(DEV_INSTALLER_SOURCE_ZIP)) throw new Error('Installer-ZIP saknas på servern.');
  fs.mkdirSync(DEV_INSTALLER_PACKAGE_DIR, { recursive: true, mode: 0o700 });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'legacy-dev-installer-'));
  try {
    execFileSync('unzip', ['-q', DEV_INSTALLER_SOURCE_ZIP, '-d', tmpDir], { timeout: 20_000 });
    const root = path.join(tmpDir, 'fivem_git_deploy_installer');
    const bashLegacyPath = path.join(root, 'client-tools', 'legacy');
    const powershellLegacyPath = path.join(root, 'client-tools', 'legacy.ps1');
    const powershellInstallCommandPath = path.join(root, 'client-tools', 'install-legacy-command.ps1');
    fs.writeFileSync(powershellLegacyPath, `param(
  [Parameter(Position=0)][string]$Command,
  [Parameter(Position=1)][string]$Resource,
  [Parameter(ValueFromRemainingArguments=$true)][string[]]$Rest
)

$ErrorActionPreference = "Stop"

function Load-LegacyConfig {
  $configs = @(
    $env:LEGACY_CONFIG,
    (Join-Path (Get-Location) ".legacy.env"),
    (Join-Path $HOME ".legacy.env")
  ) | Where-Object { $_ -and (Test-Path $_) }
  foreach ($cfg in $configs) {
    Get-Content $cfg | ForEach-Object {
      $line = $_.Trim()
      if (-not $line -or $line.StartsWith("#") -or -not $line.Contains("=")) { return }
      $parts = $line.Split("=", 2)
      [Environment]::SetEnvironmentVariable($parts[0].Trim(), $parts[1].Trim(), "Process")
    }
    break
  }
}

function Fail($msg) { Write-Error $msg; exit 1 }

function Usage {
@"
Legacy FiveM developer tool

Usage:
  legacy list
  legacy pull
  legacy push <resource> "commit message"
  legacy push-here "commit message"
  legacy push-all "commit message"
  legacy bort <resource-or-path>
  legacy clean [resource-or-path]
  legacy delete <resource-or-path> ["commit message"]
  legacy status
  legacy path <resource>
  legacy update-check
  legacy doctor

Examples:
  legacy push lb-phone "Fixat litet"
  legacy push melvin_drugs "Tar bort melvin_drugs"
  legacy push-here "Tar bort script i denna mapp"
  legacy push-all "Pusha hela projektmappen"
  legacy bort melvin_drugs
  legacy clean
  legacy delete melvin_drugs "Tar bort melvin_drugs"
"@ | Write-Host
}

Load-LegacyConfig
$script:RepoUrl = $env:LEGACY_REPO_URL
$script:Branch = if ($env:LEGACY_BRANCH) { $env:LEGACY_BRANCH } else { "main" }
$script:WorkDir = if ($env:LEGACY_WORKDIR) { $env:LEGACY_WORKDIR } else { Join-Path $HOME "legacy-fivem-resources" }
$script:CliVersion = "${currentDevInstallerBuildVersion()}"

function Get-LegacyConfigPath {
  $configs = @(
    $env:LEGACY_CONFIG,
    (Join-Path (Get-Location) ".legacy.env"),
    (Join-Path $HOME ".legacy.env")
  ) | Where-Object { $_ -and (Test-Path $_) }
  return ($configs | Select-Object -First 1)
}

function Read-LegacyEnvFile {
  param([Parameter(Mandatory = $true)][string]$Path)
  $values = @{}
  Get-Content $Path | ForEach-Object {
    $line = $_.Trim()
    if (-not $line -or $line.StartsWith("#") -or -not $line.Contains("=")) { return }
    $parts = $line.Split("=", 2)
    $values[$parts[0].Trim()] = $parts[1].Trim()
  }
  return $values
}

function Get-LegacyUpdateCachePath {
  param([Parameter(Mandatory = $true)][string]$ConfigPath)
  $base = Split-Path -Parent $ConfigPath
  if (-not $base) { $base = $HOME }
  return (Join-Path $base ".legacy-update-check.json")
}

function Read-LegacyUpdateCache {
  param([Parameter(Mandatory = $true)][string]$Path)
  if (-not (Test-Path $Path)) { return $null }
  try { return (Get-Content -Raw -Path $Path | ConvertFrom-Json) } catch { return $null }
}

function Save-LegacyUpdateCache {
  param(
    [Parameter(Mandatory = $true)][string]$Path,
    [Parameter(Mandatory = $true)]$Result
  )
  try {
    @{
      checkedAt = (Get-Date).ToString("o")
      latestVersion = $Result.latestVersion
      currentVersion = $Result.currentVersion
      updateAvailable = [bool]$Result.updateAvailable
      downloadUrl = $Result.downloadUrl
    } | ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 -Path $Path
  } catch {}
}

function Show-LegacyUpdateResult {
  param(
    [Parameter(Mandatory = $true)]$Result,
    [switch]$Quiet
  )
  if ($Result.updateAvailable) {
    Write-Host ""
    Write-Host "NY DEVPROGRAM-VERSION FINNS: $($Result.latestVersion)" -ForegroundColor Yellow
    Write-Host "Din version: $($Result.currentVersion)" -ForegroundColor Yellow
    Write-Host "Ladda ner nytt paket i portalen: $($Result.downloadUrl)" -ForegroundColor Yellow
    Write-Host ""
  } elseif (-not $Quiet) {
    Write-Host "Devprogrammet är uppdaterat: $($Result.currentVersion)" -ForegroundColor Green
  }
}

function Invoke-LegacyUpdateCheck {
  param([switch]$Quiet)
  $cfg = Get-LegacyConfigPath
  if (-not $cfg) { return $null }
  $envValues = Read-LegacyEnvFile -Path $cfg
  $url = $envValues["LEGACY_INSTALL_UPDATE_URL"]
  if (-not $url) {
    $installUrl = $envValues["LEGACY_INSTALL_CHECK_URL"]
    if ($installUrl) { $url = $installUrl.Replace("/activate", "/check-update") }
  }
  if (-not $url) { return $null }
  $cachePath = Get-LegacyUpdateCachePath -ConfigPath $cfg
  $cache = Read-LegacyUpdateCache -Path $cachePath
  if ($Quiet -and $cache -and $cache.checkedAt) {
    try {
      $age = (Get-Date) - ([datetime]$cache.checkedAt)
      if ($age.TotalHours -lt 6) {
        if ($cache.updateAvailable) { Show-LegacyUpdateResult -Result $cache -Quiet }
        return $cache
      }
    } catch {}
  }
  $body = @{
    requestId = $envValues["LEGACY_INSTALL_REQUEST_ID"]
    installToken = $envValues["LEGACY_INSTALL_TOKEN"]
    clientVersion = $envValues["LEGACY_PACKAGE_BUILD_VERSION"]
  } | ConvertTo-Json -Depth 4
  try {
    $result = Invoke-RestMethod -Method Post -Uri $url -ContentType "application/json" -Body $body -TimeoutSec 8
    Save-LegacyUpdateCache -Path $cachePath -Result $result
    Show-LegacyUpdateResult -Result $result -Quiet:$Quiet
    return $result
  } catch {
    if (-not $Quiet) { Write-Host "Kunde inte kontrollera devprogram-update: $($_.Exception.Message)" -ForegroundColor DarkYellow }
    return $null
  }
}

function Ensure-Config {
  if (-not $script:RepoUrl) { Fail "LEGACY_REPO_URL saknas. Kör installeraren igen." }
}

function Resolve-LegacyWorkDirFromCurrent {
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) { return }
  $current = [IO.Path]::GetFullPath((Get-Location).Path)
  $gitRoot = ""
  try {
    $gitRoot = (git -C $current rev-parse --show-toplevel 2>$null | Select-Object -First 1)
  } catch {
    $gitRoot = ""
  }
  if ($LASTEXITCODE -eq 0 -and $gitRoot) {
    $script:WorkDir = [IO.Path]::GetFullPath($gitRoot)
  }
}

function Ensure-Repo {
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Fail "Git saknas. Installera Git for Windows." }
  Resolve-LegacyWorkDirFromCurrent
  if (-not (Test-Path (Join-Path $script:WorkDir ".git"))) {
    Ensure-Config
    New-Item -ItemType Directory -Force -Path (Split-Path $script:WorkDir) | Out-Null
    git clone --branch $script:Branch $script:RepoUrl $script:WorkDir
    if ($LASTEXITCODE -ne 0) { Fail "Git clone misslyckades." }
  }
  git -C $script:WorkDir sparse-checkout disable 2>$null
  Sync-LegacyRemoteUrl
}

function Sync-LegacyRemoteUrl {
  if (-not $script:RepoUrl) { return }
  git -C $script:WorkDir remote get-url origin 1>$null 2>$null
  if ($LASTEXITCODE -ne 0) {
    git -C $script:WorkDir remote add origin $script:RepoUrl
  } else {
    git -C $script:WorkDir remote set-url origin $script:RepoUrl
  }
  if ($LASTEXITCODE -ne 0) { Fail "Kunde inte uppdatera Gitea-remote. Kör installeraren igen." }
}

function Update-LegacyRepo {
  Ensure-Repo
  Invoke-LegacyUpdateCheck -Quiet | Out-Null
  Write-Host "Hämtar senaste från Gitea..."
  git -C $script:WorkDir pull --rebase --autostash origin $script:Branch
  if ($LASTEXITCODE -ne 0) {
    Fail "Auto-pull misslyckades. Om det står Authentication failed: ladda ner nytt dev-installerpaket och kör STARTA-WINDOWS.bat så token/remote uppdateras. Annars kör legacy status och lös konflikt."
  }
}

function Configure-GitUser {
  $name = git -C $script:WorkDir config user.name
  if (-not $name) { git -C $script:WorkDir config user.name $env:USERNAME }
  $email = git -C $script:WorkDir config user.email
  if (-not $email) { git -C $script:WorkDir config user.email "$env:USERNAME@legacy.local" }
}

function Find-ResourcePath($name) {
  if (-not $name -or $name -notmatch '^[A-Za-z0-9._-]+$') { Fail "Ogiltigt resursnamn: $name" }
  $resourcesRoot = Join-Path $script:WorkDir "resources"
  $searchRoot = if (Test-Path $resourcesRoot) { $resourcesRoot } else { $script:WorkDir }
  $match = Get-ChildItem -Path $searchRoot -Directory -Recurse -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -notmatch '\\\\.git(\\\\|$)' } |
    Where-Object { $_.Name -eq $name } |
    Select-Object -First 1
  if (-not $match) {
    Write-Host "Hittar inte resource '$name'. Kör: legacy list $name"
    throw "Resource saknas: $name"
  }
  return $match.FullName
}

function Find-DeletedResourceGitPath($name, $preferredPath = "") {
  if (-not $name -or $name -notmatch '^[A-Za-z0-9._-]+$') { Fail "Ogiltigt resursnamn: $name" }
  $files = git -C $script:WorkDir ls-files
  if ($LASTEXITCODE -ne 0) { Fail "Kunde inte läsa git-filer." }
  $matches = @()
  foreach ($file in $files) {
    $parts = $file -split '/'
    for ($index = 0; $index -lt $parts.Count; $index++) {
      if ($parts[$index] -eq $name) {
        $matches += (($parts[0..$index]) -join '/')
        break
      }
    }
  }
  $unique = @($matches | Sort-Object -Unique)
  if ($preferredPath -and $unique -contains $preferredPath) { return $preferredPath }
  if ($unique.Count -eq 1) { return $unique[0] }
  if ($unique.Count -gt 1) {
    Write-Host "Hittade flera paths för '$name':"
    $unique | ForEach-Object { Write-Host "  $_" }
    Fail "Skriv exakt path med legacy push <path> \"message\"."
  }
  return $null
}

function Resolve-PushGitPath($name) {
  if ($name -eq "." -or $name -eq "here") {
    return (To-GitPath (Get-Location).Path)
  }

  $currentPath = [IO.Path]::GetFullPath((Get-Location).Path)
  $workRoot = [IO.Path]::GetFullPath($script:WorkDir).TrimEnd("\\", "/")
  $currentInsideWorkDir = $currentPath.StartsWith($workRoot, [StringComparison]::OrdinalIgnoreCase)
  $currentLeaf = Split-Path $currentPath -Leaf
  if ($currentLeaf -and $currentLeaf.Equals($name, [StringComparison]::OrdinalIgnoreCase)) {
    return (To-GitPath $currentPath)
  }

  $candidateRelFromCurrent = ""
  if ($currentInsideWorkDir -and $name -and $name -match '^[A-Za-z0-9._-]+$') {
    $candidateFromCurrent = Join-Path $currentPath $name
    $candidateRelFromCurrent = To-GitPath $candidateFromCurrent
    if (Test-Path $candidateFromCurrent) {
      return $candidateRelFromCurrent
    }
  }

  if ($name -and ($name.Contains("/") -or $name.Contains("\\"))) {
    $candidateFromCurrent = Join-Path $currentPath $name
    $candidate = if (Test-Path $candidateFromCurrent) { $candidateFromCurrent } else { Join-Path $script:WorkDir $name }
    return (Get-LegacyRelativePath $script:WorkDir $candidate).Replace("\\", "/")
  }

  if ($name -and $name -notmatch '^[A-Za-z0-9._-]+$') {
    $candidateFromCurrent = Join-Path $currentPath $name
    if ($currentInsideWorkDir) { return (To-GitPath $candidateFromCurrent) }
    Fail "Ogiltigt resursnamn: $name"
  }

  try {
    return (To-GitPath (Find-ResourcePath $name))
  } catch {
    $deletedPath = Find-DeletedResourceGitPath $name $candidateRelFromCurrent
    if ($deletedPath) {
      Write-Host "Resursen finns inte lokalt men finns i git. Stagar borttagning: $deletedPath"
      return $deletedPath
    }
    if ($currentInsideWorkDir) {
      $candidateFromCurrent = Join-Path $currentPath $name
      Write-Host "Resursen hittades inte i listan. Försöker stage:a path från aktuell mapp: $candidateFromCurrent"
      return (To-GitPath $candidateFromCurrent)
    }
    throw
  }
}

function Get-LegacyRelativePath($basePath, $targetPath) {
  $baseFull = [IO.Path]::GetFullPath($basePath).TrimEnd("\\", "/")
  $targetFull = [IO.Path]::GetFullPath($targetPath)
  $comparison = [StringComparison]::OrdinalIgnoreCase
  if ($targetFull.Equals($baseFull, $comparison)) { return "" }
  $prefix = $baseFull + [IO.Path]::DirectorySeparatorChar
  if ($targetFull.StartsWith($prefix, $comparison)) {
    return $targetFull.Substring($prefix.Length)
  }
  $baseUri = New-Object System.Uri(($baseFull + [IO.Path]::DirectorySeparatorChar))
  $targetUri = New-Object System.Uri($targetFull)
  return [Uri]::UnescapeDataString($baseUri.MakeRelativeUri($targetUri).ToString()).Replace("/", [IO.Path]::DirectorySeparatorChar)
}

function To-GitPath($fullPath) {
  $relative = Get-LegacyRelativePath $script:WorkDir $fullPath
  return $relative.Replace("\\", "/")
}

function Clear-LegacyJunkFiles {
  param([string]$GitPath = ".")

  $fullPath = if ($GitPath -eq "." -or -not $GitPath) {
    $script:WorkDir
  } else {
    Join-Path $script:WorkDir ($GitPath.Replace("/", [string][IO.Path]::DirectorySeparatorChar))
  }
  if (-not (Test-Path $fullPath)) { return }

  $removed = 0
  $junkFileNames = @(".DS_Store", "Thumbs.db", "desktop.ini", "ehthumbs.db")
  $junkExtensions = @(".tmp", ".temp", ".bak", ".old", ".orig", ".rej", ".log")
  Get-ChildItem -LiteralPath $fullPath -Force -Recurse -File -ErrorAction SilentlyContinue |
    Where-Object {
      $junkFileNames -contains $_.Name -or
      $junkExtensions -contains $_.Extension.ToLowerInvariant() -or
      $_.Name.EndsWith("~")
    } |
    ForEach-Object {
      Remove-Item -LiteralPath $_.FullName -Force -ErrorAction SilentlyContinue
      $removed++
    }

  Get-ChildItem -LiteralPath $fullPath -Force -Recurse -Directory -ErrorAction SilentlyContinue |
    Where-Object {
      $_.Name -eq "__MACOSX" -or
      $_.Name -eq ".Trash-1000" -or
      $_.Name -eq ".vscode" -or
      $_.Name -eq ".idea"
    } |
    Sort-Object FullName -Descending |
    ForEach-Object {
      Remove-Item -LiteralPath $_.FullName -Recurse -Force -ErrorAction SilentlyContinue
      $removed++
    }

  if ($removed -gt 0) { Write-Host "Rensade $removed onödiga filer/mappar." }
}

function Invoke-LegacyCommitAndPush {
  param(
    [Parameter(Mandatory = $true)][string]$Message,
    [Parameter(Mandatory = $true)][string]$NoChangesText,
    [Parameter(Mandatory = $true)][string]$DoneText
  )

  git -C $script:WorkDir diff --cached --quiet
  if ($LASTEXITCODE -eq 0) {
    Write-Host $NoChangesText
  } else {
    git -C $script:WorkDir commit -m $Message
    if ($LASTEXITCODE -ne 0) { Fail "Git commit misslyckades." }
  }
  git -C $script:WorkDir push origin $script:Branch
  if ($LASTEXITCODE -ne 0) { Fail "Git push misslyckades." }
  Write-Host $DoneText
}

function Invoke-LegacyDelete {
  param(
    [Parameter(Mandatory = $true)][string]$Target,
    [Parameter(Mandatory = $true)][string]$Message
  )

  Update-LegacyRepo
  Configure-GitUser

  $gitPath = Resolve-PushGitPath $Target
  if (-not $gitPath) { Fail "Kan inte ta bort hela projektroten." }

  $fullPath = Join-Path $script:WorkDir ($gitPath.Replace("/", [string][IO.Path]::DirectorySeparatorChar))
  if (Test-Path $fullPath) {
    Write-Host "Tar bort lokalt: $fullPath"
    Remove-Item -LiteralPath $fullPath -Recurse -Force
  } else {
    Write-Host "Path finns redan inte lokalt. Stage:ar borttagning i git: $gitPath"
  }

  git -C $script:WorkDir --literal-pathspecs add -A -- $gitPath
  if ($LASTEXITCODE -ne 0) { Fail "Git add misslyckades." }
  Invoke-LegacyCommitAndPush -Message $Message -NoChangesText "Inga borttagningar hittades för $Target." -DoneText "Borttaget och pushat: $Target"
}

function Get-LegacyDeleteMessage {
  param(
    [Parameter(Mandatory = $true)][string]$Target,
    [string[]]$Parts
  )
  $message = if ($Parts) { ($Parts -join " ").Trim() } else { "" }
  if (-not $message) { return "Tar bort $Target" }
  return $message
}

switch ($Command) {
  "list" {
    Update-LegacyRepo
    $resourcesRoot = Join-Path $script:WorkDir "resources"
    $searchRoot = if (Test-Path $resourcesRoot) { $resourcesRoot } else { $script:WorkDir }
    $filter = if ($Resource) { $Resource.ToLowerInvariant() } else { "" }
    Get-ChildItem -Path $searchRoot -Directory -Recurse -ErrorAction SilentlyContinue |
      Where-Object { $_.FullName -notmatch '\\\\.git(\\\\|$)' } |
      Where-Object { Test-Path (Join-Path $_.FullName "fxmanifest.lua") -or Test-Path (Join-Path $_.FullName "__resource.lua") } |
      Where-Object { -not $filter -or $_.Name.ToLowerInvariant().Contains($filter) -or $_.FullName.ToLowerInvariant().Contains($filter) } |
      Sort-Object Name |
      ForEach-Object { "{0,-32} {1}" -f $_.Name, ((Get-LegacyRelativePath $script:WorkDir $_.FullName).Replace("\\", "/")) }
  }
  "pull" {
    Update-LegacyRepo
  }
  "push" {
    if (-not $Resource -or -not $Rest -or $Rest.Count -eq 0) { Fail 'Usage: legacy push <resource> "commit message"' }
    Update-LegacyRepo
    Configure-GitUser
    $message = ($Rest -join " ").Trim()
    $gitPath = Resolve-PushGitPath $Resource
    Clear-LegacyJunkFiles $gitPath
    git -C $script:WorkDir --literal-pathspecs add -A -- $gitPath
    if ($LASTEXITCODE -ne 0) { Fail "Git add misslyckades." }
    Invoke-LegacyCommitAndPush -Message $message -NoChangesText "Inga nya filändringar för $Resource. Försöker pusha eventuella tidigare commits." -DoneText "Pushad: $Resource"
  }
  "push-here" {
    if (-not $Resource) { Fail 'Usage: legacy push-here "commit message"' }
    Update-LegacyRepo
    Configure-GitUser
    $message = @($Resource; $Rest) -join " "
    $message = $message.Trim()
    $current = [IO.Path]::GetFullPath((Get-Location).Path)
    $work = [IO.Path]::GetFullPath($script:WorkDir).TrimEnd("\\", "/")
    if (-not $current.StartsWith($work, [StringComparison]::OrdinalIgnoreCase)) {
      Fail "Du står inte inne i Legacy-projektmappen. Gå till resources-mappen först."
    }
    $gitPath = To-GitPath $current
    Clear-LegacyJunkFiles $gitPath
    git -C $script:WorkDir --literal-pathspecs add -A -- $gitPath
    if ($LASTEXITCODE -ne 0) { Fail "Git add misslyckades." }
    Invoke-LegacyCommitAndPush -Message $message -NoChangesText "Inga ändringar i denna mapp." -DoneText "Pushad mapp: $gitPath"
  }
  "push-all" {
    if (-not $Resource) { Fail 'Usage: legacy push-all "commit message"' }
    Update-LegacyRepo
    Configure-GitUser
    $message = @($Resource; $Rest) -join " "
    $message = $message.Trim()
    Clear-LegacyJunkFiles "."
    git -C $script:WorkDir add -A -- .
    if ($LASTEXITCODE -ne 0) { Fail "Git add misslyckades." }
    git -C $script:WorkDir diff --cached --quiet
    if ($LASTEXITCODE -eq 0) {
      Write-Host "Inga ändringar i projektmappen."
    } else {
      git -C $script:WorkDir commit -m $message
      if ($LASTEXITCODE -ne 0) { Fail "Git commit misslyckades." }
    }
    git -C $script:WorkDir push origin $script:Branch
    if ($LASTEXITCODE -ne 0) { Fail "Git push misslyckades." }
    Write-Host "Pushad hela projektmappen."
  }
  "pushall" {
    if (-not $Resource) { Fail 'Usage: legacy push-all "commit message"' }
    Update-LegacyRepo
    Configure-GitUser
    $message = @($Resource; $Rest) -join " "
    $message = $message.Trim()
    Clear-LegacyJunkFiles "."
    git -C $script:WorkDir add -A -- .
    if ($LASTEXITCODE -ne 0) { Fail "Git add misslyckades." }
    Invoke-LegacyCommitAndPush -Message $message -NoChangesText "Inga ändringar i projektmappen." -DoneText "Pushad hela projektmappen."
  }
  "sync" {
    if (-not $Resource) { Fail 'Usage: legacy sync "commit message"' }
    Update-LegacyRepo
    Configure-GitUser
    $message = @($Resource; $Rest) -join " "
    $message = $message.Trim()
    Clear-LegacyJunkFiles "."
    git -C $script:WorkDir add -A -- .
    if ($LASTEXITCODE -ne 0) { Fail "Git add misslyckades." }
    Invoke-LegacyCommitAndPush -Message $message -NoChangesText "Inga ändringar i projektmappen." -DoneText "Synkat hela projektmappen."
  }
  "delete" {
    if (-not $Resource) { Fail 'Usage: legacy delete <resource-or-path> ["commit message"]' }
    $message = Get-LegacyDeleteMessage -Target $Resource -Parts $Rest
    Invoke-LegacyDelete -Target $Resource -Message $message
  }
  "clean" {
    Update-LegacyRepo
    $gitPath = if ($Resource) { Resolve-PushGitPath $Resource } else { To-GitPath (Get-Location).Path }
    Clear-LegacyJunkFiles $gitPath
    Write-Host "Rensning klar: $gitPath"
  }
  "remove" {
    if (-not $Resource) { Fail 'Usage: legacy remove <resource-or-path> ["commit message"]' }
    $message = Get-LegacyDeleteMessage -Target $Resource -Parts $Rest
    Invoke-LegacyDelete -Target $Resource -Message $message
  }
  "rm" {
    if (-not $Resource) { Fail 'Usage: legacy rm <resource-or-path> ["commit message"]' }
    $message = Get-LegacyDeleteMessage -Target $Resource -Parts $Rest
    Invoke-LegacyDelete -Target $Resource -Message $message
  }
  "bort" {
    if (-not $Resource) { Fail 'Usage: legacy bort <resource-or-path> ["commit message"]' }
    $message = Get-LegacyDeleteMessage -Target $Resource -Parts $Rest
    Invoke-LegacyDelete -Target $Resource -Message $message
  }
  "ta-bort" {
    if (-not $Resource) { Fail 'Usage: legacy ta-bort <resource-or-path> ["commit message"]' }
    $message = Get-LegacyDeleteMessage -Target $Resource -Parts $Rest
    Invoke-LegacyDelete -Target $Resource -Message $message
  }
  "status" {
    Update-LegacyRepo
    git -C $script:WorkDir status --short --branch
  }
  "update-check" {
    Invoke-LegacyUpdateCheck
  }
  "update" {
    Invoke-LegacyUpdateCheck
  }
  "path" {
    if (-not $Resource) { Fail "Usage: legacy path <resource>" }
    Update-LegacyRepo
    Write-Host (Find-ResourcePath $Resource)
  }
  "doctor" {
    Update-LegacyRepo
    Write-Host "Legacy CLI doctor"
    Write-Host "Version: $script:CliVersion"
    Invoke-LegacyUpdateCheck
    Write-Host "WorkDir: $script:WorkDir"
    Write-Host "Branch:  $script:Branch"
    $gitCommand = Get-Command git -ErrorAction SilentlyContinue
    $gitPath = if ($gitCommand) { $gitCommand.Source } else { "saknas" }
    Write-Host "Git:     $gitPath"
    git -C $script:WorkDir status --short --branch
  }
  default { Usage }
}
`, { mode: 0o600 });
    fs.writeFileSync(bashLegacyPath, `#!/usr/bin/env bash
set -Eeuo pipefail
CONFIG_FILE="\${LEGACY_CONFIG:-$PWD/.legacy.env}"
if [[ -f "$CONFIG_FILE" ]]; then set -a; source "$CONFIG_FILE"; set +a; elif [[ -f "$HOME/.legacy.env" ]]; then set -a; source "$HOME/.legacy.env"; set +a; fi
LEGACY_REPO_URL="\${LEGACY_REPO_URL:-}"
LEGACY_BRANCH="\${LEGACY_BRANCH:-main}"
LEGACY_WORKDIR="\${LEGACY_WORKDIR:-$HOME/legacy-fivem-resources}"
LEGACY_CLI_VERSION="${currentDevInstallerBuildVersion()}"
fail(){ echo "ERROR: $*" >&2; exit 1; }
json_escape(){ printf '%s' "$1" | sed 's/\\\\/\\\\\\\\/g; s/"/\\\\"/g'; }
update_cache_file(){ local cfg="\${LEGACY_CONFIG:-$CONFIG_FILE}" base; base="$(dirname "$cfg")"; [[ -d "$base" ]] || base="$HOME"; printf '%s/.legacy-update-check' "$base"; }
cache_value(){ local key="$1" file="$2"; sed -n "s/^$key=//p" "$file" 2>/dev/null | head -n 1; }
write_update_cache(){ local file="$1" now="$2" available="$3" latest="$4" current="$5"; { echo "checkedAt=$now"; echo "updateAvailable=$available"; echo "latestVersion=$latest"; echo "currentVersion=$current"; } > "$file" 2>/dev/null || true; }
show_update_result(){
  local quiet="\${1:-}" available="\${2:-}" latest="\${3:-}" current="\${4:-}"
  if [[ "$available" == "true" ]]; then
    echo ""
    echo "NY DEVPROGRAM-VERSION FINNS: $latest"
    echo "Din version: $current"
    echo "Ladda ner nytt paket i portalen."
    echo ""
  elif [[ "$quiet" != "--quiet" ]]; then
    echo "Devprogrammet är uppdaterat: \${current:-$LEGACY_CLI_VERSION}"
  fi
}
update_check(){
  local quiet="\${1:-}" cache_file now last available latest current
  cache_file="$(update_cache_file)"
  now="$(date +%s)"
  if [[ "$quiet" == "--quiet" && -f "$cache_file" ]]; then
    last="$(cache_value checkedAt "$cache_file")"
    if [[ "$last" =~ ^[0-9]+$ ]] && (( now - last < 21600 )); then
      available="$(cache_value updateAvailable "$cache_file")"
      latest="$(cache_value latestVersion "$cache_file")"
      current="$(cache_value currentVersion "$cache_file")"
      show_update_result "$quiet" "$available" "$latest" "$current"
      return 0
    fi
  fi
  local update_url="\${LEGACY_INSTALL_UPDATE_URL:-}"
  [[ -z "$update_url" && -n "\${LEGACY_INSTALL_CHECK_URL:-}" ]] && update_url="\${LEGACY_INSTALL_CHECK_URL/\\/activate/\\/check-update}"
  [[ -n "$update_url" && -n "\${LEGACY_INSTALL_REQUEST_ID:-}" && -n "\${LEGACY_INSTALL_TOKEN:-}" ]] || return 0
  command -v curl >/dev/null 2>&1 || return 0
  local body response
  body="{\\"requestId\\":\\"$(json_escape "$LEGACY_INSTALL_REQUEST_ID")\\",\\"installToken\\":\\"$(json_escape "$LEGACY_INSTALL_TOKEN")\\",\\"clientVersion\\":\\"$(json_escape "\${LEGACY_PACKAGE_BUILD_VERSION:-$LEGACY_CLI_VERSION}")\\"}"
  response="$(curl -fsS -m 8 -H 'Content-Type: application/json' -d "$body" "$update_url" 2>/dev/null || true)"
  [[ -n "$response" ]] || return 0
  available="$(printf '%s' "$response" | grep -o '"updateAvailable":[^,}]*' | head -n1 | cut -d: -f2 | tr -d ' ')"
  latest="$(printf '%s' "$response" | sed -n 's/.*"latestVersion":"\\([^"]*\\)".*/\\1/p')"
  current="$(printf '%s' "$response" | sed -n 's/.*"currentVersion":"\\([^"]*\\)".*/\\1/p')"
  write_update_cache "$cache_file" "$now" "$available" "$latest" "$current"
  show_update_result "$quiet" "$available" "$latest" "$current"
}
resolve_workdir(){ local root; root="$(git -C "$PWD" rev-parse --show-toplevel 2>/dev/null || true)"; [[ -n "$root" ]] && LEGACY_WORKDIR="$root"; }
sync_remote(){ [[ -n "$LEGACY_REPO_URL" ]] || return 0; if git -C "$LEGACY_WORKDIR" remote get-url origin >/dev/null 2>&1; then git -C "$LEGACY_WORKDIR" remote set-url origin "$LEGACY_REPO_URL"; else git -C "$LEGACY_WORKDIR" remote add origin "$LEGACY_REPO_URL"; fi || fail "Kunde inte uppdatera Gitea-remote. Kör installeraren igen."; }
ensure_repo(){ command -v git >/dev/null 2>&1 || fail "Git saknas."; resolve_workdir; if [[ ! -d "$LEGACY_WORKDIR/.git" ]]; then [[ -n "$LEGACY_REPO_URL" ]] || fail "LEGACY_REPO_URL saknas. Kör installeraren igen."; git clone --branch "$LEGACY_BRANCH" "$LEGACY_REPO_URL" "$LEGACY_WORKDIR"; fi; git -C "$LEGACY_WORKDIR" sparse-checkout disable >/dev/null 2>&1 || true; sync_remote; }
update_repo(){ ensure_repo; update_check --quiet; echo "Hämtar senaste från Gitea..."; git -C "$LEGACY_WORKDIR" pull --rebase --autostash origin "$LEGACY_BRANCH" || fail "Auto-pull misslyckades. Om det står Authentication failed: ladda ner nytt dev-installerpaket och kör STARTA-WINDOWS.bat så token/remote uppdateras. Annars kör legacy status och lös konflikt."; }
configure_git(){ git -C "$LEGACY_WORKDIR" config user.name "\${USER:-legacy-dev}"; git -C "$LEGACY_WORKDIR" config user.email "\${USER:-legacy-dev}@legacy.local"; }
work_abs(){ mkdir -p "$LEGACY_WORKDIR"; cd "$LEGACY_WORKDIR" && pwd -P; }
to_git_path(){ local full="$1" work; work="$(work_abs)"; case "$full" in "$work") echo "." ;; "$work"/*) echo "\${full#$work/}" ;; *) fail "Path ligger inte i Legacy-projektmappen: $full" ;; esac; }
find_resource(){ [[ "\${1:-}" =~ ^[A-Za-z0-9._-]+$ ]] || return 2; local root="$LEGACY_WORKDIR/resources"; [[ -d "$root" ]] || root="$LEGACY_WORKDIR"; find "$root" -type d -name "$1" | head -n 1; }
find_deleted_resource(){ [[ "\${1:-}" =~ ^[A-Za-z0-9._-]+$ ]] || return 1; local preferred="\${2:-}" matches; matches="$(git -C "$LEGACY_WORKDIR" ls-files | awk -v name="$1" -F/ '{ p=""; for (i=1;i<=NF;i++){ p=(p==""?$i:p"/"$i); if ($i==name){ print p; break } } }' | sort -u)"; if [[ -n "$preferred" ]] && printf '%s\n' "$matches" | grep -Fxq "$preferred"; then echo "$preferred"; return; fi; printf '%s\n' "$matches" | head -n 1; }
clean_junk(){ local rel="\${1:-.}" full removed=0; if [[ "$rel" == "." || -z "$rel" ]]; then full="$(work_abs)"; else full="$(work_abs)/$rel"; fi; [[ -e "$full" ]] || return 0; while IFS= read -r -d '' item; do rm -rf -- "$item" && removed=$((removed + 1)); done < <(find "$full" \\( \\( -type f \\( -name '.DS_Store' -o -name 'Thumbs.db' -o -name 'desktop.ini' -o -name 'ehthumbs.db' -o -name '*.tmp' -o -name '*.temp' -o -name '*.bak' -o -name '*.old' -o -name '*.orig' -o -name '*.rej' -o -name '*.log' -o -name '*~' \\) \\) -o \\( -type d \\( -name '__MACOSX' -o -name '.Trash-1000' -o -name '.vscode' -o -name '.idea' \\) \\) \\) -print0 2>/dev/null); [[ "$removed" -gt 0 ]] && echo "Rensade $removed onödiga filer/mappar."; }
resolve_push_path(){
  local name="$1" current work leaf path deleted candidate candidate_rel
  current="$(pwd -P)"
  work="$(work_abs)"
  if [[ "$name" == "." || "$name" == "here" ]]; then to_git_path "$current"; return; fi
  leaf="$(basename "$current")"
  if [[ "$leaf" == "$name" && "$current" == "$work"* ]]; then to_git_path "$current"; return; fi
  if [[ "$current" == "$work"* && "$name" =~ ^[A-Za-z0-9._-]+$ ]]; then
    candidate="$current/$name"
    candidate_rel="$(to_git_path "$candidate")"
    if [[ -e "$candidate" ]]; then echo "$candidate_rel"; return; fi
  fi
  if [[ "$name" == */* || "$name" == *\\\\* ]]; then
    name="\${name//\\\\//}"
    candidate="$current/$name"
    [[ -e "$candidate" ]] || candidate="$work/$name"
    to_git_path "$candidate"
    return
  fi
  if [[ ! "$name" =~ ^[A-Za-z0-9._-]+$ ]]; then
    [[ "$current" == "$work"* ]] || fail "Ogiltigt resursnamn: $name"
    to_git_path "$current/$name"
    return
  fi
  path="$(find_resource "$name" || true)"
  if [[ -n "$path" ]]; then to_git_path "$(cd "$path" && pwd -P)"; return; fi
  deleted="$(find_deleted_resource "$name" "\${candidate_rel:-}" || true)"
  if [[ -n "$deleted" ]]; then echo "$deleted"; return; fi
  if [[ "$current" == "$work"* ]]; then
    echo "$(to_git_path "$current")/$name"
    return
  fi
  fail "Hittar inte resource '$name'. Kör: legacy list $name"
}
commit_and_push(){ local msg="$1" no_changes="$2" done="$3"; if git -C "$LEGACY_WORKDIR" diff --cached --quiet; then echo "$no_changes"; else git -C "$LEGACY_WORKDIR" commit -m "$msg"; fi; git -C "$LEGACY_WORKDIR" push origin "$LEGACY_BRANCH"; echo "$done"; }
delete_target(){ local target="$1" msg="$2" rel full; update_repo; configure_git; rel="$(resolve_push_path "$target")"; [[ "$rel" != "." ]] || fail "Kan inte ta bort hela projektroten."; full="$(work_abs)/$rel"; if [[ -e "$full" ]]; then rm -rf -- "$full"; else echo "Path finns redan inte lokalt. Stage:ar borttagning i git: $rel"; fi; git -C "$LEGACY_WORKDIR" --literal-pathspecs add -A -- "$rel"; commit_and_push "$msg" "Inga borttagningar hittades för $target." "Borttaget och pushat: $target"; }
case "\${1:-}" in
  list) update_repo; find "$LEGACY_WORKDIR/resources" -type f \\( -name fxmanifest.lua -o -name __resource.lua \\) -print | sed "s|$LEGACY_WORKDIR/||" ;;
  pull) update_repo ;;
  push) update_repo; resource="\${2:-}"; shift 2 || true; msg="$*"; [[ -n "$resource" && -n "$msg" ]] || fail 'Usage: legacy push <resource> "commit message"'; configure_git; rel="$(resolve_push_path "$resource")"; clean_junk "$rel"; git -C "$LEGACY_WORKDIR" --literal-pathspecs add -A -- "$rel"; commit_and_push "$msg" "Inga ändringar att pusha för $resource" "Pushad: $resource" ;;
  push-here) update_repo; shift || true; msg="$*"; [[ -n "$msg" ]] || fail 'Usage: legacy push-here "commit message"'; current="$(pwd -P)"; work="$(work_abs)"; [[ "$current" == "$work"* ]] || fail "Du står inte inne i Legacy-projektmappen."; rel="$(to_git_path "$current")"; configure_git; clean_junk "$rel"; git -C "$LEGACY_WORKDIR" --literal-pathspecs add -A -- "$rel"; commit_and_push "$msg" "Inga ändringar i denna mapp" "Pushad mapp: $rel" ;;
  push-all|pushall|sync) update_repo; shift || true; msg="$*"; [[ -n "$msg" ]] || fail 'Usage: legacy push-all "commit message"'; configure_git; clean_junk "."; git -C "$LEGACY_WORKDIR" add -A -- .; commit_and_push "$msg" "Inga ändringar i projektmappen" "Pushad hela projektmappen" ;;
  delete|remove|rm|bort|ta-bort) target="\${2:-}"; shift 2 || true; msg="$*"; [[ -n "$target" ]] || fail 'Usage: legacy bort <resource-or-path> [commit message]'; [[ -n "$msg" ]] || msg="Tar bort $target"; delete_target "$target" "$msg" ;;
  clean) update_repo; target="\${2:-}"; if [[ -n "$target" ]]; then rel="$(resolve_push_path "$target")"; else current="$(pwd -P)"; work="$(work_abs)"; [[ "$current" == "$work"* ]] || fail "Du står inte inne i Legacy-projektmappen."; rel="$(to_git_path "$current")"; fi; clean_junk "$rel"; echo "Rensning klar: $rel" ;;
  status) update_repo; git -C "$LEGACY_WORKDIR" status --short --branch ;;
  update-check|update) update_check ;;
  doctor) update_repo; echo "Legacy CLI doctor"; echo "Version: $LEGACY_CLI_VERSION"; update_check; echo "WorkDir: $LEGACY_WORKDIR"; echo "Branch: $LEGACY_BRANCH"; command -v git || true; git -C "$LEGACY_WORKDIR" status --short --branch ;;
  path) update_repo; find_resource "\${2:-}" ;;
  *) echo 'Usage: legacy list | legacy pull | legacy push <resource> "message" | legacy push-here "message" | legacy push-all "message" | legacy bort <resource> | legacy delete <resource> ["message"] | legacy status | legacy path <resource> | legacy update-check' ;;
esac
`, { mode: 0o755 });
    fs.writeFileSync(path.join(root, 'client-tools', 'legacy.cmd'), `@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0legacy.ps1" %*
`, { mode: 0o600 });
    fs.writeFileSync(path.join(root, 'client-tools', 'ldev.cmd'), `@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0legacy.ps1" %*
`, { mode: 0o600 });
    fs.writeFileSync(path.join(root, 'client-tools', 'install-legacy-command.sh'), `#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")"
rm -f /usr/local/bin/legacy /usr/local/bin/ldev
install -m 0755 legacy /usr/local/bin/legacy
ln -sf /usr/local/bin/legacy /usr/local/bin/ldev
echo "Removed old legacy/ldev commands first."
echo "Installed: legacy"
echo "Installed: ldev"
`, { mode: 0o755 });
    fs.writeFileSync(powershellInstallCommandPath, `$ErrorActionPreference = "Stop"
$src = Split-Path -Parent $MyInvocation.MyCommand.Path
$dest = Join-Path $env:USERPROFILE "legacy-cli"

function Reset-LegacyCliDirectory {
  param([Parameter(Mandatory = $true)][string]$Path)

  if (Test-Path $Path) {
    Write-Host "Tar bort gammal Legacy CLI: $Path"
    try {
      Remove-Item -LiteralPath $Path -Recurse -Force -ErrorAction Stop
    } catch {
      $backupPath = "$Path-old-" + (Get-Date).ToString("yyyyMMddHHmmss")
      Write-Host "Kunde inte radera direkt, flyttar gammal CLI till: $backupPath"
      Move-Item -LiteralPath $Path -Destination $backupPath -Force -ErrorAction Stop
    }
  }

  New-Item -ItemType Directory -Force -Path $Path | Out-Null
}

Reset-LegacyCliDirectory -Path $dest
Copy-Item (Join-Path $src "legacy.ps1") $dest -Force
Copy-Item (Join-Path $src "legacy.cmd") $dest -Force
Copy-Item (Join-Path $src "ldev.cmd") $dest -Force
Set-Content -Encoding UTF8 -Path (Join-Path $dest "legacy-version.txt") -Value "Legacy CLI version ${currentDevInstallerBuildVersion()}"

$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($userPath -notlike "*$dest*") {
  [Environment]::SetEnvironmentVariable("Path", "$userPath;$dest", "User")
  Write-Host "Added $dest to your user PATH."
}
$env:Path = "$dest;$env:Path"
Write-Host "Installed: legacy"
Write-Host "Installed: ldev"
Write-Host "Kommandot legacy fungerar direkt i detta terminalfönster."
Write-Host "Gammal legacy-cli är borttagen innan ny version lades in."
`, { mode: 0o600 });
    const packagePassword = options.packagePassword || randomBytes(18).toString('base64url');
    const installToken = options.installToken || randomBytes(32).toString('base64url');
    const packageCreatedAt = new Date().toISOString();
    const packageMetadata = {
      requestId: Number(request.id),
      userId: Number(request.user_id),
      discordId: String(request.discord_id || request.requested_by_discord_id || ''),
      requestedBy: String(request.global_name || request.username || request.requested_by_name || ''),
      giteaUsername: String(giteaAccess.username || ''),
      giteaTokenName: String(giteaAccess.tokenName || ''),
      createdAt: packageCreatedAt,
      buildVersion: currentDevInstallerBuildVersion()
    };
    const metadataJson = `${JSON.stringify(packageMetadata, null, 2)}\n`;
    fs.writeFileSync(path.join(root, 'legacy-package-metadata.json'), metadataJson, { mode: 0o600 });
    fs.writeFileSync(path.join(root, 'client-tools', 'legacy-package-metadata.json'), metadataJson, { mode: 0o600 });
    const repoUrl = `${GITEA_PUBLIC_URL || GITEA_BASE_URL}/${GITEA_OWNER}/${GITEA_REPO}.git`;
    const authRepoUrl = repoUrl.replace(/^https?:\/\//, (prefix) => `${prefix}${encodeURIComponent(giteaAccess.username)}:${encodeURIComponent(giteaAccess.token)}@`);
    const envContent = [
      `LEGACY_REPO_URL=${authRepoUrl}`,
      `LEGACY_BRANCH=${GITEA_DEFAULT_BRANCH}`,
      'LEGACY_WORKDIR=$HOME/legacy-fivem-resources',
      `LEGACY_INSTALL_CHECK_URL=${CLIENT_ORIGIN}/api/dev/installer/activate`,
      `LEGACY_INSTALL_UPDATE_URL=${CLIENT_ORIGIN}/api/dev/installer/check-update`,
      `LEGACY_INSTALL_REQUEST_ID=${request.id}`,
      `LEGACY_INSTALL_TOKEN=${installToken}`,
      `LEGACY_INSTALL_GITEA_USERNAME=${giteaAccess.username}`,
      `LEGACY_INSTALL_DISCORD_ID=${request.discord_id || request.requested_by_discord_id || ''}`,
      `LEGACY_PACKAGE_CREATED_AT=${packageCreatedAt}`,
      `LEGACY_PACKAGE_BUILD_VERSION=${currentDevInstallerBuildVersion()}`,
      ''
    ].join('\n');
    fs.writeFileSync(path.join(root, 'client-tools', 'fivem-dev.env'), envContent, { mode: 0o600 });
    fs.writeFileSync(path.join(root, 'client-tools', 'install-and-setup.sh'), `#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")"
read -rsp "ZIP/payload-lösenord från portalen: " LEGACY_PAYLOAD_PASSWORD
echo
if ! command -v openssl >/dev/null 2>&1; then
  echo "OpenSSL saknas."
  echo "Installera med ett av dessa kommandon och kör sedan igen:"
  echo "  Ubuntu/Debian: sudo apt update && sudo apt install -y openssl"
  echo "  Fedora/RHEL:   sudo dnf install -y openssl"
  echo "  macOS:         brew install openssl"
  exit 1
fi
tmp_dir="$(mktemp -d)"
cleanup() { rm -rf "$tmp_dir"; }
trap cleanup EXIT
openssl enc -d -aes-256-cbc -pbkdf2 -in payload.tar.gz.enc -out "$tmp_dir/payload.tar.gz" -pass "pass:$LEGACY_PAYLOAD_PASSWORD"
tar -xzf "$tmp_dir/payload.tar.gz" -C "$tmp_dir"
default_workdir="$HOME/legacy-fivem-resources"
read -rp "Var ska resurserna sparas? [$default_workdir]: " LEGACY_SELECTED_WORKDIR
LEGACY_SELECTED_WORKDIR="\${LEGACY_SELECTED_WORKDIR:-$default_workdir}"
if [[ -d "$LEGACY_SELECTED_WORKDIR" && ! -d "$LEGACY_SELECTED_WORKDIR/.git" && -n "$(find "$LEGACY_SELECTED_WORKDIR" -mindepth 1 -maxdepth 1 -print -quit 2>/dev/null)" ]]; then
  base="$LEGACY_SELECTED_WORKDIR/Legacy-Roleplay"
  candidate="$base"
  i=2
  while [[ -e "$candidate" && -n "$(find "$candidate" -mindepth 1 -maxdepth 1 -print -quit 2>/dev/null)" ]]; do
    candidate="$base-$i"
    i=$((i + 1))
  done
  echo "Vald mapp är inte tom. Använder undermapp: $candidate"
  LEGACY_SELECTED_WORKDIR="$candidate"
fi
mkdir -p "$LEGACY_SELECTED_WORKDIR"
sed "s|^LEGACY_WORKDIR=.*|LEGACY_WORKDIR=$LEGACY_SELECTED_WORKDIR|" "$tmp_dir/fivem-dev.env" > "$HOME/.legacy.env"
chmod 600 "$HOME/.legacy.env"
set -a
source "$HOME/.legacy.env"
set +a
if [[ -n "\${LEGACY_INSTALL_CHECK_URL:-}" ]]; then
  machine_source="$(cat /etc/machine-id 2>/dev/null || hostname)"
  machine_hash="$(printf '%s' "$machine_source" | sha256sum | awk '{print $1}')"
  payload="$(printf '{"requestId":"%s","installToken":"%s","giteaUsername":"%s","discordId":"%s","windowsUsername":"%s","hostname":"%s","machineIdHash":"%s","os":"%s","clientVersion":"%s"}' \
    "\${LEGACY_INSTALL_REQUEST_ID:-}" "\${LEGACY_INSTALL_TOKEN:-}" "\${LEGACY_INSTALL_GITEA_USERNAME:-}" "\${LEGACY_INSTALL_DISCORD_ID:-}" "\${USER:-}" "$(hostname)" "$machine_hash" "$(uname -srm)" "\${LEGACY_PACKAGE_BUILD_VERSION:-}")"
  if command -v curl >/dev/null 2>&1; then
    curl -fsS -H "Content-Type: application/json" -d "$payload" "$LEGACY_INSTALL_CHECK_URL" >/dev/null || { echo "Dev-programmet kunde inte verifieras mot portalen."; exit 1; }
  fi
fi
chmod +x "$tmp_dir/legacy" "$tmp_dir/install-legacy-command.sh"
cp "$tmp_dir/legacy" ./legacy
sudo "$tmp_dir/install-legacy-command.sh"
read -rp "Vill du ladda ner hela projektet till vald mapp nu? [J/n]: " LEGACY_PULL_ALL
LEGACY_PULL_ALL="\${LEGACY_PULL_ALL:-J}"
if [[ "$LEGACY_PULL_ALL" =~ ^[JjYy]$ ]]; then
  if [[ ! -d "$LEGACY_SELECTED_WORKDIR/.git" ]]; then
    source "$HOME/.legacy.env"
    git clone --branch "$LEGACY_BRANCH" "$LEGACY_REPO_URL" "$LEGACY_SELECTED_WORKDIR"
  else
    git -C "$LEGACY_SELECTED_WORKDIR" sparse-checkout disable >/dev/null 2>&1 || true
    if git -C "$LEGACY_SELECTED_WORKDIR" remote get-url origin >/dev/null 2>&1; then
      git -C "$LEGACY_SELECTED_WORKDIR" remote set-url origin "$LEGACY_REPO_URL"
    else
      git -C "$LEGACY_SELECTED_WORKDIR" remote add origin "$LEGACY_REPO_URL"
    fi
    git -C "$LEGACY_SELECTED_WORKDIR" pull --ff-only origin "$LEGACY_BRANCH"
  fi
fi
echo "Klart. Resursmapp: $LEGACY_SELECTED_WORKDIR"
`, { mode: 0o755 });
    fs.writeFileSync(path.join(root, 'client-tools', 'install-and-setup.ps1'), `$ErrorActionPreference = "Stop"
function Clear-LegacyCliBeforeInstall {
  $legacyCliDir = Join-Path $env:USERPROFILE "legacy-cli"
  if (Test-Path $legacyCliDir) {
    Write-Host "Rensar gammal Legacy CLI innan installation: $legacyCliDir"
    try {
      Remove-Item -LiteralPath $legacyCliDir -Recurse -Force -ErrorAction Stop
    } catch {
      $backupPath = "$legacyCliDir-old-" + (Get-Date).ToString("yyyyMMddHHmmss")
      Write-Host "Kunde inte radera direkt, flyttar gammal CLI till: $backupPath"
      Move-Item -LiteralPath $legacyCliDir -Destination $backupPath -Force -ErrorAction Stop
    }
  }
}

Clear-LegacyCliBeforeInstall

function ConvertFrom-LegacyEncryptedPayload {
  param(
    [Parameter(Mandatory = $true)][string]$InputPath,
    [Parameter(Mandatory = $true)][string]$OutputPath,
    [Parameter(Mandatory = $true)][string]$Password
  )

  $allBytes = [IO.File]::ReadAllBytes($InputPath)
  if ($allBytes.Length -lt 17) { throw "Krypterad payload är ogiltig." }

  $magic = [Text.Encoding]::ASCII.GetString($allBytes, 0, 8)
  if ($magic -ne "Salted__") { throw "Krypterad payload har okänt format." }

  $salt = New-Object byte[] 8
  [Array]::Copy($allBytes, 8, $salt, 0, 8)

  $cipherBytes = New-Object byte[] ($allBytes.Length - 16)
  [Array]::Copy($allBytes, 16, $cipherBytes, 0, $cipherBytes.Length)

  $kdf = [Security.Cryptography.Rfc2898DeriveBytes]::new($Password, $salt, 10000, [Security.Cryptography.HashAlgorithmName]::SHA256)
  $aes = [Security.Cryptography.Aes]::Create()
  try {
    $keyIv = $kdf.GetBytes(48)
    $key = New-Object byte[] 32
    $iv = New-Object byte[] 16
    [Array]::Copy($keyIv, 0, $key, 0, 32)
    [Array]::Copy($keyIv, 32, $iv, 0, 16)

    $aes.Mode = [Security.Cryptography.CipherMode]::CBC
    $aes.Padding = [Security.Cryptography.PaddingMode]::PKCS7
    $aes.Key = $key
    $aes.IV = $iv

    $decryptor = $aes.CreateDecryptor()
    try {
      $plainBytes = $decryptor.TransformFinalBlock($cipherBytes, 0, $cipherBytes.Length)
      [IO.File]::WriteAllBytes($OutputPath, $plainBytes)
    } finally {
      $decryptor.Dispose()
    }
  } finally {
    $aes.Dispose()
    $kdf.Dispose()
  }
}

function Select-LegacyResourceDirectory {
  $defaultPath = Join-Path $HOME "legacy-fivem-resources"
  while ($true) {
    Write-Host ""
    Write-Host "======================================="
    Write-Host " Legacy Dev Installer - projektmapp"
    Write-Host "======================================="
    Write-Host "1) Välj mapp med fönster"
    Write-Host "2) Skriv sökväg manuellt"
    Write-Host "3) Använd standard: $defaultPath"
    Write-Host "0) Avbryt"
    Write-Host ""
    $choice = Read-Host "Välj 1, 2, 3 eller 0"

    switch ($choice.Trim()) {
      "1" {
        try {
          Add-Type -AssemblyName System.Windows.Forms -ErrorAction Stop
          $dialog = New-Object System.Windows.Forms.FolderBrowserDialog
          $dialog.Description = "Välj var projektet ska laddas ner"
          $dialog.SelectedPath = $defaultPath
          $dialog.ShowNewFolderButton = $true
          $result = $dialog.ShowDialog()
          if ($result -eq [System.Windows.Forms.DialogResult]::OK -and $dialog.SelectedPath) {
            return $dialog.SelectedPath
          }
          Write-Host "Ingen mapp vald."
        } catch {
          Write-Host "Kunde inte öppna mappfönster. Välj alternativ 2 istället."
        }
      }
      "2" {
        $typed = Read-Host "Skriv full sökväg, exempel C:\\Legacy\\resources"
        if (-not [string]::IsNullOrWhiteSpace($typed)) { return $typed.Trim() }
        Write-Host "Sökvägen får inte vara tom."
      }
      "3" { return $defaultPath }
      "0" { throw "Installation avbruten." }
      default { Write-Host "Ogiltigt val." }
    }
  }
}

function Get-LegacyAvailableSubdirectory {
  param(
    [Parameter(Mandatory = $true)][string]$Parent,
    [Parameter(Mandatory = $true)][string]$Name
  )
  $candidate = Join-Path $Parent $Name
  $index = 2
  while ((Test-Path $candidate) -and (Get-ChildItem -LiteralPath $candidate -Force -ErrorAction SilentlyContinue | Select-Object -First 1)) {
    $candidate = Join-Path $Parent ("$Name-$index")
    $index++
  }
  return $candidate
}

function Resolve-LegacyProjectDirectory {
  param([Parameter(Mandatory = $true)][string]$SelectedPath)
  $candidate = [IO.Path]::GetFullPath($SelectedPath)
  while ($true) {
    if (-not (Test-Path $candidate)) { return $candidate }
    if (Test-Path (Join-Path $candidate ".git")) { return $candidate }
    $hasContent = Get-ChildItem -LiteralPath $candidate -Force -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $hasContent) { return $candidate }

    Write-Host ""
    Write-Host "Mappen finns redan och är inte tom:"
    Write-Host "  $candidate"
    Write-Host ""
    Write-Host "1) Skapa en undermapp här automatiskt"
    Write-Host "2) Välj en annan mapp"
    Write-Host "0) Avbryt"
    $choice = Read-Host "Välj 1, 2 eller 0"
    switch ($choice.Trim()) {
      "1" {
        $subdir = Get-LegacyAvailableSubdirectory -Parent $candidate -Name "Legacy-Roleplay"
        Write-Host "Använder: $subdir"
        return $subdir
      }
      "2" { $candidate = [IO.Path]::GetFullPath((Select-LegacyResourceDirectory)) }
      "0" { throw "Installation avbruten." }
      default { Write-Host "Ogiltigt val." }
    }
  }
}

function Select-LegacyDownloadMode {
  while ($true) {
    Write-Host ""
    Write-Host "======================================="
    Write-Host " Vad ska installeraren göra nu?"
    Write-Host "======================================="
    Write-Host "1) Ladda ner hela projektet direkt"
    Write-Host "2) Bara installera verktyget"
    Write-Host "0) Avbryt"
    Write-Host ""
    $choice = Read-Host "Välj 1, 2 eller 0"
    switch ($choice.Trim()) {
      "1" { return "pull-all" }
      "2" { return "install-only" }
      "0" { throw "Installation avbruten." }
      default { Write-Host "Ogiltigt val." }
    }
  }
}

function Write-LegacyEnvFile {
  param(
    [Parameter(Mandatory = $true)][string]$TemplatePath,
    [Parameter(Mandatory = $true)][string]$OutputPath,
    [Parameter(Mandatory = $true)][string]$ResourceDirectory
  )
  $content = Get-Content $TemplatePath -Raw
  $safeDirectory = $ResourceDirectory.Trim()
  $content = [regex]::Replace($content, "(?m)^LEGACY_WORKDIR=.*$", "LEGACY_WORKDIR=$safeDirectory")
  Set-Content -Encoding UTF8 -Path $OutputPath -Value $content
}

function Read-LegacyEnvFile {
  param([Parameter(Mandatory = $true)][string]$Path)
  $values = @{}
  Get-Content $Path | ForEach-Object {
    $line = $_.Trim()
    if (-not $line -or $line.StartsWith("#") -or -not $line.Contains("=")) { return }
    $parts = $line.Split("=", 2)
    $values[$parts[0].Trim()] = $parts[1].Trim()
  }
  return $values
}

function Get-LegacyMachineIdHash {
  $raw = ""
  try {
    $machineGuid = (Get-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Cryptography" -Name MachineGuid -ErrorAction Stop).MachineGuid
    if ($machineGuid) { $raw = "machineguid:$machineGuid" }
  } catch {}
  if (-not $raw) {
    $raw = "fallback:$env:COMPUTERNAME:$env:USERNAME:$env:USERDOMAIN"
  }
  $sha = [Security.Cryptography.SHA256]::Create()
  try {
    $bytes = [Text.Encoding]::UTF8.GetBytes($raw)
    return ([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace("-", "").ToLowerInvariant()
  } finally {
    $sha.Dispose()
  }
}

function Invoke-LegacyInstallerActivation {
  param([Parameter(Mandatory = $true)][string]$EnvPath)
  $envValues = Read-LegacyEnvFile -Path $EnvPath
  $url = $envValues["LEGACY_INSTALL_CHECK_URL"]
  if (-not $url) { return }
  $body = @{
    requestId = $envValues["LEGACY_INSTALL_REQUEST_ID"]
    installToken = $envValues["LEGACY_INSTALL_TOKEN"]
    giteaUsername = $envValues["LEGACY_INSTALL_GITEA_USERNAME"]
    discordId = $envValues["LEGACY_INSTALL_DISCORD_ID"]
    windowsUsername = $env:USERNAME
    hostname = $env:COMPUTERNAME
    machineIdHash = Get-LegacyMachineIdHash
    os = [System.Environment]::OSVersion.VersionString
    clientVersion = $envValues["LEGACY_PACKAGE_BUILD_VERSION"]
  } | ConvertTo-Json -Depth 4
  try {
    $result = Invoke-RestMethod -Method Post -Uri $url -ContentType "application/json" -Body $body -TimeoutSec 15
    if ($result.message) { Write-Host $result.message }
  } catch {
    $message = $_.Exception.Message
    try {
      $reader = New-Object IO.StreamReader($_.Exception.Response.GetResponseStream())
      $detail = $reader.ReadToEnd()
      if ($detail) { $message = $detail }
    } catch {}
    throw "Dev-programmet kunde inte verifieras mot portalen: $message"
  }
}

function Get-LegacyUpdateCachePath {
  param([Parameter(Mandatory = $true)][string]$ConfigPath)
  $base = Split-Path -Parent $ConfigPath
  if (-not $base) { $base = $HOME }
  return (Join-Path $base ".legacy-update-check.json")
}

function Read-LegacyUpdateCache {
  param([Parameter(Mandatory = $true)][string]$Path)
  if (-not (Test-Path $Path)) { return $null }
  try { return (Get-Content -Raw -Path $Path | ConvertFrom-Json) } catch { return $null }
}

function Save-LegacyUpdateCache {
  param(
    [Parameter(Mandatory = $true)][string]$Path,
    [Parameter(Mandatory = $true)]$Result
  )
  try {
    @{
      checkedAt = (Get-Date).ToString("o")
      latestVersion = $Result.latestVersion
      currentVersion = $Result.currentVersion
      updateAvailable = [bool]$Result.updateAvailable
      downloadUrl = $Result.downloadUrl
    } | ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 -Path $Path
  } catch {}
}

function Show-LegacyUpdateResult {
  param(
    [Parameter(Mandatory = $true)]$Result,
    [switch]$Quiet
  )
  if ($Result.updateAvailable) {
    Write-Host ""
    Write-Host "Ny Legacy devprogram-version finns: $($Result.latestVersion)" -ForegroundColor Yellow
    Write-Host "Din version: $($Result.currentVersion)" -ForegroundColor Yellow
    Write-Host "Ladda ner nytt paket i portalen: $($Result.downloadUrl)" -ForegroundColor Yellow
    Write-Host ""
  } elseif (-not $Quiet) {
    Write-Host "Devprogrammet är uppdaterat: $($Result.currentVersion)" -ForegroundColor Green
  }
}

function Invoke-LegacyUpdateCheck {
  param(
    [Parameter(Mandatory = $true)][string]$EnvPath,
    [switch]$Quiet
  )
  $envValues = Read-LegacyEnvFile -Path $EnvPath
  $url = $envValues["LEGACY_INSTALL_UPDATE_URL"]
  if (-not $url) {
    $installUrl = $envValues["LEGACY_INSTALL_CHECK_URL"]
    if ($installUrl) { $url = $installUrl.Replace("/activate", "/check-update") }
  }
  if (-not $url) { return $null }
  $cachePath = Get-LegacyUpdateCachePath -ConfigPath $EnvPath
  $cache = Read-LegacyUpdateCache -Path $cachePath
  if ($Quiet -and $cache -and $cache.checkedAt) {
    try {
      $age = (Get-Date) - ([datetime]$cache.checkedAt)
      if ($age.TotalHours -lt 6) {
        if ($cache.updateAvailable) { Show-LegacyUpdateResult -Result $cache -Quiet }
        return $cache
      }
    } catch {}
  }
  $body = @{
    requestId = $envValues["LEGACY_INSTALL_REQUEST_ID"]
    installToken = $envValues["LEGACY_INSTALL_TOKEN"]
    clientVersion = $envValues["LEGACY_PACKAGE_BUILD_VERSION"]
  } | ConvertTo-Json -Depth 4
  try {
    $result = Invoke-RestMethod -Method Post -Uri $url -ContentType "application/json" -Body $body -TimeoutSec 8
    Save-LegacyUpdateCache -Path $cachePath -Result $result
    Show-LegacyUpdateResult -Result $result -Quiet:$Quiet
    return $result
  } catch {
    if (-not $Quiet) { Write-Host "Kunde inte kontrollera devprogram-update: $($_.Exception.Message)" -ForegroundColor DarkYellow }
    return $null
  }
}

function Pull-LegacyProject {
  param(
    [Parameter(Mandatory = $true)][string]$EnvPath,
    [Parameter(Mandatory = $true)][string]$ResourceDirectory
  )
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    throw "Git saknas. Installera Git for Windows och kör installeraren igen."
  }
  $envValues = Read-LegacyEnvFile -Path $EnvPath
  $repoUrl = $envValues["LEGACY_REPO_URL"]
  $branch = if ($envValues["LEGACY_BRANCH"]) { $envValues["LEGACY_BRANCH"] } else { "main" }
  if (-not $repoUrl) { throw "LEGACY_REPO_URL saknas i config." }

  New-Item -ItemType Directory -Force -Path $ResourceDirectory | Out-Null
  if (-not (Test-Path (Join-Path $ResourceDirectory ".git"))) {
    Remove-Item (Join-Path $ResourceDirectory "LEGACY-SHELL.bat") -Force -ErrorAction SilentlyContinue
    Remove-Item (Join-Path $ResourceDirectory "LEGACY-SHELL.ps1") -Force -ErrorAction SilentlyContinue
    $remainingContent = Get-ChildItem -LiteralPath $ResourceDirectory -Force -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($remainingContent) {
      throw "Vald projektmapp är fortfarande inte tom. Välj mappen ovanför och låt installeraren skapa en undermapp, eller välj en helt tom mapp: $ResourceDirectory"
    }
    git clone --branch $branch $repoUrl $ResourceDirectory
    if ($LASTEXITCODE -ne 0) { throw "Git clone misslyckades." }
  } else {
    git -C $ResourceDirectory sparse-checkout disable 2>$null
    git -C $ResourceDirectory remote get-url origin 1>$null 2>$null
    if ($LASTEXITCODE -ne 0) {
      git -C $ResourceDirectory remote add origin $repoUrl
    } else {
      git -C $ResourceDirectory remote set-url origin $repoUrl
    }
    if ($LASTEXITCODE -ne 0) { throw "Kunde inte uppdatera Gitea-remote." }
    git -C $ResourceDirectory pull --ff-only origin $branch
    if ($LASTEXITCODE -ne 0) { throw "Git pull misslyckades." }
  }
}

function Install-LegacyCommandShortcut {
  param([Parameter(Mandatory = $true)][string]$ResourceDirectory)

  $legacyCliDir = Join-Path $env:USERPROFILE "legacy-cli"
  $legacyCmd = Join-Path $legacyCliDir "legacy.cmd"
  if (-not (Test-Path $legacyCmd)) {
    Write-Host "Varning: legacy.cmd hittades inte i $legacyCliDir"
    return
  }

  if ($env:Path -notlike "*$legacyCliDir*") { $env:Path = "$legacyCliDir;$env:Path" }
  Set-Alias -Name legacy -Value $legacyCmd -Scope Global -Force

  $profilePath = $PROFILE.CurrentUserAllHosts
  $profileDir = Split-Path $profilePath -Parent
  New-Item -ItemType Directory -Force -Path $profileDir | Out-Null
  $profileContent = if (Test-Path $profilePath) { Get-Content $profilePath -Raw } else { "" }
  $profileBlock = @'

# Legacy CLI shortcut
function legacy {
  & "$env:USERPROFILE\\legacy-cli\\legacy.cmd" @args
}
function ldev {
  & "$env:USERPROFILE\\legacy-cli\\ldev.cmd" @args
}
# End Legacy CLI shortcut
'@
  if ($profileContent -notlike "*# Legacy CLI shortcut*") {
    Add-Content -Encoding UTF8 -Path $profilePath -Value $profileBlock
  }

  $shellPs1 = Join-Path $ResourceDirectory "LEGACY-SHELL.ps1"
  $shellBat = Join-Path $ResourceDirectory "LEGACY-SHELL.bat"
  Set-Content -Encoding UTF8 -Path $shellPs1 -Value @'
$legacyCmd = Join-Path $env:USERPROFILE "legacy-cli\\legacy.cmd"
if (-not (Test-Path $legacyCmd)) {
  Write-Host "legacy.cmd hittades inte. Kör STARTA-WINDOWS.bat igen." -ForegroundColor Red
} else {
  function global:legacy {
    & "$env:USERPROFILE\\legacy-cli\\legacy.cmd" @args
  }
  function global:ldev {
    & "$env:USERPROFILE\\legacy-cli\\ldev.cmd" @args
  }
  $legacyCliDir = Join-Path $env:USERPROFILE "legacy-cli"
  if ($env:Path -notlike "*$legacyCliDir*") { $env:Path = "$legacyCliDir;$env:Path" }
  Write-Host "Legacy shell redo. Exempel:" -ForegroundColor Green
  Write-Host '  ldev push lb-phone "Fixat litet"'
}
'@
  Set-Content -Encoding ASCII -Path $shellBat -Value @'
@echo off
cd /d "%~dp0"
powershell -NoExit -ExecutionPolicy Bypass -File "%~dp0LEGACY-SHELL.ps1"
'@
}

$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$password = Read-Host "ZIP/payload-lösenord från portalen" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
$plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
$tmp = Join-Path ([IO.Path]::GetTempPath()) ("legacy-payload-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $tmp | Out-Null
$resourceDirectory = Select-LegacyResourceDirectory
$resourceDirectory = Resolve-LegacyProjectDirectory -SelectedPath $resourceDirectory
New-Item -ItemType Directory -Force -Path $resourceDirectory | Out-Null
try {
  $payload = Join-Path $tmp "payload.tar.gz"
  ConvertFrom-LegacyEncryptedPayload -InputPath (Join-Path $dir "payload.tar.gz.enc") -OutputPath $payload -Password $plain
  tar -xzf $payload -C $tmp
  $legacyEnvPath = Join-Path $env:USERPROFILE ".legacy.env"
  Write-LegacyEnvFile -TemplatePath (Join-Path $tmp "fivem-dev.env") -OutputPath $legacyEnvPath -ResourceDirectory $resourceDirectory
  Invoke-LegacyInstallerActivation -EnvPath $legacyEnvPath
  Copy-Item (Join-Path $tmp "legacy.ps1") (Join-Path $dir "legacy.ps1") -Force
  Copy-Item (Join-Path $tmp "legacy.cmd") (Join-Path $dir "legacy.cmd") -Force
  & (Join-Path $tmp "install-legacy-command.ps1")
  $legacyCliDir = Join-Path $env:USERPROFILE "legacy-cli"
  if ($env:Path -notlike "*$legacyCliDir*") { $env:Path = "$legacyCliDir;$env:Path" }
  $downloadMode = Select-LegacyDownloadMode
  if ($downloadMode -eq "pull-all") {
    Pull-LegacyProject -EnvPath $legacyEnvPath -ResourceDirectory $resourceDirectory
  }
  Install-LegacyCommandShortcut -ResourceDirectory $resourceDirectory
} finally {
  if ($bstr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
  Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
Write-Host "Klart. Resursmapp: $resourceDirectory"
`, { mode: 0o600 });
    const windowsLauncher = `@echo off
setlocal
title Legacy Dev Installer
cd /d "%~dp0"
where powershell >nul 2>nul
if errorlevel 1 (
  echo PowerShell hittades inte. Installera PowerShell eller kor install-and-setup.ps1 manuellt.
  pause
  exit /b 1
)
echo Rensar gammal Legacy CLI...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$p = Join-Path $env:USERPROFILE 'legacy-cli'; if (Test-Path $p) { Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction SilentlyContinue }; if (Test-Path $p) { Rename-Item -LiteralPath $p -NewName ('legacy-cli-old-' + (Get-Date -Format yyyyMMddHHmmss)) -Force -ErrorAction SilentlyContinue }"
echo Startar Legacy Dev Installer...
echo Terminalen halls oppen sa du kan se eventuella fel.
powershell -NoProfile -ExecutionPolicy Bypass -NoExit -File "%CD%\\install-and-setup.ps1"
`;
    fs.writeFileSync(path.join(root, 'client-tools', 'STARTA-INSTALLATION-WINDOWS.cmd'), windowsLauncher, { mode: 0o600 });
    fs.writeFileSync(path.join(root, 'client-tools', 'STARTA-INSTALLATION-WINDOWS.bat'), windowsLauncher, { mode: 0o600 });
    fs.writeFileSync(path.join(root, 'STARTA-WINDOWS.cmd'), `@echo off
setlocal
title Legacy Dev Installer
if not exist "%~dp0client-tools\\install-and-setup.ps1" (
  echo Kunde inte hitta client-tools\\install-and-setup.ps1.
  echo Extrahera hela ZIP-filen forst. Kor inte startfilen direkt inne i ZIP-fonstret.
  pause
  exit /b 1
)
where powershell >nul 2>nul
if errorlevel 1 (
  echo PowerShell hittades inte.
  pause
  exit /b 1
)
echo Rensar gammal Legacy CLI...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$p = Join-Path $env:USERPROFILE 'legacy-cli'; if (Test-Path $p) { Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction SilentlyContinue }; if (Test-Path $p) { Rename-Item -LiteralPath $p -NewName ('legacy-cli-old-' + (Get-Date -Format yyyyMMddHHmmss)) -Force -ErrorAction SilentlyContinue }"
powershell -NoProfile -ExecutionPolicy Bypass -NoExit -File "%~dp0client-tools\\install-and-setup.ps1"
`, { mode: 0o600 });
    fs.writeFileSync(path.join(root, 'STARTA-WINDOWS.bat'), `@echo off
setlocal
title Legacy Dev Installer
if not exist "%~dp0client-tools\\install-and-setup.ps1" (
  echo Kunde inte hitta client-tools\\install-and-setup.ps1.
  echo Extrahera hela ZIP-filen forst. Kor inte startfilen direkt inne i ZIP-fonstret.
  pause
  exit /b 1
)
where powershell >nul 2>nul
if errorlevel 1 (
  echo PowerShell hittades inte.
  pause
  exit /b 1
)
echo Rensar gammal Legacy CLI...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$p = Join-Path $env:USERPROFILE 'legacy-cli'; if (Test-Path $p) { Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction SilentlyContinue }; if (Test-Path $p) { Rename-Item -LiteralPath $p -NewName ('legacy-cli-old-' + (Get-Date -Format yyyyMMddHHmmss)) -Force -ErrorAction SilentlyContinue }"
powershell -NoProfile -ExecutionPolicy Bypass -NoExit -File "%~dp0client-tools\\install-and-setup.ps1"
`, { mode: 0o600 });
    const resetLegacyCliLauncher = `@echo off
setlocal
title Rensa gammal Legacy CLI
where powershell >nul 2>nul
if errorlevel 1 (
  echo PowerShell hittades inte.
  pause
  exit /b 1
)
echo Rensar gammal Legacy CLI...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$p = Join-Path $env:USERPROFILE 'legacy-cli'; if (Test-Path $p) { Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction SilentlyContinue }; if (Test-Path $p) { Rename-Item -LiteralPath $p -NewName ('legacy-cli-old-' + (Get-Date -Format yyyyMMddHHmmss)) -Force -ErrorAction SilentlyContinue }; if (Test-Path $p) { Write-Host 'Kunde inte rensa legacy-cli. Stang terminaler som anvander legacy och prova igen.'; exit 1 } else { Write-Host 'Gammal legacy-cli ar rensad.' }"
pause
`;
    fs.writeFileSync(path.join(root, 'RENSA-GAMMAL-CLI.bat'), resetLegacyCliLauncher, { mode: 0o600 });
    fs.writeFileSync(path.join(root, 'client-tools', 'RENSA-GAMMAL-CLI.bat'), resetLegacyCliLauncher, { mode: 0o600 });
    fs.writeFileSync(path.join(root, 'LÄS-MIG-FÖRST.txt'), [
      'Legacy utvecklarpaket',
      `Version: ${currentDevInstallerBuildVersion()}`,
      '',
      'ZIP-filen är lösenordskrypterad. Lösenordet visas i portalen för rätt användare/admin.',
      '',
      'Windows enklast:',
      '  Dubbelklicka STARTA-WINDOWS.bat',
      '  Den rensar gammal legacy-cli innan ny version installeras.',
      '  Välj mapp där projektet ska hamna.',
      '  Välj 1 om installeraren ska ladda ner hela projektet direkt.',
      '',
      'Om gammal CLI fastnar:',
      '  Dubbelklicka RENSA-GAMMAL-CLI.bat och kör sedan STARTA-WINDOWS.bat igen.',
      '',
      'Windows alternativ:',
      '  STARTA-WINDOWS.cmd',
      '  eller client-tools\\STARTA-INSTALLATION-WINDOWS.bat',
      '',
      'Linux/macOS:',
      '  cd client-tools && ./install-and-setup.sh',
      '',
      'Windows PowerShell:',
      '  cd client-tools',
      '  powershell -ExecutionPolicy Bypass -File .\\install-and-setup.ps1',
      '',
      'Efter installation:',
      `  Version i paketet: ${currentDevInstallerBuildVersion()}`,
      '  ldev doctor',
      '  ldev list',
      '  ldev pull',
      '  ldev push <resource> "commit message"',
      '  ldev push-here "commit message"',
      '  ldev push-all "commit message"',
      '',
      'legacy fungerar också, men ldev är säkrast om en gammal legacy ligger kvar i PATH.',
      '',
      'Token i paketet är personlig. Dela inte zip-filen.'
    ].join('\n'));
    const devProgramReadmePath = path.join(__dirname, '..', 'README-DEV-PROGRAM.md');
    if (fs.existsSync(devProgramReadmePath)) {
      fs.copyFileSync(devProgramReadmePath, path.join(root, 'README-DEV-PROGRAM.md'));
    }
    execFileSync('tar', [
      '-czf',
      path.join(root, 'client-tools', 'payload.tar.gz'),
      '-C',
      path.join(root, 'client-tools'),
      'legacy',
      'legacy.ps1',
      'legacy.cmd',
      'ldev.cmd',
      'install-legacy-command.sh',
      'install-legacy-command.ps1',
      'fivem-dev.env',
      'legacy-package-metadata.json'
    ], { timeout: 20_000 });
    execFileSync('openssl', [
      'enc',
      '-aes-256-cbc',
      '-pbkdf2',
      '-salt',
      '-in',
      path.join(root, 'client-tools', 'payload.tar.gz'),
      '-out',
      path.join(root, 'client-tools', 'payload.tar.gz.enc'),
      '-pass',
      `pass:${packagePassword}`
    ], { timeout: 20_000 });
    for (const filename of [
      'legacy',
      'legacy.ps1',
      'legacy.cmd',
      'ldev.cmd',
      'install-legacy-command.sh',
      'install-legacy-command.ps1',
      'fivem-dev.env',
      'fivem-dev.example.env',
      'legacy-package-metadata.json',
      'payload.tar.gz'
    ]) {
      fs.rmSync(path.join(root, 'client-tools', filename), { force: true });
    }
    const filename = `legacy-devprogram-${currentDevInstallerBuildVersion()}-request-${request.id}.zip`;
    const output = zipPathSafe(filename);
    fs.rmSync(output, { force: true });
    execFileSync('zip', ['-qr', '-P', packagePassword, output, '.'], { cwd: root, timeout: 20_000 });
    fs.chmodSync(output, 0o600);
    return { filename, packagePassword, installToken };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function revokeGiteaAccessToken(username, tokenName) {
  const cleanUsername = String(username || '').toLowerCase().trim();
  const cleanTokenName = String(tokenName || '').trim();
  if (!cleanUsername || !cleanTokenName || !fs.existsSync(GITEA_SQLITE_PATH)) return false;
  const giteaDb = new DatabaseSync(GITEA_SQLITE_PATH);
  try {
    const user = giteaDb.prepare('SELECT id FROM user WHERE lower_name = ? OR name = ?').get(cleanUsername, cleanUsername);
    if (!user?.id) return false;
    const result = giteaDb.prepare('DELETE FROM access_token WHERE uid = ? AND name = ?').run(user.id, cleanTokenName);
    return Number(result.changes || 0) > 0;
  } finally {
    giteaDb.close();
  }
}

async function revokeDevInstallerRequest(row, actor = null, reason = 'Spärrad') {
  if (!row?.id) throw new Error('Installer request saknas.');
  if (row.package_filename) {
    fs.rmSync(zipPathSafe(row.package_filename), { force: true });
  }
  if (row.gitea_username && row.gitea_token_name) {
    try {
      revokeGiteaAccessToken(row.gitea_username, row.gitea_token_name);
    } catch (error) {
      console.warn(`Could not revoke installer token for request ${row.id}:`, error.message);
    }
  }
  if (row.gitea_username) {
    await giteaAdminRequest(`${giteaRepoPath()}/collaborators/${encodeURIComponent(row.gitea_username)}`, { method: 'DELETE' }).catch(() => null);
  }
  db.prepare(`
    UPDATE dev_installer_requests
    SET status = 'revoked',
        package_filename = '',
        package_password_encrypted = '',
        install_token_encrypted = '',
        revoked_at = CURRENT_TIMESTAMP,
        revoked_by = ?,
        revoked_reason = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(actor?.id || null, String(reason || 'Spärrad').slice(0, 500), row.id);
  writeAuditLog(
    actor,
    'dev-installer-revoke',
    'dev_installer_request',
    String(row.id),
    `Spärrade dev-program för ${row.requested_by_name || row.gitea_username || row.user_id}: ${String(reason || 'Spärrad').slice(0, 220)}`
  );
  return true;
}

function supersedeInstallerRequests(userId) {
  const oldRows = db.prepare(`
    SELECT *
    FROM dev_installer_requests
    WHERE user_id = ? AND status IN ('pending', 'approved')
  `).all(userId);
  for (const row of oldRows) {
    if (row.package_filename) {
      fs.rmSync(zipPathSafe(row.package_filename), { force: true });
    }
    if (row.gitea_username && row.gitea_token_name) {
      try {
        revokeGiteaAccessToken(row.gitea_username, row.gitea_token_name);
      } catch (error) {
        console.warn(`Could not revoke old installer token for request ${row.id}:`, error.message);
      }
    }
  }
  db.prepare(`
    UPDATE dev_installer_requests
    SET status = 'superseded',
        package_filename = '',
        package_password_encrypted = '',
        install_token_encrypted = '',
        superseded_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
    WHERE user_id = ? AND status IN ('pending', 'approved')
  `).run(userId);
}

async function refreshDevInstallerPackageIfStale(row) {
  if (!row) return row;
  const packagePath = row.package_filename ? zipPathSafe(row.package_filename) : '';
  const isCurrent = installerVersionOnly(row.package_build_version) === currentDevInstallerBuildVersion() && packagePath && fs.existsSync(packagePath);
  if (isCurrent) return row;

  const username = String(row.gitea_username || devInstallerUsername(row)).trim();
  if (!username) throw new Error('Gitea-användare saknas för installerpaketet.');
  await giteaAdminRequest(`/users/${encodeURIComponent(username)}`);
  await ensureGiteaRepoWriteAccess(username);

  const oldPackagePassword = row.package_password_encrypted
    ? decryptInstallerSecret(row.package_password_encrypted)
    : '';
  const oldInstallToken = row.install_token_encrypted
    ? decryptInstallerSecret(row.install_token_encrypted)
    : '';
  const oldPackageFilename = row.package_filename || '';
  const oldTokenName = row.gitea_token_name || '';
  const tokenName = `legacy-dev-${row.discord_id || row.requested_by_discord_id || row.user_id}-${Date.now()}`;
  const token = generateGiteaDeveloperToken(username, tokenName);

  try {
    const packageBuild = buildDevInstallerPackage(row, { username, token, tokenName }, {
      packagePassword: oldPackagePassword || undefined,
      installToken: oldInstallToken || undefined
    });
    if (oldPackageFilename && oldPackageFilename !== packageBuild.filename) {
      fs.rmSync(zipPathSafe(oldPackageFilename), { force: true });
    }
    if (oldTokenName) {
      try {
        revokeGiteaAccessToken(username, oldTokenName);
      } catch (error) {
        console.warn(`Could not revoke stale installer token for request ${row.id}:`, error.message);
      }
    }
    db.prepare(`
      UPDATE dev_installer_requests
      SET gitea_username = ?,
          gitea_token_name = ?,
          package_filename = ?,
          package_password_encrypted = ?,
          package_build_version = ?,
          install_token_encrypted = ?,
          error = '',
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      username,
      tokenName,
      packageBuild.filename,
      encryptInstallerSecret(packageBuild.packagePassword),
      currentDevInstallerBuildVersion(),
      encryptInstallerSecret(packageBuild.installToken),
      row.id
    );
    return db.prepare(`
      SELECT dev_installer_requests.*, users.discord_id, users.username, users.global_name
      FROM dev_installer_requests
      JOIN users ON users.id = dev_installer_requests.user_id
      WHERE dev_installer_requests.id = ?
    `).get(row.id);
  } catch (error) {
    try {
      revokeGiteaAccessToken(username, tokenName);
    } catch (revokeError) {
      console.warn(`Could not revoke failed fresh installer token for request ${row.id}:`, revokeError.message);
    }
    throw error;
  }
}

async function reviewDevInstallerRequest(requestId, decision, reviewer) {
  const request = db.prepare(`
    SELECT dev_installer_requests.*, users.discord_id, users.username, users.global_name
    FROM dev_installer_requests
    JOIN users ON users.id = dev_installer_requests.user_id
    WHERE dev_installer_requests.id = ?
  `).get(requestId);
  if (!request) throw new Error('Installerförfrågan hittades inte.');
  if (request.status !== 'pending') return request;
  if (decision !== 'approved') {
    db.prepare(`
      UPDATE dev_installer_requests
      SET status = 'denied', reviewed_by_discord_id = ?, reviewed_by_name = ?,
          reviewed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(reviewer.discordId || '', reviewer.name || '', request.id);
    return db.prepare('SELECT * FROM dev_installer_requests WHERE id = ?').get(request.id);
  }
  let giteaAccess = null;
  try {
    giteaAccess = await ensureGiteaDeveloperAccess(request);
    const packageBuild = buildDevInstallerPackage(request, giteaAccess);
    db.prepare(`
      UPDATE dev_installer_requests
      SET status = 'approved', reviewed_by_discord_id = ?, reviewed_by_name = ?,
          reviewed_at = CURRENT_TIMESTAMP, gitea_username = ?, gitea_token_name = ?,
          package_filename = ?, package_password_encrypted = ?, package_build_version = ?,
          install_token_encrypted = ?,
          error = '', updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      reviewer.discordId || '',
      reviewer.name || '',
      giteaAccess.username,
      giteaAccess.tokenName,
      packageBuild.filename,
      encryptInstallerSecret(packageBuild.packagePassword),
      currentDevInstallerBuildVersion(),
      encryptInstallerSecret(packageBuild.installToken),
      request.id
    );
  } catch (error) {
    db.prepare(`
      UPDATE dev_installer_requests
      SET error = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(String(error.message || error).slice(0, 1000), request.id);
    throw error;
  }
  return {
    ...db.prepare('SELECT * FROM dev_installer_requests WHERE id = ?').get(request.id),
    gitea_initial_password: giteaAccess?.initialPassword || '',
    gitea_login_url: giteaAccess?.loginUrl || giteaLoginUrl()
  };
}

async function handleGiteaWebhook(req, res) {
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
  if (!verifyGiteaSignature(rawBody, req.get('X-Gitea-Signature'))) {
    return res.status(401).json({ error: 'Ogiltig Gitea-signatur' });
  }
  let payload;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return res.status(400).json({ error: 'Ogiltig webhook-JSON' });
  }
  const eventType = String(req.get('X-Gitea-Event') || payload?.event || 'unknown');
  const eventId = String(req.get('X-Gitea-Delivery') || payload?.delivery || `${eventType}:${Date.now()}:${randomBytes(6).toString('hex')}`);
  const action = String(payload?.action || '');
  const taskId = extractGiteaTaskId(payload);
  try {
    db.prepare(`
      INSERT OR IGNORE INTO gitea_webhook_events (event_id, event_type, action, task_id, delivery_json)
      VALUES (?, ?, ?, ?, ?)
    `).run(eventId, eventType, action, taskId || null, JSON.stringify({
      sender: payload?.sender?.login || '',
      issue: payload?.issue?.number || null,
      pull_request: payload?.pull_request?.number || null
    }));
  } catch (error) {
    console.warn('Could not store Gitea webhook event:', error.message);
  }
  if (!taskId) return res.json({ ok: true, linked: false });

  const task = db.prepare('SELECT * FROM dev_tasks WHERE id = ?').get(taskId);
  if (!task) return res.json({ ok: true, linked: false });

  if (eventType === 'pull_request' && payload?.pull_request) {
    const pr = payload.pull_request;
    const merged = Boolean(pr.merged || action === 'merged');
    const state = merged ? 'merged' : String(pr.state || (action === 'closed' ? 'closed' : 'open'));
    const nextStatus = merged ? 'testing' : (state === 'open' && task.status === 'todo' ? 'development' : task.status);
    db.prepare(`
      UPDATE dev_tasks
      SET gitea_pr_number = ?, gitea_pr_url = ?, gitea_pr_state = ?,
          gitea_last_event_at = CURRENT_TIMESTAMP,
          status = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      Number(pr.number || 0) || task.gitea_pr_number,
      pr.html_url || task.gitea_pr_url || '',
      state,
      nextStatus,
      taskId
    );
  } else if (eventType === 'issues' && payload?.issue) {
    db.prepare(`
      UPDATE dev_tasks
      SET gitea_issue_id = COALESCE(gitea_issue_id, ?),
          gitea_issue_number = COALESCE(gitea_issue_number, ?),
          gitea_issue_url = COALESCE(NULLIF(gitea_issue_url, ''), ?),
          gitea_issue_state = ?,
          gitea_last_event_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      Number(payload.issue.id || 0) || null,
      Number(payload.issue.number || 0) || null,
      payload.issue.html_url || '',
      payload.issue.state || action || '',
      taskId
    );
  } else if (eventType === 'push') {
    const actions = await latestGiteaActionsStatus();
    db.prepare(`
      UPDATE dev_tasks
      SET gitea_actions_status = ?, gitea_last_event_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(actions.status || 'Push mottagen', taskId);
  }

  return res.json({ ok: true, linked: true, taskId });
}

const criticalAlertCooldowns = new Map();
const SYSTEM_ALERT_WEBHOOK_SETTING_KEY = 'discord_system_alert_webhook_url';

function directSystemAlertTarget() {
  let config = {};
  try {
    config = getDiscordBotConfig();
  } catch {}
  const savedWebhookUrl = db.prepare('SELECT value FROM portal_settings WHERE key = ?').get(SYSTEM_ALERT_WEBHOOK_SETTING_KEY)?.value || '';
  return {
    webhookUrl: DISCORD_SYSTEM_ALERT_WEBHOOK_URL || String(savedWebhookUrl || '').trim(),
    channelId: String(config?.channels?.systemAlertChannelId || SYSTEM_ALERT_CHANNEL_ID || '').trim(),
    developerRoleId: String(config?.roles?.systemAlertDeveloperRoleId || process.env.SYSTEM_ALERT_DEVELOPER_ROLE_ID || '1264697741049597972').trim()
  };
}

async function ensureSystemAlertWebhookUrl(channelId) {
  const token = String(process.env.DISCORD_BOT_TOKEN || '').trim();
  if (!token || !channelId) return '';
  const headers = { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' };
  const existingResponse = await fetch(`${DISCORD_API_BASE_URL}/channels/${channelId}/webhooks`, {
    headers,
    signal: AbortSignal.timeout(8000)
  });
  if (existingResponse.ok) {
    const webhooks = await existingResponse.json().catch(() => []);
    const existing = Array.isArray(webhooks)
      ? webhooks.find((webhook) => webhook?.name === 'Legacy Portal Watchdog' && webhook?.id && webhook?.token)
      : null;
    if (existing) {
      const url = `${DISCORD_API_BASE_URL}/webhooks/${existing.id}/${existing.token}`;
      db.prepare(`
        INSERT INTO portal_settings (key, value, updated_by, updated_at)
        VALUES (?, ?, NULL, CURRENT_TIMESTAMP)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
      `).run(SYSTEM_ALERT_WEBHOOK_SETTING_KEY, url);
      return url;
    }
  }

  const createResponse = await fetch(`${DISCORD_API_BASE_URL}/channels/${channelId}/webhooks`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ name: 'Legacy Portal Watchdog' }),
    signal: AbortSignal.timeout(8000)
  });
  if (!createResponse.ok) {
    const detail = await createResponse.text().catch(() => '');
    throw new Error(`kunde inte skapa Discord-webhook (${createResponse.status})${detail ? `: ${detail.slice(0, 500)}` : ''}`);
  }
  const webhook = await createResponse.json();
  if (!webhook?.id || !webhook?.token) throw new Error('Discord returnerade ingen webhook-token');
  const url = `${DISCORD_API_BASE_URL}/webhooks/${webhook.id}/${webhook.token}`;
  db.prepare(`
    INSERT INTO portal_settings (key, value, updated_by, updated_at)
    VALUES (?, ?, NULL, CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
  `).run(SYSTEM_ALERT_WEBHOOK_SETTING_KEY, url);
  return url;
}

async function sendDirectDiscordSystemAlert(severity, title, description, options = {}) {
  const critical = severity === 'critical';
  let { webhookUrl, channelId, developerRoleId } = directSystemAlertTarget();
  const token = String(process.env.DISCORD_BOT_TOKEN || '').trim();
  if (!webhookUrl && channelId && token) {
    try {
      webhookUrl = await ensureSystemAlertWebhookUrl(channelId);
    } catch (error) {
      console.warn('Could not create/reuse Discord system alert webhook, falling back to bot-token message:', error.message);
    }
  }
  const copies = critical ? 3 : 1;
  const content = critical ? '@everyone' : (developerRoleId ? `<@&${developerRoleId}>` : '');
  const payload = {
    username: 'Legacy Portal Watchdog',
    content,
    allowed_mentions: critical
      ? { parse: ['everyone'] }
      : developerRoleId ? { parse: [], roles: [developerRoleId] } : { parse: [] },
    embeds: [{
      author: { name: critical ? 'KRITISK SYSTEMALERT' : 'SYSTEMVARNING' },
      title: String(title || '').slice(0, 256),
      description: String(description || '').slice(0, 3500),
      color: critical ? 0xff2d2d : 0xffa500,
      footer: { text: options.footer || 'Skickat direkt från portalen, inte via boten' },
      timestamp: new Date().toISOString()
    }]
  };

  let lastError = null;
  for (let index = 0; index < copies; index += 1) {
    try {
      const response = webhookUrl
        ? await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(8000)
        })
        : token && channelId
          ? await fetch(`${DISCORD_API_BASE_URL}/channels/${channelId}/messages`, {
            method: 'POST',
            headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(8000)
          })
          : null;
      if (!response) throw new Error('DISCORD_SYSTEM_ALERT_WEBHOOK_URL eller DISCORD_BOT_TOKEN + systemAlertChannelId saknas');
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`Discord direct alert failed (${response.status})${detail ? `: ${detail.slice(0, 500)}` : ''}`);
      }
    } catch (error) {
      lastError = error;
      break;
    }
  }
  if (lastError) throw lastError;
  return { sent: true, via: webhookUrl ? 'webhook' : 'discord-rest' };
}

async function sendSystemAlert(severity, title, description) {
  const now = Date.now();
  const cooldownKey = `${severity}:${String(title || '').trim().toLowerCase()}`;
  if (severity === 'critical') {
    const cooldownUntil = criticalAlertCooldowns.get(cooldownKey) || 0;
    if (cooldownUntil > now) {
      console.warn(`Suppressed duplicate critical alert "${title}" for ${Math.ceil((cooldownUntil - now) / 1000)} more seconds`);
      return { sent: false, suppressed: true, retryAfter: Math.ceil((cooldownUntil - now) / 1000) };
    }
    criticalAlertCooldowns.set(cooldownKey, now + 10 * 60_000);
    void sendNtfyCriticalAlert(title, description, { cooldownKey: `system:${cooldownKey}` })
      .catch((error) => console.warn('Could not send ntfy critical alert:', error.message));
  }
  try {
    const result = await legacyBotRequest('/actions/system-alert', {
      method: 'POST',
      body: JSON.stringify({
        severity,
        title: String(title || '').slice(0, 256),
        description: String(description || '').slice(0, 3500)
      })
    });
    if (!result) {
      console.error('System alert was not sent because LEGACY_BOT_API_URL is not configured');
      if (severity === 'critical') criticalAlertCooldowns.delete(cooldownKey);
    }
    return { sent: Boolean(result), suppressed: false };
  } catch (error) {
    console.error('Could not send system alert through Legacy bot:', error.message);
    try {
      const fallback = await sendDirectDiscordSystemAlert(severity, title, description);
      return { sent: true, suppressed: false, fallback: fallback.via };
    } catch (fallbackError) {
      console.error('Could not send direct Discord system alert:', fallbackError.message);
      if (severity === 'critical') criticalAlertCooldowns.delete(cooldownKey);
      return { sent: false, suppressed: false, error: fallbackError.message };
    }
  }
}

const legacyBotHealthMonitor = {
  started: false,
  failures: 0,
  incidentOpen: false,
  lastCheckedAt: null,
  lastOkAt: null,
  lastError: ''
};

async function checkLegacyBotHealthFromPortal() {
  if (!String(process.env.LEGACY_BOT_API_URL || '').trim()) return;
  legacyBotHealthMonitor.lastCheckedAt = new Date().toISOString();
  try {
    const health = await legacyBotRequest('/health');
    if (!health?.ready) throw new Error(health?.bot ? `Boten är inte redo (${health.bot})` : 'Boten är inte redo');
    legacyBotHealthMonitor.failures = 0;
    legacyBotHealthMonitor.lastError = '';
    legacyBotHealthMonitor.lastOkAt = new Date().toISOString();
    if (legacyBotHealthMonitor.incidentOpen) {
      legacyBotHealthMonitor.incidentOpen = false;
      await sendDirectDiscordSystemAlert(
        'warning',
        'Legacy-boten är online igen',
        `Portalen når bot-API:t igen.\nBot: ${health.bot || 'okänd'}\nTid: ${legacyBotHealthMonitor.lastOkAt}`,
        { footer: 'Recovery skickad direkt från portalen' }
      ).catch((error) => console.warn('Could not send bot recovery alert:', error.message));
    }
  } catch (error) {
    legacyBotHealthMonitor.failures += 1;
    legacyBotHealthMonitor.lastError = String(error.message || error).slice(0, 500);
    const threshold = Math.max(1, Number(process.env.LEGACY_BOT_DOWN_FAILURE_THRESHOLD || 2));
    if (legacyBotHealthMonitor.failures < threshold || legacyBotHealthMonitor.incidentOpen) return;
    legacyBotHealthMonitor.incidentOpen = true;
    void sendNtfyCriticalAlert(
      'Legacy-boten är nere',
      [
        'Portalen kan inte nå Legacy-botens interna healthcheck.',
        `Fel: ${legacyBotHealthMonitor.lastError}`,
        `Misslyckade kontroller: ${legacyBotHealthMonitor.failures}`,
        `Tid: ${legacyBotHealthMonitor.lastCheckedAt}`
      ].join('\n'),
      { cooldownKey: 'portal:legacy-bot-down' }
    ).catch((alertError) => console.warn('Could not send ntfy bot down alert:', alertError.message));
    await sendDirectDiscordSystemAlert(
      'critical',
      'Legacy-boten är nere',
      [
        'Portalen kan inte nå Legacy-botens interna healthcheck.',
        `Fel: ${legacyBotHealthMonitor.lastError}`,
        `Misslyckade kontroller: ${legacyBotHealthMonitor.failures}`,
        `Tid: ${legacyBotHealthMonitor.lastCheckedAt}`,
        '',
        'Det här larmet skickas direkt från hemsidan och fungerar även när botprocessen är nere.'
      ].join('\n'),
      { footer: 'Bot down alert skickad direkt från portalen' }
    ).catch((alertError) => console.error('Could not send bot down alert:', alertError.message));
  }
}

function startLegacyBotHealthMonitor() {
  if (legacyBotHealthMonitor.started) return;
  legacyBotHealthMonitor.started = true;
  const intervalSeconds = Math.max(15, Number(process.env.LEGACY_BOT_HEALTH_CHECK_SECONDS || 30));
  const initialDelaySeconds = Math.max(10, Number(process.env.LEGACY_BOT_HEALTH_INITIAL_DELAY_SECONDS || 45));
  setTimeout(() => void checkLegacyBotHealthFromPortal(), initialDelaySeconds * 1000).unref();
  setInterval(() => void checkLegacyBotHealthFromPortal(), intervalSeconds * 1000).unref();
}

async function getDiscordMemberRoles(discordId) {
  const token = process.env.DISCORD_BOT_TOKEN;
  const guildId = process.env.DISCORD_GUILD_ID;
  if (!token || !guildId) return [];

  try {
    try {
      const botMember = await legacyBotRequest(`/guild/members/${discordId}`);
      if (botMember) return Array.isArray(botMember.member?.roles) ? botMember.member.roles : [];
    } catch (error) {
      console.warn('Legacy bot API unavailable for role lookup, using Discord REST fallback:', error.message);
    }
    const member = await discordFetch(`${DISCORD_API_BASE_URL}/guilds/${guildId}/members/${discordId}`, {
      headers: { Authorization: `Bot ${token}` }
    });
    return Array.isArray(member.roles) ? member.roles : [];
  } catch (error) {
    console.warn('Could not fetch Discord roles. Login still continues:', error.message);
    return [];
  }
}

async function getDiscordMemberRolesStrict(discordId) {
  const token = String(process.env.DISCORD_BOT_TOKEN || '');
  const guildId = String(process.env.DISCORD_GUILD_ID || '');
  if (!token || !guildId) throw new Error('Discord-boten eller guild-ID är inte konfigurerad');
  try {
    const botMember = await legacyBotRequest(`/guild/members/${discordId}`);
    if (botMember) return Array.isArray(botMember.member?.roles) ? botMember.member.roles : [];
  } catch (error) {
    console.warn('Legacy bot API unavailable during role refresh, using Discord REST fallback:', error.message);
  }
  const response = await fetch(`${DISCORD_API_BASE_URL}/guilds/${guildId}/members/${discordId}`, {
    headers: { Authorization: `Bot ${token}` },
    signal: AbortSignal.timeout(8000)
  });
  if (response.status === 404) return [];
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Discord role refresh failed (${response.status})${detail ? `: ${detail}` : ''}`);
  }
  const member = await response.json();
  return Array.isArray(member.roles) ? member.roles : [];
}

function persistDiscordRoles(user, roles) {
  const normalizedRoles = [...new Set(roles.map(String))].sort();
  db.prepare(`
    UPDATE users
    SET roles_json = ?,
        whitelisted = ?,
        is_admin = ?,
        is_developer = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(
    JSON.stringify(normalizedRoles),
    toIntBool(isWhitelistedFromRoles(normalizedRoles)),
    toIntBool(isAdminFromRoles(user.discord_id, normalizedRoles)),
    toIntBool(isDeveloperFromRoles(user.discord_id, normalizedRoles)),
    user.id
  );
  return db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
}

function whitelistRoleId() {
  return [...splitIds(process.env.WHITELIST_ROLE_ID), ...splitIds(process.env.WHITELIST_ROLE_IDS)][0] || '';
}

async function setDiscordWhitelistRole(discordId, enabled) {
  const token = String(process.env.DISCORD_BOT_TOKEN || '');
  const guildId = String(process.env.DISCORD_GUILD_ID || '');
  const roleId = whitelistRoleId();
  if (!token || !guildId || !roleId) {
    throw new Error('DISCORD_BOT_TOKEN, DISCORD_GUILD_ID och WHITELIST_ROLE_ID måste vara konfigurerade.');
  }
  const botResult = await legacyBotRequest('/actions/whitelist', {
    method: 'POST',
    body: JSON.stringify({ discordId, roleId, enabled })
  });
  if (botResult) return roleId;
  const response = await fetch(
    `${DISCORD_API_BASE_URL}/guilds/${guildId}/members/${discordId}/roles/${roleId}`,
    {
      method: enabled ? 'PUT' : 'DELETE',
      headers: {
        Authorization: `Bot ${token}`,
        'X-Audit-Log-Reason': encodeURIComponent(enabled ? 'Whitelist application accepted' : 'Whitelist application denied')
      },
      signal: AbortSignal.timeout(8000)
    }
  );
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Discord nekade rolländringen (${response.status})${detail ? `: ${detail}` : ''}`);
  }
  return roleId;
}

async function sendWhitelistAcceptedDm(discordId, characterName) {
  const token = String(process.env.DISCORD_BOT_TOKEN || '');
  if (!token) throw new Error('DISCORD_BOT_TOKEN saknas');
  const headers = { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' };
  const configured = String(process.env.WHITELIST_ACCEPTED_DM_MESSAGE || '').trim();
  const content = (configured || [
    '🎉 Din whitelistansökan till Legacy har blivit godkänd!',
    characterName ? `Karaktär: **${characterName}**` : '',
    'Du har fått whitelistrollen och kan nu gå med i serverkön via portalen.',
    BASE_URL
  ].filter(Boolean).join('\n')).slice(0, 2000);
  const botResult = await legacyBotRequest('/actions/dm', {
    method: 'POST',
    body: JSON.stringify({ discordId, content })
  });
  if (botResult) return;
  const channelResponse = await fetch(`${DISCORD_API_BASE_URL}/users/@me/channels`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ recipient_id: discordId }),
    signal: AbortSignal.timeout(8000)
  });
  if (!channelResponse.ok) throw new Error(`kunde inte öppna DM-kanal (${channelResponse.status})`);
  const channel = await channelResponse.json();
  if (!channel?.id) throw new Error('Discord returnerade ingen DM-kanal');
  const messageResponse = await fetch(`${DISCORD_API_BASE_URL}/channels/${channel.id}/messages`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
    signal: AbortSignal.timeout(8000)
  });
  if (!messageResponse.ok) throw new Error(`Discord kunde inte leverera DM (${messageResponse.status})`);
}

async function sendWhitelistDeniedDm(discordId, characterName, adminNote) {
  const token = String(process.env.DISCORD_BOT_TOKEN || '');
  if (!token) throw new Error('DISCORD_BOT_TOKEN saknas');
  const headers = { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' };
  const configured = String(process.env.WHITELIST_DENIED_DM_MESSAGE || '').trim();
  const content = (configured || [
    'Din whitelistansökan till Legacy har blivit nekad.',
    characterName ? `Karaktär: **${characterName}**` : '',
    adminNote ? `Kommentar från personalen: ${adminNote}` : '',
    'Du kan se beslutet och skicka en ny ansökan via portalen.',
    BASE_URL
  ].filter(Boolean).join('\n')).slice(0, 2000);
  const botResult = await legacyBotRequest('/actions/dm', {
    method: 'POST',
    body: JSON.stringify({ discordId, content })
  });
  if (botResult) return;
  const channelResponse = await fetch(`${DISCORD_API_BASE_URL}/users/@me/channels`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ recipient_id: discordId }),
    signal: AbortSignal.timeout(8000)
  });
  if (!channelResponse.ok) throw new Error(`kunde inte öppna DM-kanal (${channelResponse.status})`);
  const channel = await channelResponse.json();
  if (!channel?.id) throw new Error('Discord returnerade ingen DM-kanal');
  const messageResponse = await fetch(`${DISCORD_API_BASE_URL}/channels/${channel.id}/messages`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
    signal: AbortSignal.timeout(8000)
  });
  if (!messageResponse.ok) throw new Error(`Discord kunde inte leverera DM (${messageResponse.status})`);
}

async function sendDiscordDm(discordId, content) {
  const cleanContent = String(content || '').trim().slice(0, 2000);
  if (!cleanContent) throw new Error('DM-meddelandet är tomt.');
  let botError = '';
  try {
    const botResult = await legacyBotRequest('/actions/dm', {
      method: 'POST',
      body: JSON.stringify({ discordId, content: cleanContent })
    });
    if (botResult) return { ok: true, via: 'bot-api' };
  } catch (error) {
    botError = String(error.message || error);
  }

  const token = String(process.env.DISCORD_BOT_TOKEN || '');
  if (!token) throw new Error(botError || 'LEGACY_BOT_API_URL eller DISCORD_BOT_TOKEN saknas för DM.');
  const headers = { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' };
  const channelResponse = await fetch(`${DISCORD_API_BASE_URL}/users/@me/channels`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ recipient_id: discordId }),
    signal: AbortSignal.timeout(8000)
  });
  if (!channelResponse.ok) throw new Error(`kunde inte öppna DM-kanal (${channelResponse.status})`);
  const channel = await channelResponse.json();
  if (!channel?.id) throw new Error('Discord returnerade ingen DM-kanal');
  const messageResponse = await fetch(`${DISCORD_API_BASE_URL}/channels/${channel.id}/messages`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ content: cleanContent, allowed_mentions: { parse: [] } }),
    signal: AbortSignal.timeout(8000)
  });
  if (!messageResponse.ok) throw new Error(`Discord kunde inte leverera DM (${messageResponse.status})`);
  return { ok: true, via: 'discord-api' };
}

async function setConfiguredDiscordRole(discordId, roleId, enabled, reason = 'Portal owner role update') {
  const token = String(process.env.DISCORD_BOT_TOKEN || '');
  const guildId = String(process.env.DISCORD_GUILD_ID || '');
  if (!token || !guildId || !roleId) return { skipped: true, reason: 'Discord-roll eller bot-token saknas.' };
  const response = await fetch(
    `${DISCORD_API_BASE_URL}/guilds/${guildId}/members/${discordId}/roles/${roleId}`,
    {
      method: enabled ? 'PUT' : 'DELETE',
      headers: {
        Authorization: `Bot ${token}`,
        'X-Audit-Log-Reason': encodeURIComponent(reason)
      },
      signal: AbortSignal.timeout(8000)
    }
  );
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Discord kunde inte ${enabled ? 'ge' : 'ta bort'} rollen (${response.status})${detail ? `: ${detail}` : ''}`);
  }
  return { ok: true };
}

async function sendDevProgramGiteaDm({ discordId, username, initialPassword, loginUrl, installerUrl, reason = 'access' }) {
  if (!discordId) throw new Error('Discord-ID saknas för DM.');
  if (!username || !initialPassword) throw new Error('Gitea-login saknas för DM.');
  const intro = reason === 'reset'
    ? '🔐 Din Gitea-inloggning för Legacy har uppdaterats.'
    : '✅ Du har fått tillgång till Legacy dev-programmet.';
  const content = [
    intro,
    '',
    'Gitea-inloggning:',
    `Länk: ${loginUrl || giteaLoginUrl()}`,
    `Användarnamn: ${username}`,
    `Första lösenord/kod: ${initialPassword}`,
    '',
    'Du måste byta lösenord första gången du loggar in.',
    'Dela inte lösenordet eller installerpaketet med någon.',
    '',
    `Dev-program / installerare: ${installerUrl || `${CLIENT_ORIGIN}/admin/dev-installer`}`
  ].join('\n');
  return sendDiscordDm(discordId, content);
}

let discordGuildSyncUntil = 0;
let discordGuildSyncPromise = null;

async function syncDiscordGuildMembers() {
  const token = process.env.DISCORD_BOT_TOKEN;
  const guildId = process.env.DISCORD_GUILD_ID;
  if (!token || !guildId || discordGuildSyncUntil > Date.now()) return;
  if (discordGuildSyncPromise) return discordGuildSyncPromise;

  discordGuildSyncPromise = (async () => {
    let botGuild = null;
    try {
      botGuild = await legacyBotRequest('/guild/members');
    } catch (error) {
      console.warn('Legacy bot API unavailable for guild sync, using Discord REST fallback:', error.message);
    }
    let after = '';
    for (let page = 0; page < 10; page += 1) {
      const query = new URLSearchParams({ limit: '1000' });
      if (after) query.set('after', after);
      const members = botGuild
        ? (page === 0 ? botGuild.members : [])
        : await discordFetch(
        `${DISCORD_API_BASE_URL}/guilds/${guildId}/members?${query}`,
        {
          headers: { Authorization: `Bot ${token}` },
          signal: AbortSignal.timeout(8000)
        }
        );
      if (!Array.isArray(members)) break;

      const syncPage = db.transaction(() => {
        const upsert = db.prepare(`
          INSERT INTO users (
            discord_id, username, global_name, avatar, roles_json,
            whitelisted, is_admin, is_developer
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(discord_id) DO UPDATE SET
            username = excluded.username,
            global_name = excluded.global_name,
            avatar = excluded.avatar,
            roles_json = excluded.roles_json,
            whitelisted = CASE
              WHEN excluded.whitelisted = 1 THEN 1
              ELSE users.whitelisted
            END,
            is_admin = excluded.is_admin,
            is_developer = excluded.is_developer,
            updated_at = CURRENT_TIMESTAMP
        `);

        for (const member of members) {
          const discordUser = member?.user;
          if (!discordUser?.id || discordUser.bot) continue;
          const roles = Array.isArray(member.roles) ? member.roles : [];
          upsert.run(
            discordUser.id,
            discordUser.username || '',
            member.nick || discordUser.global_name || discordUser.username || 'Discord user',
            discordUser.avatar || null,
            JSON.stringify(roles),
            toIntBool(isWhitelistedFromRoles(roles)),
            toIntBool(isAdminFromRoles(discordUser.id, roles)),
            toIntBool(isDeveloperFromRoles(discordUser.id, roles))
          );
        }
      });
      syncPage();

      if (members.length < 1000) break;
      after = members[members.length - 1]?.user?.id || '';
      if (!after) break;
    }
    discordGuildSyncUntil = Date.now() + 120_000;
  })().finally(() => {
    discordGuildSyncPromise = null;
  });

  return discordGuildSyncPromise;
}

function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Du är inte inloggad' });
  next();
}

const serverRoleChecks = new Map();

async function freshAuthorizedUser(req, capability) {
  let user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
  if (!user) return { user: null, unavailable: false };
  const cachedUntil = serverRoleChecks.get(Number(user.id)) || 0;
  if (cachedUntil <= Date.now()) {
    try {
      const roles = await getDiscordMemberRolesStrict(user.discord_id);
      user = persistDiscordRoles(user, roles);
      serverRoleChecks.set(Number(user.id), Date.now() + 60_000);
    } catch (error) {
      console.error(`Kunde inte verifiera Discord-roller för ${user.discord_id}:`, error.message);
      return { user: null, unavailable: true };
    }
  }
  return { user: roleFlags(user)[capability] ? user : null, unavailable: false };
}

function hasEnabledTwoFactor(userId) {
  if (!userId) return false;
  const row = db.prepare(`
    SELECT enabled_at FROM user_two_factor WHERE user_id = ? AND enabled_at IS NOT NULL
  `).get(userId);
  return Boolean(row?.enabled_at);
}

function internalRoleRequiresTwoFactor(user) {
  if (!user) return false;
  const flags = roleFlags(user);
  return Boolean(
    flags.canManageTickets
    || flags.canAccessAdmin
    || flags.canAccessDev
    || flags.isOwner
    || flags.isHeadOfDevelopment
  );
}

function internalTwoFactorStatus(user) {
  const required = internalRoleRequiresTwoFactor(user);
  const enabled = required ? hasEnabledTwoFactor(user?.id) : false;
  return {
    twoFactorRequiredForInternalTools: required,
    hasTwoFactorEnabled: enabled,
    requiresTwoFactorSetup: required && !enabled
  };
}

function isTwoFactorBootstrapRoute(req) {
  return String(req.path || '') === '/api/admin/two-factor'
    || String(req.path || '').startsWith('/api/admin/two-factor/');
}

function requireInternalTwoFactor(req, res, next) {
  if (!internalRoleRequiresTwoFactor(req.currentUser)) return next();
  if (hasEnabledTwoFactor(req.currentUser.id)) return next();
  if (isTwoFactorBootstrapRoute(req)) return next();
  return res.status(428).json({
    code: 'TWO_FACTOR_SETUP_REQUIRED',
    redirectTo: '/admin/two-factor',
    error: 'Tvåfaktor krävs innan du kan använda staff-, admin-, owner- eller utvecklarverktyg.'
  });
}

async function requireAdmin(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Du är inte inloggad' });
  const result = await freshAuthorizedUser(req, 'canAccessAdmin');
  if (result.unavailable) return res.status(503).json({ error: 'Discord-rollerna kunde inte verifieras just nu' });
  if (!result.user) return res.status(403).json({ error: 'Endast administratörer har åtkomst' });
  req.currentUser = result.user;
  return requireInternalTwoFactor(req, res, next);
}

async function requireOwner(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Du är inte inloggad' });
  let user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
  if (!user) return res.status(401).json({ error: 'Du är inte inloggad' });
  const cachedUntil = serverRoleChecks.get(Number(user.id)) || 0;
  if (cachedUntil <= Date.now()) {
    try {
      const roles = await getDiscordMemberRolesStrict(user.discord_id);
      user = persistDiscordRoles(user, roles);
      serverRoleChecks.set(Number(user.id), Date.now() + 60_000);
    } catch (error) {
      console.error(`Kunde inte verifiera Discord-roller för ${user.discord_id}:`, error.message);
      return res.status(503).json({ error: 'Discord-rollerna kunde inte verifieras just nu' });
    }
  }
  const flags = roleFlags(user);
  if (!flags.isOwner) return res.status(403).json({ error: 'Endast ägare har åtkomst' });
  req.currentUser = user;
  return requireInternalTwoFactor(req, res, next);
}

async function requireDeveloper(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Du är inte inloggad' });
  const result = await freshAuthorizedUser(req, 'canAccessDev');
  if (result.unavailable) return res.status(503).json({ error: 'Discord-rollerna kunde inte verifieras just nu' });
  if (!result.user) return res.status(403).json({ error: 'Endast utvecklare har åtkomst' });
  req.currentUser = result.user;
  return requireInternalTwoFactor(req, res, next);
}

async function requireStaff(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Du är inte inloggad' });
  const result = await freshAuthorizedUser(req, 'canManageTickets');
  if (result.unavailable) return res.status(503).json({ error: 'Discord-rollerna kunde inte verifieras just nu' });
  if (!result.user) return res.status(403).json({ error: 'Endast personal har åtkomst' });
  req.currentUser = result.user;
  return requireInternalTwoFactor(req, res, next);
}

async function requireStaffOrDeveloper(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Du är inte inloggad' });
  let user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
  if (!user) return res.status(401).json({ error: 'Du är inte inloggad' });
  const cachedUntil = serverRoleChecks.get(Number(user.id)) || 0;
  if (cachedUntil <= Date.now()) {
    try {
      const roles = await getDiscordMemberRolesStrict(user.discord_id);
      user = persistDiscordRoles(user, roles);
      serverRoleChecks.set(Number(user.id), Date.now() + 60_000);
    } catch (error) {
      console.error(`Kunde inte verifiera Discord-roller för ${user.discord_id}:`, error.message);
      return res.status(503).json({ error: 'Discord-rollerna kunde inte verifieras just nu' });
    }
  }
  const flags = roleFlags(user);
  if (!flags.canManageTickets && !flags.canAccessDev) {
    return res.status(403).json({ error: 'Endast personal eller utvecklare har åtkomst' });
  }
  req.currentUser = user;
  return requireInternalTwoFactor(req, res, next);
}

const base32Alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function encodeBase32(bytes) {
  let bits = '';
  for (const byte of bytes) bits += byte.toString(2).padStart(8, '0');
  let result = '';
  for (let index = 0; index < bits.length; index += 5) {
    result += base32Alphabet[Number.parseInt(bits.slice(index, index + 5).padEnd(5, '0'), 2)];
  }
  return result;
}

function decodeBase32(value) {
  const normalized = String(value || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const character of normalized) {
    const index = base32Alphabet.indexOf(character);
    if (index < 0) throw new Error('Ogiltig 2FA-hemlighet');
    bits += index.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) {
    bytes.push(Number.parseInt(bits.slice(index, index + 8), 2));
  }
  return Buffer.from(bytes);
}

function twoFactorEncryptionKey() {
  const source = String(process.env.TWO_FACTOR_ENCRYPTION_KEY || process.env.SESSION_SECRET || '');
  if (!source) throw new Error('TWO_FACTOR_ENCRYPTION_KEY eller SESSION_SECRET måste konfigureras');
  return scryptSync(source, 'legacy-portal-two-factor-v1', 32);
}

function encryptTwoFactorSecret(secret) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', twoFactorEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64url')).join('.');
}

function decryptTwoFactorSecret(value) {
  const [ivValue, tagValue, encryptedValue] = String(value || '').split('.');
  if (!ivValue || !tagValue || !encryptedValue) throw new Error('Den krypterade 2FA-hemligheten är ogiltig');
  const decipher = createDecipheriv('aes-256-gcm', twoFactorEncryptionKey(), Buffer.from(ivValue, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagValue, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedValue, 'base64url')),
    decipher.final()
  ]).toString('utf8');
}

function totpAtStep(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac('sha1', decodeBase32(secret)).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = ((digest[offset] & 0x7f) << 24)
    | ((digest[offset + 1] & 0xff) << 16)
    | ((digest[offset + 2] & 0xff) << 8)
    | (digest[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

function matchingTotpStep(secret, code) {
  const normalized = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(normalized)) return null;
  const currentStep = Math.floor(Date.now() / 30_000);
  for (const step of [currentStep, currentStep - 1, currentStep + 1]) {
    const expected = Buffer.from(totpAtStep(secret, step));
    const received = Buffer.from(normalized);
    if (expected.length === received.length && timingSafeEqual(expected, received)) return step;
  }
  return null;
}

function matchingTotpStepLoose(secret, code) {
  const normalized = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(normalized)) return null;
  const currentStep = Math.floor(Date.now() / 30_000);
  for (const offset of [0, -1, 1, -2, 2, -3, 3, -4, 4]) {
    const step = currentStep + offset;
    const expected = Buffer.from(totpAtStep(secret, step));
    const received = Buffer.from(normalized);
    if (expected.length === received.length && timingSafeEqual(expected, received)) return step;
  }
  return null;
}

function recoveryCodeHash(code) {
  const pepper = String(process.env.TWO_FACTOR_ENCRYPTION_KEY || process.env.SESSION_SECRET || '');
  return createHash('sha256').update(`${pepper}:${String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '')}`).digest('hex');
}

function createRecoveryCodes() {
  return Array.from({ length: 8 }, () => {
    const value = randomBytes(5).toString('hex').toUpperCase();
    return `${value.slice(0, 5)}-${value.slice(5)}`;
  });
}

function consumeTwoFactorCode(userId, input) {
  const row = db.prepare(`
    SELECT * FROM user_two_factor WHERE user_id = ? AND enabled_at IS NOT NULL
  `).get(userId);
  if (!row) return { ok: false, error: 'Aktivera tvåfaktorsautentisering innan du kan göra känsliga åtgärder.' };

  const value = String(input || '').trim();
  const secret = decryptTwoFactorSecret(row.secret_encrypted);
  const matchedStep = matchingTotpStep(secret, value);
  if (matchedStep !== null) {
    if (matchedStep <= Number(row.last_used_step ?? -1)) {
      return { ok: false, error: 'Authenticator-koden har redan använts. Vänta på nästa kod.' };
    }
    const result = db.prepare(`
      UPDATE user_two_factor
      SET last_used_step = ?, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ? AND last_used_step < ?
    `).run(matchedStep, userId, matchedStep);
    return result.changes ? { ok: true, recovery: false } : { ok: false, error: 'Authenticator-koden har redan använts.' };
  }

  const hashes = safeJson(row.recovery_codes_json, []);
  const suppliedHash = recoveryCodeHash(value);
  const recoveryIndex = hashes.findIndex((hash) => {
    const expected = Buffer.from(String(hash));
    const received = Buffer.from(suppliedHash);
    return expected.length === received.length && timingSafeEqual(expected, received);
  });
  if (recoveryIndex < 0) return { ok: false, error: 'Authenticator- eller återställningskoden är felaktig.' };
  hashes.splice(recoveryIndex, 1);
  db.prepare(`
    UPDATE user_two_factor SET recovery_codes_json = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?
  `).run(JSON.stringify(hashes), userId);
  return { ok: true, recovery: true, remainingRecoveryCodes: hashes.length };
}

const sensitiveConfirmations = new Map();
const twoFactorFailureBuckets = new Map();
const allowedSensitiveActions = new Set([
  'discord-ban',
  'ban-review-decision',
  'ip-ban',
  'revoke-ip-ban',
  'delete-warning',
  'delete-staff-note',
  'delete-announcement',
  'restore-backup',
  'owner-portal-config',
  'fivem-config-save'
]);
const twoFactorRequiredActions = new Set(['discord-ban', 'ban-review-decision', 'ip-ban', 'owner-portal-config', 'fivem-config-save']);
const strictTwoFactorLockoutActions = new Set(['owner-portal-config', 'fivem-config-save']);

function twoFactorFailureKey(userId, action, targetId) {
  return `${Number(userId) || 0}:${String(action || '')}:${String(targetId || '')}`;
}

function twoFactorLockoutConfig() {
  return {
    maxAttempts: clampInt(process.env.SENSITIVE_2FA_MAX_ATTEMPTS, 2, 10, 2),
    lockoutMs: Math.max(60_000, Number(process.env.SENSITIVE_2FA_LOCKOUT_MS || 10 * 60_000))
  };
}

function getTwoFactorLockout(userId, action, targetId) {
  const key = twoFactorFailureKey(userId, action, targetId);
  const bucket = twoFactorFailureBuckets.get(key);
  if (!bucket) return { locked: false, key };
  const now = Date.now();
  if (Number(bucket.lockedUntil || 0) > now) {
    return {
      locked: true,
      key,
      retryAfter: Math.max(1, Math.ceil((Number(bucket.lockedUntil) - now) / 1000))
    };
  }
  if (Number(bucket.resetAt || 0) <= now) twoFactorFailureBuckets.delete(key);
  return { locked: false, key };
}

function registerTwoFactorFailure(userId, action, targetId) {
  const { maxAttempts, lockoutMs } = twoFactorLockoutConfig();
  const key = twoFactorFailureKey(userId, action, targetId);
  const now = Date.now();
  const current = twoFactorFailureBuckets.get(key);
  const failedAttempts = Number(current?.failedAttempts || 0) + 1;
  const locked = failedAttempts >= maxAttempts;
  const lockedUntil = locked ? now + lockoutMs : 0;
  twoFactorFailureBuckets.set(key, {
    failedAttempts,
    lockedUntil,
    resetAt: locked ? lockedUntil : now + lockoutMs
  });
  return {
    locked,
    failedAttempts,
    attemptsRemaining: Math.max(0, maxAttempts - failedAttempts),
    retryAfter: locked ? Math.ceil(lockoutMs / 1000) : 0
  };
}

function clearTwoFactorFailures(userId, action, targetId) {
  twoFactorFailureBuckets.delete(twoFactorFailureKey(userId, action, targetId));
}

setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of twoFactorFailureBuckets) {
    if (Number(bucket.resetAt || 0) <= now && Number(bucket.lockedUntil || 0) <= now) {
      twoFactorFailureBuckets.delete(key);
    }
  }
}, 60_000).unref();

function consumeSensitiveConfirmation(req, action, targetId) {
  const token = String(req.body?.confirmationToken || req.get('X-Action-Confirmation') || '');
  const confirmation = sensitiveConfirmations.get(token);
  sensitiveConfirmations.delete(token);
  if (!confirmation) return false;
  return confirmation.userId === Number(req.session.userId)
    && confirmation.action === action
    && confirmation.targetId === String(targetId)
    && confirmation.expiresAt > Date.now();
}

function requireSensitiveConfirmation(action, targetId) {
  return (req, res, next) => {
    const resolvedTarget = typeof targetId === 'function' ? targetId(req) : targetId;
    if (!consumeSensitiveConfirmation(req, action, resolvedTarget)) {
      return res.status(428).json({ error: 'Åtgärden kräver en ny säkerhetsbekräftelse.' });
    }
    next();
  };
}

app.post(
  '/api/staff/action-confirmations',
  requireStaff,
  actorRateLimit({ windowMs: 10 * 60_000, max: 20, prefix: 'sensitive-confirm' }),
  (req, res) => {
    const action = String(req.body.action || '');
    const targetId = String(req.body.targetId || '');
    if (!allowedSensitiveActions.has(action) || !targetId) {
      return res.status(400).json({ error: 'Ogiltig säkerhetsbekräftelse.' });
    }
    if (twoFactorRequiredActions.has(action)) {
      const strictLockout = strictTwoFactorLockoutActions.has(action);
      if (strictLockout) {
        const lockout = getTwoFactorLockout(req.currentUser.id, action, targetId);
        if (lockout.locked) {
          res.set('Retry-After', String(lockout.retryAfter));
          return res.status(429).json({
            error: `För många felaktiga Authenticator-koder. Försök igen om ${lockout.retryAfter} sekunder.`,
            retryAfter: lockout.retryAfter
          });
        }
      }
      const verification = consumeTwoFactorCode(req.currentUser.id, req.body.twoFactorCode);
      if (!verification.ok) {
        if (strictLockout) {
          const failure = registerTwoFactorFailure(req.currentUser.id, action, targetId);
          if (failure.locked) {
            try {
              writeAuditLog(
                req.currentUser,
                'two-factor-lockout',
                'portal',
                targetId,
                'Två felaktiga 2FA-försök vid hemsideändring',
                { action, targetId, failedAttempts: failure.failedAttempts, retryAfter: failure.retryAfter }
              );
            } catch (error) {
              console.warn('Could not write 2FA lockout audit log:', error.message);
            }
            res.set('Retry-After', String(failure.retryAfter));
            return res.status(429).json({
              error: `Två felaktiga Authenticator-koder. Hemsideändringar är låsta i ${failure.retryAfter} sekunder.`,
              retryAfter: failure.retryAfter
            });
          }
          return res.status(403).json({
            error: `${verification.error} Du har ${failure.attemptsRemaining} försök kvar innan timeout.`
          });
        }
        return res.status(403).json({ error: verification.error });
      }
      if (strictLockout) clearTwoFactorFailures(req.currentUser.id, action, targetId);
    }
    const token = randomBytes(32).toString('hex');
    const expiresAt = Date.now() + 5 * 60_000;
    sensitiveConfirmations.set(token, {
      userId: Number(req.session.userId),
      action,
      targetId,
      expiresAt
    });
    res.json({ token, expiresAt: new Date(expiresAt).toISOString() });
  }
);

app.get('/api/admin/two-factor', requireStaff, (req, res) => {
  const row = db.prepare(`
    SELECT enabled_at, recovery_codes_json FROM user_two_factor WHERE user_id = ?
  `).get(req.currentUser.id);
  res.json({
    enabled: Boolean(row?.enabled_at),
    enabledAt: row?.enabled_at || null,
    recoveryCodesRemaining: row?.enabled_at ? safeJson(row.recovery_codes_json, []).length : 0
  });
});

app.post(
  '/api/admin/two-factor/setup',
  requireStaff,
  actorRateLimit({ windowMs: 60 * 60_000, max: 5, prefix: 'two-factor-setup' }),
  async (req, res) => {
    try {
      const existing = db.prepare('SELECT enabled_at FROM user_two_factor WHERE user_id = ?').get(req.currentUser.id);
      if (existing?.enabled_at) return res.status(409).json({ error: 'Tvåfaktorsautentisering är redan aktiverad.' });
      const secret = encodeBase32(randomBytes(20));
      db.prepare(`
        INSERT INTO user_two_factor (user_id, secret_encrypted, recovery_codes_json, last_used_step)
        VALUES (?, ?, '[]', -1)
        ON CONFLICT(user_id) DO UPDATE SET
          secret_encrypted = excluded.secret_encrypted,
          recovery_codes_json = '[]',
          last_used_step = -1,
          enabled_at = NULL,
          created_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
      `).run(req.currentUser.id, encryptTwoFactorSecret(secret));
      const accountName = req.currentUser.global_name || req.currentUser.username || req.currentUser.discord_id;
      const otpauthUrl = `otpauth://totp/${encodeURIComponent(`Legacy Portal:${accountName}`)}?secret=${secret}&issuer=${encodeURIComponent('Legacy Portal')}&algorithm=SHA1&digits=6&period=30`;
      const qrCode = await QRCode.toDataURL(otpauthUrl, {
        errorCorrectionLevel: 'M',
        margin: 2,
        width: 320
      });
      res.json({ secret, otpauthUrl, qrCode });
    } catch (error) {
      res.status(500).json({ error: `2FA-registreringen kunde inte startas: ${error.message}` });
    }
  }
);

app.post(
  '/api/admin/two-factor/enable',
  requireStaff,
  actorRateLimit({ windowMs: 15 * 60_000, max: 10, prefix: 'two-factor-enable' }),
  (req, res) => {
    const row = db.prepare(`
      SELECT * FROM user_two_factor WHERE user_id = ? AND enabled_at IS NULL
    `).get(req.currentUser.id);
    if (!row) return res.status(400).json({ error: 'Starta en ny 2FA-registrering först.' });
    const secret = decryptTwoFactorSecret(row.secret_encrypted);
    const matchedStep = matchingTotpStep(secret, req.body.code);
    if (matchedStep === null) return res.status(400).json({ error: 'Authenticator-koden är felaktig.' });
    const recoveryCodes = createRecoveryCodes();
    db.prepare(`
      UPDATE user_two_factor
      SET enabled_at = CURRENT_TIMESTAMP,
          recovery_codes_json = ?,
          last_used_step = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `).run(JSON.stringify(recoveryCodes.map(recoveryCodeHash)), matchedStep, req.currentUser.id);
    res.json({ ok: true, recoveryCodes });
  }
);

setInterval(() => {
  const now = Date.now();
  for (const [token, confirmation] of sensitiveConfirmations) {
    if (confirmation.expiresAt <= now) sensitiveConfirmations.delete(token);
  }
}, 60_000).unref();

function canAccessTicket(user, ticket) {
  if (!user || !ticket) return false;
  const flags = roleFlags(user);
  if (ticket.status === 'closed' && ticket.category !== 'bug') return flags.canAccessAdmin;
  if (ticket.user_id === user.id) return true;
  if (ticket.category === 'bug') return flags.canAccessDev;
  return flags.canManageTickets;
}

function canManageTicket(user, ticket) {
  if (!user || !ticket) return false;
  const flags = roleFlags(user);
  if (ticket.category === 'bug') return flags.canAccessDev;
  return flags.canManageTickets;
}

async function requireWhitelist(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Du är inte inloggad' });
  const result = await freshAuthorizedUser(req, 'canAccessWhitelist');
  if (result.unavailable) return res.status(503).json({ error: 'Discord-rollerna kunde inte verifieras just nu' });
  if (!result.user) return res.status(403).json({ error: 'Endast vitlistade användare har åtkomst' });
  req.currentUser = result.user;
  return next();
}

function getViewer(userId) {
  if (!userId) return null;
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const viewer = getPublicUser(user);
  if (!viewer) return null;
  const portalConfig = getPortalOwnerConfig();
  const activeDevProgram = activeDevInstallerRequestForUser(user.id);
  const twoFactorStatus = internalTwoFactorStatus(user);
  return {
    ...viewer,
    ...twoFactorStatus,
    hasApprovedDevProgram: Boolean(activeDevProgram),
    canAccessFivemConfigs: canAccessFivemConfigs(user),
    devProgramAccess: activeDevProgram
      ? {
        id: activeDevProgram.id,
        status: activeDevProgram.status,
        giteaUsername: activeDevProgram.gitea_username || '',
        packageBuildVersion: activeDevProgram.package_build_version || '',
        firstSeenAt: activeDevProgram.first_seen_at,
        lastSeenAt: activeDevProgram.last_seen_at,
        approvedAt: activeDevProgram.reviewed_at || activeDevProgram.created_at
      }
      : null,
    portalSettings: {
      general: portalConfig.general,
      security: portalConfig.security
    },
    portalPageAccess: portalPageAccessForViewer(viewer, portalConfig)
  };
}

function toIntBool(v) {
  return v ? 1 : 0;
}

function sanitizeContentHtml(value) {
  return sanitizeHtml(String(value || ''), {
    allowedTags: [
      'h1', 'h2', 'h3', 'h4', 'p', 'br', 'hr',
      'strong', 'b', 'em', 'i', 'u', 's',
      'ul', 'ol', 'li', 'blockquote', 'code', 'pre',
      'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td'
    ],
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel']
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }, true)
    }
  });
}

const moderationEvidenceDir = process.env.MODERATION_EVIDENCE_DIR
  ? path.resolve(process.env.MODERATION_EVIDENCE_DIR)
  : path.join(__dirname, '..', 'data', 'moderation-evidence');
fs.mkdirSync(moderationEvidenceDir, { recursive: true });
const announcementMediaDir = process.env.ANNOUNCEMENT_MEDIA_DIR
  ? path.resolve(process.env.ANNOUNCEMENT_MEDIA_DIR)
  : path.join(__dirname, '..', 'data', 'announcement-media');
fs.mkdirSync(announcementMediaDir, { recursive: true });
const databaseBackupDir = process.env.DATABASE_BACKUP_DIR
  ? path.resolve(process.env.DATABASE_BACKUP_DIR)
  : path.join(__dirname, '..', 'data', 'backups');
fs.mkdirSync(databaseBackupDir, { recursive: true });

function cleanupDatabaseSidecars(databaseFile) {
  const walPath = `${databaseFile}-wal`;
  const shmPath = `${databaseFile}-shm`;
  try {
    const walExists = fs.existsSync(walPath);
    const walIsEmpty = !walExists || fs.statSync(walPath).size === 0;
    if (!walIsEmpty) return;
    fs.rmSync(walPath, { force: true });
    fs.rmSync(shmPath, { force: true });
  } catch (error) {
    console.warn(`Kunde inte rensa SQLite-sidofiler för ${path.basename(databaseFile)}:`, error.message);
  }
}

function verifyDatabaseBackup(filename) {
  const backupPath = path.resolve(databaseBackupDir, filename);
  if (path.dirname(backupPath) !== path.resolve(databaseBackupDir) || !fs.existsSync(backupPath)) {
    throw new Error('Backupfilen saknas efter skapandet');
  }
  const verificationDb = new DatabaseSync(backupPath, { readOnly: true });
  try {
    const checks = verificationDb.prepare('PRAGMA quick_check').all();
    const healthy = checks.length > 0 && checks.every((row) => Object.values(row)[0] === 'ok');
    if (!healthy) throw new Error('SQLite quick_check rapporterade en skadad backup');

    const requiredTables = ['users', 'applications', 'tickets', 'audit_logs', 'user_two_factor'];
    const existingTables = new Set(verificationDb.prepare(`
      SELECT name FROM sqlite_master WHERE type = 'table'
    `).all().map((row) => row.name));
    const missingTables = requiredTables.filter((table) => !existingTables.has(table));
    if (missingTables.length) {
      throw new Error(`Backupen saknar tabeller: ${missingTables.join(', ')}`);
    }
    // Force SQLite to read data pages from the most central table as an
    // additional guard against a file that only has a valid schema.
    verificationDb.prepare('SELECT COUNT(*) AS count FROM users').get();
    return true;
  } finally {
    verificationDb.close();
  }
}

function runBackupRestoreDrill(backupId, filename) {
  const startedAt = Date.now();
  const sourcePath = path.resolve(databaseBackupDir, filename);
  if (path.dirname(sourcePath) !== path.resolve(databaseBackupDir) || !fs.existsSync(sourcePath)) {
    throw new Error('Backupfilen saknas och kan inte provåterställas');
  }

  const temporaryDir = fs.mkdtempSync(path.join(os.tmpdir(), 'legacy-restore-drill-'));
  const restoredPath = path.join(temporaryDir, 'restored.db');
  let restoredDb;
  try {
    fs.copyFileSync(sourcePath, restoredPath);
    fs.chmodSync(restoredPath, 0o600);
    restoredDb = new DatabaseSync(restoredPath);
    restoredDb.exec('PRAGMA journal_mode = DELETE');
    const checks = restoredDb.prepare('PRAGMA integrity_check').all();
    if (!checks.length || !checks.every((row) => Object.values(row)[0] === 'ok')) {
      throw new Error('Integritetskontrollen misslyckades i den återställda testdatabasen');
    }
    const tableCount = Number(restoredDb.prepare(`
      SELECT COUNT(*) AS count
      FROM sqlite_master
      WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
    `).get().count || 0);
    const userCount = Number(restoredDb.prepare('SELECT COUNT(*) AS count FROM users').get().count || 0);

    // Verify that the restored copy is writable without retaining test data.
    restoredDb.exec('BEGIN IMMEDIATE');
    try {
      restoredDb.exec(`
        CREATE TABLE __legacy_restore_drill (value TEXT NOT NULL);
        INSERT INTO __legacy_restore_drill (value) VALUES ('ok');
      `);
      const probe = restoredDb.prepare('SELECT value FROM __legacy_restore_drill LIMIT 1').get();
      if (probe?.value !== 'ok') throw new Error('Skrivtestet misslyckades');
    } finally {
      restoredDb.exec('ROLLBACK');
    }

    const durationMs = Date.now() - startedAt;
    db.prepare(`
      UPDATE database_backups
      SET drill_status = 'passed',
          drill_checked_at = CURRENT_TIMESTAMP,
          drill_error = NULL,
          drill_duration_ms = ?
      WHERE id = ?
    `).run(durationMs, backupId);
    return { ok: true, checkedAt: new Date().toISOString(), durationMs, tableCount, userCount };
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    db.prepare(`
      UPDATE database_backups
      SET drill_status = 'failed',
          drill_checked_at = CURRENT_TIMESTAMP,
          drill_error = ?,
          drill_duration_ms = ?
      WHERE id = ?
    `).run(String(error.message || error).slice(0, 1000), durationMs, backupId);
    Sentry.captureException(error, { tags: { subsystem: 'backup-restore-drill' }, extra: { backupId, filename } });
    throw error;
  } finally {
    try {
      restoredDb?.close();
    } catch {}
    fs.rmSync(temporaryDir, { recursive: true, force: true });
  }
}

async function createDatabaseBackup(kind = 'automatic', createdBy = null) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `legacy-${timestamp}-${randomBytes(4).toString('hex')}.db`;
  const destination = path.join(databaseBackupDir, filename);
  try {
    await sqliteBackup(db, destination);
    fs.chmodSync(destination, 0o600);
    const standaloneDb = new DatabaseSync(destination);
    try {
      standaloneDb.exec('PRAGMA journal_mode = DELETE');
    } finally {
      standaloneDb.close();
    }
    cleanupDatabaseSidecars(destination);
    verifyDatabaseBackup(filename);
  } catch (error) {
    try {
      fs.rmSync(destination, { force: true });
      cleanupDatabaseSidecars(destination);
    } catch {}
    throw new Error(`Backupverifieringen misslyckades: ${error.message}`);
  }
  const sizeBytes = fs.statSync(destination).size;
  const result = db.prepare(`
    INSERT INTO database_backups (filename, size_bytes, kind, created_by)
    VALUES (?, ?, ?, ?)
  `).run(filename, sizeBytes, kind, createdBy);
  pruneDatabaseBackups();
  return {
    id: Number(result.lastInsertRowid),
    filename,
    size_bytes: sizeBytes,
    kind,
    verified: true,
    created_at: new Date().toISOString()
  };
}

function pruneDatabaseBackups() {
  const retention = Math.max(3, Math.min(100, Number(process.env.DATABASE_BACKUP_RETENTION || 20)));
  const oldBackups = db.prepare(`
    SELECT id, filename FROM database_backups
    WHERE status = 'ready'
    ORDER BY created_at DESC, id DESC
    LIMIT -1 OFFSET ?
  `).all(retention);
  for (const item of oldBackups) {
    try {
      fs.rmSync(path.join(databaseBackupDir, item.filename), { force: true });
      cleanupDatabaseSidecars(path.join(databaseBackupDir, item.filename));
      db.prepare('DELETE FROM database_backups WHERE id = ?').run(item.id);
    } catch (error) {
      console.warn(`Could not prune backup ${item.filename}:`, error.message);
    }
  }
}

function restoreDatabaseBackup(filename) {
  if (!/^legacy-[a-zA-Z0-9.-]+\.db$/.test(filename)) throw new Error('Ogiltigt backupnamn');
  const sourcePath = path.resolve(databaseBackupDir, filename);
  if (path.dirname(sourcePath) !== path.resolve(databaseBackupDir) || !fs.existsSync(sourcePath)) {
    throw new Error('Backupfilen hittades inte');
  }
  const source = new DatabaseSync(sourcePath, { readOnly: true });
  const tables = [
    'users',
    'applications',
    'tickets',
    'ticket_messages',
    'ticket_staff_assignments',
    'dev_tasks',
    'dev_task_assignees',
    'dev_task_comments',
    'gitea_webhook_events',
    'dev_installer_requests',
    'dev_changelogs',
    'dev_notes',
    'player_warnings',
    'discord_bans',
    'ban_reviews',
    'ip_bans',
    'user_two_factor',
    'staff_notes',
    'moderation_appeals',
    'portal_settings',
    'server_queue',
    'player_identifiers',
    'ingame_reports',
    'ingame_report_messages',
    'announcements',
    'content_pages'
  ];
  const available = new Set(source.prepare(`
    SELECT name FROM sqlite_master WHERE type = 'table'
  `).all().map((row) => row.name));
  const restore = db.transaction(() => {
    for (const table of [...tables].reverse()) {
      if (available.has(table)) db.exec(`DELETE FROM "${table}"`);
    }
    for (const table of tables) {
      if (!available.has(table)) continue;
      const rows = source.prepare(`SELECT * FROM "${table}"`).all();
      if (!rows.length) continue;
      const columns = Object.keys(rows[0]);
      const quoted = columns.map((column) => `"${column}"`).join(', ');
      const placeholders = columns.map(() => '?').join(', ');
      const insert = db.prepare(`INSERT INTO "${table}" (${quoted}) VALUES (${placeholders})`);
      for (const row of rows) insert.run(...columns.map((column) => row[column]));
    }
  });
  try {
    restore();
  } finally {
    source.close();
    cleanupDatabaseSidecars(sourcePath);
  }
}

for (const filename of fs.readdirSync(databaseBackupDir)) {
  if (filename.endsWith('.db')) cleanupDatabaseSidecars(path.join(databaseBackupDir, filename));
}

const automaticBackupHours = Number(process.env.DATABASE_BACKUP_INTERVAL_HOURS || 6);
if (automaticBackupHours > 0) {
  const runAutomaticBackup = async () => {
    try {
      const item = await createDatabaseBackup('automatic');
      runBackupRestoreDrill(item.id, item.filename);
    } catch (error) {
      console.error('Automatic database backup failed:', error);
      Sentry.captureException(error, { tags: { subsystem: 'automatic-backup' } });
      void sendSystemAlert(
        'critical',
        'Automatisk databasbackup misslyckades',
        `Backupen kunde inte skapas.\nFel: ${String(error.message || error).slice(0, 1000)}`
      );
    }
  };
  setTimeout(() => void runAutomaticBackup(), 30_000).unref();
  setInterval(() => void runAutomaticBackup(), Math.max(1, automaticBackupHours) * 60 * 60_000).unref();
}

const restoreDrillHours = Math.max(1, Number(process.env.DATABASE_BACKUP_DRILL_INTERVAL_HOURS || 24));
const runScheduledRestoreDrill = () => {
  const latest = db.prepare(`
    SELECT id, filename
    FROM database_backups
    WHERE status = 'ready'
    ORDER BY created_at DESC, id DESC
    LIMIT 1
  `).get();
  if (!latest) return;
  try {
    runBackupRestoreDrill(latest.id, latest.filename);
  } catch (error) {
    console.error('Scheduled backup restore drill failed:', error);
    void sendSystemAlert(
      'critical',
      'Provåterställning av backup misslyckades',
      `Backup #${latest.id} kunde inte provåterställas.\nFel: ${String(error.message || error).slice(0, 1000)}`
    );
  }
};
setTimeout(runScheduledRestoreDrill, 2 * 60_000).unref();
setInterval(runScheduledRestoreDrill, restoreDrillHours * 60 * 60_000).unref();

function saveAnnouncementImage(value) {
  const source = String(value || '').trim();
  if (!source) return '';
  if (/^\/api\/announcement-media\/[a-f0-9]{40}\.(png|jpg|webp)$/.test(source)) return source;
  if (/^https:\/\//i.test(source) && source.length <= 2000) return source;
  const match = source.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    const error = new Error('Bilden måste vara PNG, JPG, WebP eller en giltig HTTPS-länk');
    error.statusCode = 400;
    throw error;
  }
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > 4 * 1024 * 1024) {
    const error = new Error('Update-bilden måste vara mindre än 4 MB');
    error.statusCode = 400;
    throw error;
  }
  const extension = match[1] === 'jpeg' ? 'jpg' : match[1];
  const filename = `${randomBytes(20).toString('hex')}.${extension}`;
  fs.writeFileSync(path.join(announcementMediaDir, filename), bytes, { flag: 'wx' });
  return `/api/announcement-media/${filename}`;
}

function deleteAnnouncementImage(source) {
  const match = String(source || '').match(/^\/api\/announcement-media\/([a-f0-9]{40}\.(?:png|jpg|webp))$/);
  if (!match) return;
  try {
    fs.rmSync(path.join(announcementMediaDir, match[1]), { force: true });
  } catch {}
}

function announcementDiscordImage(source) {
  const value = String(source || '');
  if (/^https:\/\//i.test(value)) return { url: value };
  const match = value.match(/^\/api\/announcement-media\/([a-f0-9]{40}\.(png|jpg|webp))$/);
  if (!match) return null;
  const extension = match[1].split('.').pop();
  const bytes = fs.readFileSync(path.join(announcementMediaDir, match[1]));
  return {
    dataBase64: bytes.toString('base64'),
    filename: `legacy-update.${extension}`,
    contentType: extension === 'jpg' ? 'image/jpeg' : `image/${extension}`
  };
}

async function sendPortalAnnouncement({ kind, title, body, imageUrl, authorName }) {
  const channelId = kind === 'announcement' ? PORTAL_ANNOUNCEMENT_CHANNEL_ID : PORTAL_UPDATE_CHANNEL_ID;
  try {
    const result = await legacyBotRequest('/actions/portal-announcement', {
      method: 'POST',
      body: JSON.stringify({
        kind,
        channelId,
        title,
        description: body,
        image: announcementDiscordImage(imageUrl),
        authorName
      })
    });
    if (!result) return { sent: false, error: 'Legacy-botens API är inte konfigurerat' };
    return { sent: true, channelId: result.channelId, messageId: result.messageId };
  } catch (error) {
    console.error('Could not send portal announcement through Legacy bot:', error);
    void sendSystemAlert(
      'warning',
      'Discord-utskick misslyckades',
      `En portalannons kunde inte skickas till Discord.\nFel: ${String(error.message || error).slice(0, 1000)}`
    );
    return { sent: false, error: error.message || 'Discord-meddelandet kunde inte skickas' };
  }
}

function saveModerationEvidence(values) {
  if (values === undefined) return [];
  if (!Array.isArray(values) || values.length > 4) {
    const error = new Error('Högst 4 bilder får bifogas');
    error.statusCode = 400;
    throw error;
  }

  const prepared = values.map((value) => {
    const match = String(value || '').match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      const error = new Error('Endast PNG, JPG och WebP är tillåtna');
      error.statusCode = 400;
      throw error;
    }
    const bytes = Buffer.from(match[2], 'base64');
    if (bytes.length === 0 || bytes.length > 2 * 1024 * 1024) {
      const error = new Error('Varje bild måste vara mindre än 2 MB');
      error.statusCode = 400;
      throw error;
    }
    const extension = match[1] === 'jpeg' ? 'jpg' : match[1];
    return { bytes, filename: `${randomBytes(20).toString('hex')}.${extension}` };
  });

  for (const image of prepared) {
    fs.writeFileSync(path.join(moderationEvidenceDir, image.filename), image.bytes, { flag: 'wx', mode: 0o600 });
  }
  return prepared.map((image) => image.filename);
}

function withModerationEvidence(row, includeEvidence = true) {
  const { evidence_json: evidenceJson, ...safeRow } = row;
  const filenames = safeJson(evidenceJson, []);
  return {
    ...safeRow,
    evidence: includeEvidence && Array.isArray(filenames)
      ? filenames.map((filename) => `/api/staff/evidence/${encodeURIComponent(filename)}`)
      : []
  };
}

function deleteModerationEvidence(filenames) {
  for (const filename of Array.isArray(filenames) ? filenames : []) {
    if (!/^[a-f0-9]{40}\.(png|jpg|webp)$/.test(String(filename))) continue;
    try {
      fs.rmSync(path.join(moderationEvidenceDir, filename), { force: true });
    } catch {}
  }
}

function moderationEvidenceOwnerId(filename) {
  for (const row of db.prepare(`
    SELECT created_by AS owner_id, evidence_json
    FROM player_warnings
    WHERE evidence_json != '[]'
  `).all()) {
    if (safeJson(row.evidence_json, []).includes(filename)) return Number(row.owner_id);
  }
  for (const row of db.prepare(`
    SELECT banned_by AS owner_id, evidence_json
    FROM discord_bans
    WHERE evidence_json != '[]'
  `).all()) {
    if (safeJson(row.evidence_json, []).includes(filename)) return Number(row.owner_id);
  }
  return null;
}

function banReviewDueDate(kind = 'discord') {
  const days = kind === 'ip'
    ? Number(process.env.IP_BAN_REVIEW_AFTER_DAYS || 3)
    : Number(process.env.DISCORD_BAN_REVIEW_AFTER_DAYS || 7);
  const safeDays = Math.max(1, Math.min(90, Number.isFinite(days) ? days : 7));
  return new Date(Date.now() + safeDays * 24 * 60 * 60 * 1000).toISOString();
}

function ensureDiscordBanReview(banId) {
  const ban = db.prepare(`
    SELECT discord_bans.*,
      author.username AS author_username,
      author.global_name AS author_global_name
    FROM discord_bans
    JOIN users AS author ON author.id = discord_bans.banned_by
    WHERE discord_bans.id = ?
  `).get(banId);
  if (!ban || ban.status !== 'success') return null;
  const result = db.prepare(`
    INSERT OR IGNORE INTO ban_reviews (
      ban_kind, reference_id, target_user_id, target_identifier, target_name,
      reason, evidence_json, created_by, review_due_at
    )
    VALUES ('discord', ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    ban.id,
    ban.target_user_id || null,
    ban.target_discord_id,
    ban.target_name,
    ban.reason,
    ban.evidence_json || '[]',
    ban.banned_by,
    banReviewDueDate('discord')
  );
  const review = db.prepare('SELECT * FROM ban_reviews WHERE ban_kind = ? AND reference_id = ?').get('discord', ban.id);
  if (result.changes > 0) {
    void sendSystemAlert(
      'warning',
      'Permaban behöver granskas',
      `Spelare: ${ban.target_name} (${ban.target_discord_id})\nGranskas efter: ${review.review_due_at}\nStaff: ${ban.author_global_name || ban.author_username || ban.banned_by}`
    );
  }
  return review;
}

function backfillDiscordBanReviews() {
  const days = Math.max(1, Math.min(90, Number(process.env.DISCORD_BAN_REVIEW_AFTER_DAYS || 7) || 7));
  db.prepare(`
    INSERT OR IGNORE INTO ban_reviews (
      ban_kind, reference_id, target_user_id, target_identifier, target_name,
      reason, evidence_json, created_by, review_due_at, created_at, updated_at
    )
    SELECT
      'discord',
      id,
      target_user_id,
      target_discord_id,
      target_name,
      reason,
      COALESCE(evidence_json, '[]'),
      banned_by,
      datetime(created_at, '+' || ? || ' days'),
      created_at,
      CURRENT_TIMESTAMP
    FROM discord_bans
    WHERE status = 'success'
  `).run(days);
}

function publicBanReview(row) {
  return {
    ...row,
    evidence: safeJson(row.evidence_json, [])
  };
}

const queueAlertCooldowns = new Map();

async function sendQueueAlert(type, title, details = {}, cooldownKey = type) {
  const webhookUrl = String(process.env.DISCORD_QUEUE_ALERT_WEBHOOK_URL || '');
  if (!webhookUrl) return;
  const key = `${type}:${cooldownKey}`;
  const now = Date.now();
  if ((queueAlertCooldowns.get(key) || 0) > now) return;
  queueAlertCooldowns.set(key, now + 5 * 60_000);
  try {
    const fields = Object.entries(details)
      .filter(([, value]) => value !== undefined && value !== null && value !== '')
      .slice(0, 10)
      .map(([name, value]) => ({
        name: String(name).slice(0, 256),
        value: String(value).slice(0, 1024),
        inline: true
      }));
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'Legacy Queue Guard',
        allowed_mentions: { parse: [] },
        embeds: [{
          title: String(title).slice(0, 256),
          color: type === 'duplicate_ip' ? 15158332 : 16753920,
          fields,
          timestamp: new Date().toISOString()
        }]
      }),
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
  } catch (error) {
    console.warn('Could not send queue alert webhook:', error.message);
  }
}

function queueIpHash(req) {
  const pepper = process.env.QUEUE_IP_HASH_SECRET || process.env.SESSION_SECRET || 'queue-ip';
  return createHash('sha256').update(`${pepper}:${req.ip}`).digest('hex');
}

function cleanupQueue() {
  const inactivitySeconds = Math.max(30, Number(process.env.QUEUE_INACTIVE_SECONDS || 120));
  const inactiveEntries = db.prepare(`
    SELECT server_queue.id, users.discord_id, users.global_name, users.username
    FROM server_queue
    JOIN users ON users.id = server_queue.user_id
    WHERE server_queue.status IN ('waiting', 'ready')
      AND datetime(server_queue.last_seen_at) < datetime('now', ?)
  `).all(`-${inactivitySeconds} seconds`);
  db.prepare(`
    DELETE FROM server_queue
    WHERE status IN ('waiting', 'ready')
      AND datetime(last_seen_at) < datetime('now', ?)
  `).run(`-${inactivitySeconds} seconds`);
  for (const entry of inactiveEntries) {
    void sendQueueAlert('inactive', 'Köplats borttagen på grund av inaktivitet', {
      Spelare: entry.global_name || entry.username,
      Discord: entry.discord_id,
      Gräns: `${inactivitySeconds} sekunder`
    }, entry.discord_id);
  }
  db.prepare(`
    UPDATE server_queue
    SET status = 'waiting',
        joined_at = CURRENT_TIMESTAMP,
        ready_at = NULL,
        ready_expires_at = NULL,
        last_seen_at = CURRENT_TIMESTAMP
    WHERE status = 'ready'
      AND datetime(ready_expires_at) <= datetime('now')
  `).run();
  db.prepare(`
    DELETE FROM server_queue
    WHERE status = 'admitted'
      AND datetime(admitted_at) < datetime('now', '-10 minutes')
  `).run();
  db.prepare(`
    DELETE FROM server_queue
    WHERE status = 'reconnecting'
      AND datetime(reconnect_expires_at) <= datetime('now')
  `).run();
}

function reconcileQueueWithLivePlayers(players) {
  cleanupQueue();
  const onlineDiscordIds = new Set(
    players.map((player) => String(player.discordId || '')).filter(Boolean)
  );
  const reconnectSeconds = Math.max(60, Number(process.env.QUEUE_RECONNECT_SECONDS || 300));
  const entries = db.prepare(`
    SELECT server_queue.*, users.discord_id
    FROM server_queue
    JOIN users ON users.id = server_queue.user_id
    WHERE server_queue.status IN ('admitted', 'playing', 'reconnecting')
  `).all();

  const reconcile = db.transaction(() => {
    const markPlaying = db.prepare(`
      UPDATE server_queue
      SET status = 'playing',
          in_game_at = COALESCE(in_game_at, CURRENT_TIMESTAMP),
          disconnected_at = NULL,
          reconnect_expires_at = NULL,
          last_seen_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    const markReconnecting = db.prepare(`
      UPDATE server_queue
      SET status = 'reconnecting',
          disconnected_at = CURRENT_TIMESTAMP,
          reconnect_expires_at = datetime('now', ?),
          last_seen_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);

    for (const entry of entries) {
      const online = onlineDiscordIds.has(String(entry.discord_id));
      if (online && entry.status !== 'playing') {
        markPlaying.run(entry.id);
      } else if (!online && entry.status === 'playing') {
        markReconnecting.run(`+${reconnectSeconds} seconds`, entry.id);
      }
    }
  });
  reconcile();
  cleanupQueue();
}

function staffQueuePriorityContext() {
  const threshold = Math.max(0, Number(process.env.QUEUE_STAFF_PRIORITY_BELOW || 3));
  const onlineStaff = activeLivePlayers().reduce((count, player) => {
    const user = player.discordId
      ? db.prepare('SELECT * FROM users WHERE discord_id = ?').get(String(player.discordId))
      : null;
    if (!user) return count;
    const flags = roleFlags(user);
    return count + Number(flags.isStaff || flags.isAdmin || flags.isOwner);
  }, 0);
  return { enabled: threshold > 0 && onlineStaff < threshold, onlineStaff, threshold };
}

function orderedWaitingQueue() {
  const priority = staffQueuePriorityContext();
  const entries = db.prepare(`
    SELECT server_queue.id AS queue_id, server_queue.user_id, server_queue.joined_at,
      users.discord_id, users.roles_json, users.is_admin, users.is_developer,
      users.whitelisted
    FROM server_queue
    JOIN users ON users.id = server_queue.user_id
    WHERE server_queue.status = 'waiting'
  `).all();
  return {
    ...priority,
    entries: entries.sort((a, b) => {
      if (priority.enabled) {
        const aFlags = roleFlags(a);
        const bFlags = roleFlags(b);
        const aPriority = Number(aFlags.isStaff || aFlags.isAdmin || aFlags.isOwner);
        const bPriority = Number(bFlags.isStaff || bFlags.isAdmin || bFlags.isOwner);
        if (aPriority !== bPriority) return bPriority - aPriority;
      }
      const joined = String(a.joined_at).localeCompare(String(b.joined_at));
      return joined || Number(a.queue_id) - Number(b.queue_id);
    })
  };
}

async function advanceQueue() {
  cleanupQueue();
  const requireOnline = String(process.env.QUEUE_REQUIRE_SERVER_ONLINE || 'true').toLowerCase() !== 'false';
  const server = await fetchServerStatus();
  if (requireOnline && !server.online) return;

  const maxReady = Math.max(1, Number(process.env.QUEUE_MAX_READY || 5));
  const readyCount = Number(db.prepare(`SELECT COUNT(*) AS count FROM server_queue WHERE status = 'ready'`).get().count);
  const freeServerSlots = Number(server.maxPlayers || 0) > 0
    ? Math.max(0, Number(server.maxPlayers) - Number(server.players || 0))
    : maxReady;
  const available = Math.max(0, Math.min(maxReady - readyCount, freeServerSlots));
  if (available === 0) return;

  const readySeconds = Math.max(60, Number(process.env.QUEUE_READY_SECONDS || 300));
  const waiting = orderedWaitingQueue().entries.slice(0, available);
  const promote = db.prepare(`
    UPDATE server_queue
    SET status = 'ready',
        ready_at = CURRENT_TIMESTAMP,
        ready_expires_at = datetime('now', ?),
        last_seen_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `);
  for (const entry of waiting) {
    promote.run(`+${readySeconds} seconds`, entry.queue_id);
  }
}

function queueStatusForUser(userId) {
  const inactivitySeconds = Math.max(30, Number(process.env.QUEUE_INACTIVE_SECONDS || 120));
  const entry = db.prepare('SELECT * FROM server_queue WHERE user_id = ?').get(userId);
  if (!entry) return { status: 'idle', position: null, inactivitySeconds };
  const waiting = Number(db.prepare(`SELECT COUNT(*) AS count FROM server_queue WHERE status = 'waiting'`).get().count);
  let position = null;
  const priorityContext = orderedWaitingQueue();
  if (entry.status === 'waiting') {
    position = priorityContext.entries.findIndex((candidate) => Number(candidate.queue_id) === Number(entry.id)) + 1;
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const flags = roleFlags(user);
  const hasStaffPriority = priorityContext.enabled && Boolean(flags.isStaff || flags.isAdmin || flags.isOwner);
  return {
    status: entry.status,
    position,
    waiting,
    hasStaffPriority,
    onlineStaff: priorityContext.onlineStaff,
    staffPriorityBelow: priorityContext.threshold,
    joinedAt: entry.joined_at,
    readyAt: entry.ready_at,
    readyExpiresAt: entry.ready_expires_at,
    inGameAt: entry.in_game_at,
    disconnectedAt: entry.disconnected_at,
    reconnectExpiresAt: entry.reconnect_expires_at,
    inactivitySeconds,
    inactivityExpiresAt: ['waiting', 'ready'].includes(entry.status) && entry.last_seen_at
      ? new Date(new Date(`${entry.last_seen_at.replace(' ', 'T')}Z`).getTime() + inactivitySeconds * 1000).toISOString()
      : null,
    connectUrl: ['ready', 'reconnecting'].includes(entry.status) ? String(process.env.FIVEM_CONNECT_URL || '') : ''
  };
}

function queueSecretMatches(value) {
  const expected = String(process.env.QUEUE_SHARED_SECRET || '');
  const provided = String(value || '');
  if (!expected || !provided) return false;
  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(provided);
  return expectedBuffer.length === providedBuffer.length && timingSafeEqual(expectedBuffer, providedBuffer);
}

function reportSecretMatches(value) {
  const expected = String(process.env.FIVEM_REPORT_SHARED_SECRET || process.env.QUEUE_SHARED_SECRET || '');
  const provided = String(value || '');
  if (!expected || !provided) return false;
  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(provided);
  return expectedBuffer.length === providedBuffer.length && timingSafeEqual(expectedBuffer, providedBuffer);
}

function requireReportSecret(req, res, next) {
  if (!reportSecretMatches(req.get('X-Report-Secret'))) {
    return res.status(401).json({ error: 'Ogiltig rapportnyckel' });
  }
  next();
}

const LIVE_PLAYER_SNAPSHOT_TTL_MS = 15_000;
let livePlayerSnapshot = { updatedAt: 0, players: [] };

function activeLivePlayers() {
  return Date.now() - livePlayerSnapshot.updatedAt <= LIVE_PLAYER_SNAPSHOT_TTL_MS
    ? livePlayerSnapshot.players
    : [];
}

function liveMapStatusPayload() {
  const ageMs = livePlayerSnapshot.updatedAt ? Date.now() - livePlayerSnapshot.updatedAt : null;
  const connected = ageMs !== null && ageMs <= LIVE_PLAYER_SNAPSHOT_TTL_MS;
  return {
    ok: connected,
    connected,
    players: connected ? livePlayerSnapshot.players.length : 0,
    updatedAt: livePlayerSnapshot.updatedAt ? new Date(livePlayerSnapshot.updatedAt).toISOString() : null,
    ageSeconds: ageMs === null ? null : Math.max(0, Math.round(ageMs / 1000)),
    ttlSeconds: Math.round(LIVE_PLAYER_SNAPSHOT_TTL_MS / 1000),
    error: connected ? '' : 'Ingen aktuell livekarta-snapshot från FiveM'
  };
}

function activeLivePlayersByDiscord() {
  return new Map(
    activeLivePlayers()
      .filter((player) => player.discordId)
      .map((player) => [player.discordId, player])
  );
}

const LIVE_MAP_MARKER_COLORS = new Set(['amber', 'cyan', 'emerald', 'blue', 'rose', 'violet']);

function cleanLiveMapMarkerColor(value) {
  const color = String(value || '').trim().toLowerCase();
  return LIVE_MAP_MARKER_COLORS.has(color) ? color : 'amber';
}

function serializeLiveMapMarker(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    label: row.label,
    description: row.description || '',
    x: Number(row.x),
    y: Number(row.y),
    z: Number(row.z || 0),
    heading: Number(row.heading || 0),
    color: cleanLiveMapMarkerColor(row.color),
    markerType: row.marker_type || 'custom',
    source: row.source || 'portal',
    createdByName: row.created_by_name || '',
    createdByDiscordId: row.created_by_discord_id || '',
    playerSource: row.player_source === null || row.player_source === undefined ? null : Number(row.player_source),
    expiresAt: row.expires_at || null,
    createdAt: row.created_at
  };
}

function activeLiveMapMarkers() {
  return db.prepare(`
    SELECT *
    FROM live_map_markers
    WHERE deleted_at IS NULL
      AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP)
    ORDER BY created_at DESC, id DESC
    LIMIT 300
  `).all().map(serializeLiveMapMarker);
}

function buildLiveMapMarkerInput(body = {}) {
  const x = Number(body.x);
  const y = Number(body.y);
  const z = Number(body.z || 0);
  const heading = Number(body.heading || 0);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
    throw new Error('Ogiltiga koordinater. Ange minst x och y.');
  }
  return {
    label: String(body.label || body.name || 'Kartmarkör').trim().slice(0, 80) || 'Kartmarkör',
    description: String(body.description || '').trim().slice(0, 300),
    x,
    y,
    z,
    heading: Number.isFinite(heading) ? heading : 0,
    color: cleanLiveMapMarkerColor(body.color),
    markerType: String(body.markerType || body.marker_type || 'custom').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40) || 'custom',
    source: String(body.source || 'portal').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40) || 'portal',
    createdByName: String(body.createdByName || body.created_by_name || '').trim().slice(0, 100),
    createdByDiscordId: String(body.createdByDiscordId || body.created_by_discord_id || '').trim().replace(/\D/g, '').slice(0, 32),
    playerSource: Number.isInteger(Number(body.playerSource || body.player_source))
      ? Number(body.playerSource || body.player_source)
      : null,
    ttlSeconds: Number.isFinite(Number(body.ttlSeconds || body.ttl_seconds))
      ? Math.max(0, Math.min(30 * 24 * 60 * 60, Math.round(Number(body.ttlSeconds || body.ttl_seconds))))
      : 0
  };
}

function insertLiveMapMarker(marker, user = null) {
  const expiresAt = marker.ttlSeconds > 0
    ? new Date(Date.now() + (marker.ttlSeconds * 1000)).toISOString().replace('T', ' ').slice(0, 19)
    : null;
  const result = db.prepare(`
    INSERT INTO live_map_markers (
      label, description, x, y, z, heading, color, marker_type, source,
      created_by, created_by_name, created_by_discord_id, player_source, expires_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    marker.label,
    marker.description,
    marker.x,
    marker.y,
    marker.z,
    marker.heading,
    marker.color,
    marker.markerType,
    marker.source,
    user?.id || null,
    marker.createdByName || user?.global_name || user?.username || '',
    marker.createdByDiscordId || user?.discord_id || '',
    marker.playerSource,
    expiresAt
  );
  return serializeLiveMapMarker(db.prepare('SELECT * FROM live_map_markers WHERE id = ?').get(Number(result.lastInsertRowid)));
}

function withLiveReportStatus(report, liveByDiscord = activeLivePlayersByDiscord()) {
  const live = liveByDiscord.get(report.reporter_discord_id);
  return {
    ...report,
    is_online: Boolean(live),
    player_source: live?.source || null,
    live_job: live?.job || '',
    live_job_label: live?.jobLabel || '',
    live_on_duty: Boolean(live?.onDuty)
  };
}

const FIVEM_CONFIG_DEFINITIONS = Object.freeze({
  'server.cfg': {
    label: 'server.cfg',
    scope: 'Owner/HoD',
    sensitive: true,
    ownerEditable: true,
    devEditable: false,
    description: 'Huvudfilen som laddar endpoints, FiveM-inställningar, voice/ox/queue och vilka resources som startas.',
    warning: 'Innehåller kritiska rader och kan stoppa hela servern om fel värde sparas.'
  },
  'queue.cfg': {
    label: 'queue.cfg',
    scope: 'Owner/HoD',
    sensitive: true,
    ownerEditable: true,
    devEditable: false,
    description: 'Kopplar FiveM till portalens kö och livekarta med intern API-adress och delad hemlighet.',
    warning: 'Innehåller secret. Vanliga devs får inte läsa eller ändra den.'
  },
  'voice.cfg': {
    label: 'voice.cfg',
    scope: 'Owner/HoD',
    sensitive: false,
    ownerEditable: true,
    devEditable: false,
    description: 'Inställningar för röstsystemet, radio och voice-relaterade convars.',
    warning: 'Fel värden kan göra att voice/radio slutar fungera.'
  },
  'ox.cfg': {
    label: 'ox.cfg',
    scope: 'Owner/HoD',
    sensitive: false,
    ownerEditable: true,
    devEditable: false,
    description: 'Inställningar för ox-resources och framework-relaterade ox-konfigurationer.',
    warning: 'Ändringar kan påverka inventory, target och andra centrala ox-resurser.'
  },
  'permissions.cfg': {
    label: 'permissions.cfg',
    scope: 'Owner/HoD',
    sensitive: true,
    ownerEditable: true,
    devEditable: false,
    description: 'ACE/permissions och adminrättigheter i FiveM.',
    warning: 'Ändra bara när du vet exakt vem som ska få eller tappa behörighet.'
  },
  'misc.cfg': {
    label: 'misc.cfg',
    scope: 'Owner/HoD',
    sensitive: false,
    ownerEditable: true,
    devEditable: false,
    description: 'Övriga serverinställningar som inte passar i huvudfilen.',
    warning: 'Kan påverka gameplay eller serverbeteende beroende på innehåll.'
  },
  [FIVEM_DEV_CONFIG_FILE]: {
    label: 'Dev resource config',
    scope: 'Devs',
    sensitive: false,
    ownerEditable: true,
    devEditable: true,
    description: 'Säker dev-fil för att starta/stoppa extra resources utan att röra secrets, permissions eller huvudconfig.',
    warning: 'Vanliga devs får endast använda ensure/start/stop här. Skyddade core-resources blockeras.'
  }
});

const FIVEM_PROTECTED_RESOURCE_NAMES = new Set([
  'qbx_core',
  'oxmysql',
  'ox_lib',
  'ox_target',
  'sessionmanager',
  'spawnmanager',
  'mapmanager',
  'chat',
  'hardcap',
  'baseevents',
  'fivem-queue',
  'fivem-live-map'
]);

function fivemConfigDefinition(filename) {
  return FIVEM_CONFIG_DEFINITIONS[filename] || {
    label: filename,
    scope: 'Owner/HoD',
    sensitive: true,
    ownerEditable: true,
    devEditable: false,
    description: 'Okänd cfg-fil på FiveM-servern. Endast owner/HoD får hantera den.',
    warning: 'Okänd filtyp. Granska manuellt innan ändring.'
  };
}

function safeFivemConfigName(name) {
  const filename = path.basename(String(name || '').trim());
  if (!/^[A-Za-z0-9_.-]+\.cfg$/.test(filename)) return '';
  return filename;
}

function fivemConfigPath(filename) {
  const safeName = safeFivemConfigName(filename);
  if (!safeName) throw new Error('Ogiltigt config-namn.');
  const resolved = path.resolve(FIVEM_SERVER_CONFIG_DIR, safeName);
  if (path.dirname(resolved) !== FIVEM_SERVER_CONFIG_DIR) throw new Error('Ogiltig config-sökväg.');
  return resolved;
}

function fivemConfigFiles() {
  const discovered = fs.existsSync(FIVEM_SERVER_CONFIG_DIR)
    ? fs.readdirSync(FIVEM_SERVER_CONFIG_DIR).filter((file) => /^[A-Za-z0-9_.-]+\.cfg$/.test(file))
    : [];
  return [...new Set([...Object.keys(FIVEM_CONFIG_DEFINITIONS), ...discovered])].sort((a, b) => {
    if (a === FIVEM_DEV_CONFIG_FILE) return -1;
    if (b === FIVEM_DEV_CONFIG_FILE) return 1;
    return a.localeCompare(b);
  });
}

function ensureFivemDevConfigFile() {
  fs.mkdirSync(FIVEM_SERVER_CONFIG_DIR, { recursive: true });
  const devPath = fivemConfigPath(FIVEM_DEV_CONFIG_FILE);
  if (!fs.existsSync(devPath)) {
    fs.writeFileSync(devPath, [
      '# Legacy Portal - dev-safe resource config',
      '# Devs får bara använda:',
      '#   ensure resource_name',
      '#   start resource_name',
      '#   stop resource_name',
      '# Secrets, permissions, endpoints, exec och core-resources blockeras av portalen.',
      '',
      '# Exempel:',
      '# ensure my_new_script',
      ''
    ].join('\n'), 'utf8');
  }
}

function analyzeFivemConfig(content) {
  const lines = String(content || '').split(/\r?\n/);
  const activeLines = lines.map((line) => line.trim()).filter((line) => line && !line.startsWith('#'));
  return {
    lines: lines.length,
    activeLines: activeLines.length,
    ensures: activeLines.filter((line) => /^ensure\s+/i.test(line)).length,
    starts: activeLines.filter((line) => /^start\s+/i.test(line)).length,
    stops: activeLines.filter((line) => /^stop\s+/i.test(line)).length,
    execs: activeLines.filter((line) => /^exec\s+/i.test(line)).length,
    settings: activeLines.filter((line) => /^(set|setr|sets)\s+/i.test(line)).length,
    permissions: activeLines.filter((line) => /^(add_ace|add_principal|remove_ace|remove_principal)\s+/i.test(line)).length
  };
}

function activeDevInstallerRequestForUser(userId) {
  if (!userId) return null;
  return db.prepare(`
    SELECT id, status, gitea_username, package_build_version, first_seen_at, last_seen_at, reviewed_at, created_at
    FROM dev_installer_requests
    WHERE user_id = ?
      AND status = 'approved'
      AND revoked_at IS NULL
      AND superseded_at IS NULL
    ORDER BY reviewed_at DESC, created_at DESC, id DESC
    LIMIT 1
  `).get(userId) || null;
}

function hasApprovedDevProgram(user) {
  if (!user) return false;
  return Boolean(activeDevInstallerRequestForUser(user.id));
}

function canAccessFivemConfigs(user) {
  const flags = roleFlags(user);
  if (flags.isOwner) return true;
  return Boolean(flags.canAccessDev && hasApprovedDevProgram(user));
}

function canReadFivemConfig(user, filename) {
  const flags = roleFlags(user);
  if (flags.isOwner) return true;
  if (!canAccessFivemConfigs(user)) return false;
  return filename === FIVEM_DEV_CONFIG_FILE || filename === 'server.cfg';
}

function canEditFivemConfig(user, filename) {
  const flags = roleFlags(user);
  const definition = fivemConfigDefinition(filename);
  if (flags.isOwner) return Boolean(definition.ownerEditable);
  if (!canAccessFivemConfigs(user)) return false;
  return Boolean(definition.devEditable) && filename === FIVEM_DEV_CONFIG_FILE;
}

function publicFivemConfigMeta(user, filename) {
  const definition = fivemConfigDefinition(filename);
  let stat = null;
  let analysis = null;
  let exists = false;
  try {
    const filePath = fivemConfigPath(filename);
    exists = fs.existsSync(filePath);
    if (exists) {
      stat = fs.statSync(filePath);
      const content = fs.readFileSync(filePath, 'utf8');
      analysis = analyzeFivemConfig(content);
    }
  } catch {}
  return {
    name: filename,
    label: definition.label,
    scope: definition.scope,
    sensitive: Boolean(definition.sensitive),
    description: definition.description,
    warning: definition.warning,
    exists,
    readable: canReadFivemConfig(user, filename),
    editable: canEditFivemConfig(user, filename),
    requiresApprovedDevProgram: !roleFlags(user).isOwner,
    sizeBytes: stat ? stat.size : 0,
    updatedAt: stat ? stat.mtime.toISOString() : null,
    analysis
  };
}

function validateFivemDevConfig(content) {
  const errors = [];
  const lines = String(content || '').split(/\r?\n/);
  const dangerousPattern = /\b(sv_licenseKey|mysql_connection_string|steam_webApiKey|token|secret|password|endpoint_add_|add_principal|add_ace|remove_principal|remove_ace|exec|quit|rcon|txAdmin)\b/i;
  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) return;
    if (dangerousPattern.test(line)) {
      errors.push(`Rad ${index + 1}: otillåten känslig inställning eller kommando.`);
      return;
    }
    const match = line.match(/^(ensure|start|stop)\s+([A-Za-z0-9_\-[\]./]+)$/i);
    if (!match) {
      errors.push(`Rad ${index + 1}: endast ensure/start/stop resource_name är tillåtet för devs.`);
      return;
    }
    const command = match[1].toLowerCase();
    const resourceName = match[2].replace(/^\[|\]$/g, '').toLowerCase();
    if ((command === 'stop' || command === 'start' || command === 'ensure') && FIVEM_PROTECTED_RESOURCE_NAMES.has(resourceName)) {
      errors.push(`Rad ${index + 1}: ${match[2]} är skyddad och får inte styras från dev-configen.`);
    }
  });
  return errors;
}

function validateFivemConfigSave(user, filename, content, changeSummary, reason) {
  const errors = [];
  if (!canEditFivemConfig(user, filename)) errors.push('Du får inte ändra den här config-filen.');
  if (String(content || '').length > 120_000) errors.push('Configen är för stor för webbredigering.');
  if (String(content || '').includes('\0')) errors.push('Configen innehåller ogiltiga tecken.');
  if (String(changeSummary || '').trim().length < 8) errors.push('Skriv vad som ska ändras, minst 8 tecken.');
  if (String(reason || '').trim().length < 10) errors.push('Skriv varför ändringen behövs, minst 10 tecken.');
  if (!roleFlags(user).isOwner || filename === FIVEM_DEV_CONFIG_FILE) {
    errors.push(...validateFivemDevConfig(content));
  }
  return errors;
}

function backupFivemConfig(filename) {
  const filePath = fivemConfigPath(filename);
  if (!fs.existsSync(filePath)) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupName = `${filename}.${stamp}.${randomBytes(4).toString('hex')}.bak`;
  const backupPath = path.join(FIVEM_CONFIG_BACKUP_DIR, backupName);
  fs.copyFileSync(filePath, backupPath);
  return backupName;
}

function fivemConfigDiffStats(before, after) {
  const beforeLines = String(before || '').split(/\r?\n/);
  const afterLines = String(after || '').split(/\r?\n/);
  const max = Math.max(beforeLines.length, afterLines.length);
  let changedLines = 0;
  for (let index = 0; index < max; index += 1) {
    if ((beforeLines[index] || '') !== (afterLines[index] || '')) changedLines += 1;
  }
  return {
    beforeLines: beforeLines.length,
    afterLines: afterLines.length,
    changedLines
  };
}

async function sendTicketWebhook(ticket) {
  const webhookUrl = ticket.category === 'bug'
    ? process.env.DISCORD_BUG_TICKET_WEBHOOK_URL
    : process.env.DISCORD_STAFF_TICKET_WEBHOOK_URL;

  if (!webhookUrl) return;

  const categoryNames = {
    question: 'Supportfråga',
    bug: 'Bugg / Dev',
    player_report: 'Spelarrapport'
  };
  const categoryName = categoryNames[ticket.category] || ticket.category;
  const audience = ticket.category === 'bug' ? 'Ny dev-ticket' : `Ny ${categoryName.toLowerCase()}`;
  const ticketUrl = `${BASE_URL}/tickets/${ticket.id}`;
  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'Legacy Portal',
      allowed_mentions: { parse: [] },
      embeds: [{
        title: `${audience}: #${ticket.id}`,
        description: String(ticket.message || '').slice(0, 3500),
        url: ticketUrl,
        color: ticket.category === 'bug' ? 15158332 : 3447003,
        fields: [
          { name: 'Titel', value: String(ticket.title).slice(0, 1024), inline: false },
          { name: 'Typ', value: categoryName, inline: true },
          { name: 'Skapad av', value: String(ticket.creatorName || 'Okänd'), inline: true }
        ],
        timestamp: new Date().toISOString()
      }]
    })
  });

  if (!response.ok) {
    throw new Error(`Discord webhook failed with status ${response.status}`);
  }
}

app.get('/auth/discord', (req, res) => {
  const clientId = process.env.DISCORD_CLIENT_ID;
  if (!clientId) return res.status(500).send('DISCORD_CLIENT_ID saknas i .env');

  const returnTo = String(req.query.returnTo || '');
  if (/^\/subdomain-auth(?:\?|$)/.test(returnTo)) {
    req.session.oauthReturnTo = returnTo.slice(0, 1000);
  }

  const user = req.session?.userId
    ? db.prepare('SELECT id, discord_id FROM users WHERE id = ?').get(req.session.userId)
    : null;
  const alreadyAccepted = user ? Boolean(getLegalAcceptance(user.id)) : false;
  let preauth = readLegalPreauth(req);
  if (!alreadyAccepted && !preauth) {
    preauth = createLegalPreauth(req, res);
  }

  // An unfinished OAuth session should not remain valid for the normal
  // fourteen-day authenticated session lifetime.
  req.session.cookie.maxAge = 10 * 60_000;
  const state = randomBytes(16).toString('hex');
  req.session.oauthState = state;

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: CALLBACK_URL,
    response_type: 'code',
    scope: 'identify',
    state
  });

  req.session.save((error) => {
    if (error) {
      console.error('Could not save OAuth session state:', error);
      return res.status(500).send('Kunde inte starta Discord-inloggningen. Försök igen.');
    }
    res.redirect(`https://discord.com/oauth2/authorize?${params.toString()}`);
  });
});

const oauthFailureBuckets = new Map();
function recordOAuthFailure(req, reason) {
  const key = req.ip;
  const now = Date.now();
  let bucket = oauthFailureBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) bucket = { count: 0, resetAt: now + 10 * 60_000, alerted: false };
  bucket.count += 1;
  oauthFailureBuckets.set(key, bucket);
  if (bucket.count >= 5 && !bucket.alerted) {
    bucket.alerted = true;
    void sendSystemAlert(
      'warning',
      'Många misslyckade inloggningar',
      `${bucket.count} misslyckade Discord-inloggningar från IP ${req.ip} inom 10 minuter.\nSenaste fel: ${String(reason).slice(0, 500)}`
    );
  }
}

app.get('/auth/discord/callback', async (req, res) => {
  try {
    const { code, state } = req.query;
    if (!code || !state || state !== req.session.oauthState) {
      recordOAuthFailure(req, 'Ogiltig OAuth state');
      return res.redirect(CLIENT_ORIGIN);
    }
    delete req.session.oauthState;

    const body = new URLSearchParams({
      client_id: process.env.DISCORD_CLIENT_ID || '',
      client_secret: process.env.DISCORD_CLIENT_SECRET || '',
      grant_type: 'authorization_code',
      code: String(code),
      redirect_uri: CALLBACK_URL
    });

    const tokenRes = await fetch(`${DISCORD_API_BASE_URL}/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    });

    if (!tokenRes.ok) {
      const text = await tokenRes.text();
      console.error('Discord token error:', text);
      recordOAuthFailure(req, `Discord token endpoint status ${tokenRes.status}`);
      return res.status(500).send('Discord-inloggningen misslyckades. Kontrollera callback-adressen och klienthemligheten.');
    }

    const tokenData = await tokenRes.json();
    const discordUser = await discordFetch(`${DISCORD_API_BASE_URL}/users/@me`, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });

    const roles = await getDiscordMemberRoles(discordUser.id);
    const roleWhitelisted = isWhitelistedFromRoles(roles);
    const roleAdmin = isAdminFromRoles(discordUser.id, roles);
    const roleDeveloper = isDeveloperFromRoles(discordUser.id, roles);

    const existing = db.prepare('SELECT * FROM users WHERE discord_id = ?').get(discordUser.id);
    let whitelisted = roleWhitelisted || Boolean(existing?.whitelisted);
    // Role permissions should follow current Discord roles, not old saved database values.
    // This prevents a DEV-only user from staying ADMIN because of an older login/save.
    let isAdmin = roleAdmin;
    let isDeveloper = roleDeveloper;

    db.prepare(`
      INSERT INTO users (discord_id, username, global_name, avatar, roles_json, whitelisted, is_admin, is_developer)
      VALUES (@discord_id, @username, @global_name, @avatar, @roles_json, @whitelisted, @is_admin, @is_developer)
      ON CONFLICT(discord_id) DO UPDATE SET
        username = excluded.username,
        global_name = excluded.global_name,
        avatar = excluded.avatar,
        roles_json = excluded.roles_json,
        whitelisted = excluded.whitelisted,
        is_admin = excluded.is_admin,
        is_developer = excluded.is_developer,
        updated_at = CURRENT_TIMESTAMP
    `).run({
      discord_id: discordUser.id,
      username: discordUser.username,
      global_name: discordUser.global_name || discordUser.username,
      avatar: discordUser.avatar,
      roles_json: JSON.stringify(roles),
      whitelisted: toIntBool(whitelisted),
      is_admin: toIntBool(isAdmin),
      is_developer: toIntBool(isDeveloper)
    });

    const user = db.prepare('SELECT * FROM users WHERE discord_id = ?').get(discordUser.id);
    const legalPreauth = readLegalPreauth(req);
    if (legalPreauth) {
      saveLegalAcceptanceForUser(user, req, 'pre_discord_login');
      db.prepare(`
        UPDATE legal_preauth_acceptances
        SET linked_user_id = ?, linked_discord_id = ?, linked_at = CURRENT_TIMESTAMP
        WHERE token_hash = ?
      `).run(user.id, user.discord_id, legalPreauth.tokenHash);
    }
    await new Promise((resolve, reject) => {
      req.session.regenerate((error) => error ? reject(error) : resolve());
    });
    req.session.cookie.maxAge = SESSION_IDLE_TIMEOUT_MS;
    req.session.userId = user.id;
    await new Promise((resolve, reject) => {
      req.session.save((error) => error ? reject(error) : resolve());
    });
    db.prepare('UPDATE users SET last_web_seen_at = CURRENT_TIMESTAMP WHERE id = ?').run(user.id);
    webPresenceWrites.set(Number(user.id), Date.now());
    const returnTo = String(req.session.oauthReturnTo || '');
    delete req.session.oauthReturnTo;
    res.redirect(returnTo && /^\/subdomain-auth(?:\?|$)/.test(returnTo) ? `${CLIENT_ORIGIN}${returnTo}` : `${CLIENT_ORIGIN}/dashboard`);
  } catch (error) {
    console.error(error);
    Sentry.captureException(error, { tags: { subsystem: 'discord-oauth' } });
    recordOAuthFailure(req, error.message || 'Okänt callback-fel');
    res.status(500).send('Fel i Discord-callbacken. Kontrollera terminalen för mer information.');
  }
});

app.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect(CLIENT_ORIGIN));
});

function subdomainAuthTarget(req) {
  const headerHost = typeof req.get === 'function' ? req.get('x-original-host') : '';
  const host = String(headerHost || req.query?.host || '').toLowerCase().split(':')[0];
  const next = String(req.query.next || '');
  let nextUrl = null;
  try {
    nextUrl = new URL(next);
  } catch {}
  const resolvedHost = host || nextUrl?.hostname?.toLowerCase() || '';
  if (resolvedHost === 'gitea.legacyrp.se') {
    return { key: 'gitea', host: resolvedHost, label: 'Gitea', requiredFlag: 'canAccessDev' };
  }
  if (resolvedHost === 'txadmin.legacyrp.se') {
    return { key: 'txadmin', host: resolvedHost, label: 'txAdmin', requiredFlag: 'isOwner' };
  }
  return null;
}

const SUBDOMAIN_2FA_COOKIE = 'legacy_subdomain_2fa';
const SUBDOMAIN_2FA_MAX_AGE_MS = 8 * 60 * 60_000;
const SUBDOMAIN_TOTP_SECRET_FILE = process.env.SUBDOMAIN_TOTP_SECRET_FILE || '/root/legacy/secrets/subdomain-totp-secret';

function subdomainTotpSecret() {
  try {
    const existing = fs.readFileSync(SUBDOMAIN_TOTP_SECRET_FILE, 'utf8').trim();
    if (existing) return existing;
  } catch {}
  const secret = encodeBase32(randomBytes(20));
  fs.mkdirSync(path.dirname(SUBDOMAIN_TOTP_SECRET_FILE), { recursive: true });
  fs.writeFileSync(SUBDOMAIN_TOTP_SECRET_FILE, `${secret}\n`, { mode: 0o600 });
  return secret;
}

function createSubdomainAuthCookie(target) {
  const body = base64UrlJson({
    target: target.key,
    expiresAt: Date.now() + SUBDOMAIN_2FA_MAX_AGE_MS,
    nonce: randomBytes(10).toString('hex')
  });
  return `${body}.${signLegalValue(`subdomain:${body}`)}`;
}

function readSubdomainAuthValue(raw, target) {
  if (!raw || !raw.includes('.')) return null;
  const [body, signature] = raw.split('.', 2);
  if (!body || !signature || !safeEqualString(signature, signLegalValue(`subdomain:${body}`))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (payload.target !== target.key || Number(payload.expiresAt) <= Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

function readSubdomainAuthCookie(req, target) {
  return readSubdomainAuthValue(parseCookies(req.headers.cookie || '').get(SUBDOMAIN_2FA_COOKIE), target);
}

function subdomainCookieHeader(value) {
  return `${SUBDOMAIN_2FA_COOKIE}=${encodeURIComponent(value)}; Path=/; Max-Age=${Math.floor(SUBDOMAIN_2FA_MAX_AGE_MS / 1000)}; HttpOnly; SameSite=Lax; Secure`;
}

function setSubdomainAuthCookie(res, target) {
  const value = createSubdomainAuthCookie(target);
  res.cookie(SUBDOMAIN_2FA_COOKIE, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: COOKIE_SECURE,
    domain: SESSION_COOKIE_DOMAIN || '.legacyrp.se',
    maxAge: SUBDOMAIN_2FA_MAX_AGE_MS,
    path: '/'
  });
}

function verifyAnyPortalTwoFactorCode(input) {
  const rows = db.prepare(`
    SELECT user_id, secret_encrypted, last_used_step
    FROM user_two_factor
    WHERE enabled_at IS NOT NULL
  `).all();
  let checked = 0;
  for (const row of rows) {
    checked += 1;
    let matchedStep = null;
    try {
      matchedStep = matchingTotpStepLoose(decryptTwoFactorSecret(row.secret_encrypted), input);
    } catch {
      matchedStep = null;
    }
    if (matchedStep === null) continue;
    return { ok: true, userId: Number(row.user_id) };
  }
  return { ok: false, checked };
}

function subdomainAuthSessionValid(req, target) {
  return Boolean(readSubdomainAuthCookie(req, target));
}

app.get('/api/subdomain-auth/check', async (req, res) => {
  const target = subdomainAuthTarget(req);
  if (!target) return res.status(403).end();
  if (subdomainAuthSessionValid(req, target)) return res.status(204).end();
  const originalUri = String(req.get('x-original-uri') || '');
  try {
    const originalUrl = new URL(originalUri || '/', `https://${target.host}`);
    const token = originalUrl.searchParams.get('legacy_auth');
    if (readSubdomainAuthValue(token, target)) {
      res.set('X-Legacy-Subdomain-Set-Cookie', subdomainCookieHeader(token));
      return res.status(204).end();
    }
  } catch {}
  return res.status(401).end();
});

function renderSubdomainAuthPage({ target, next, error = '' }) {
  const safeNext = sanitizeHtml(next, { allowedTags: [], allowedAttributes: {} });
  const title = target ? `Verifiera ${target.label}` : 'Verifiera åtkomst';
  return `<!doctype html>
<html lang="sv">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title} · Legacy</title>
  <style>
    :root { color-scheme: dark; font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #061018; color: #f8fafc; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: radial-gradient(circle at top, rgba(45,212,191,.22), transparent 35%), #061018; padding: 18px; }
    main { width: min(460px, 100%); border: 1px solid rgba(125,211,252,.22); border-radius: 32px; background: rgba(8,24,35,.94); box-shadow: 0 30px 100px rgba(0,0,0,.55); padding: 30px; }
    .badge { color: #67e8f9; font-size: 12px; font-weight: 900; text-transform: uppercase; letter-spacing: .22em; }
    h1 { margin: 10px 0 10px; font-size: clamp(30px, 8vw, 44px); line-height: .96; }
    p { color: #94a3b8; line-height: 1.55; }
    label { display:block; margin-top: 22px; font-size: 13px; font-weight: 800; color: #cbd5e1; }
    input { box-sizing: border-box; width: 100%; margin-top: 10px; border: 1px solid rgba(148,163,184,.18); border-radius: 18px; background: rgba(255,255,255,.06); color: white; padding: 16px; font-size: 24px; font-weight: 900; letter-spacing: .25em; text-align: center; outline: none; }
    button, a.button { display:flex; align-items:center; justify-content:center; gap:10px; width:100%; box-sizing:border-box; margin-top: 16px; border:0; border-radius:18px; padding:16px 18px; background:#fb9a86; color:#091018; font-weight:1000; font-size:16px; text-decoration:none; cursor:pointer; }
    a.secondary { background: rgba(255,255,255,.08); color:#dbeafe; }
    .error { margin-top: 16px; border:1px solid rgba(248,113,113,.35); background:rgba(239,68,68,.12); color:#fecaca; border-radius:18px; padding:13px; font-weight:800; }
    .hint { font-size: 13px; }
  </style>
</head>
<body>
  <main>
    <div class="badge">Legacy säkerhet</div>
    <h1>${title}</h1>
    <p class="hint">Skriv din vanliga Legacy Portal Authenticator-kod. Ingen Discord-inloggning krävs här.</p>
    ${error ? `<div class="error">${sanitizeHtml(error, { allowedTags: [], allowedAttributes: {} })}</div>` : ''}
      <form method="post" action="/subdomain-auth">
        <input type="hidden" name="next" value="${safeNext}" />
        <label>Authenticator-kod</label>
        <input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="000000" required autofocus />
        <button type="submit">Verifiera och öppna ${target?.label || 'sidan'}</button>
      </form>
      <a class="button secondary" href="${CLIENT_ORIGIN}/admin/two-factor">Lägg till 2FA / Authenticator</a>
  </main>
</body>
</html>`;
}

function renderSubdomainAuthSuccessPage({ target, next, tokenUrl }) {
  const safeNext = sanitizeHtml(next, { allowedTags: [], allowedAttributes: {} });
  const safeTokenUrl = sanitizeHtml(tokenUrl, { allowedTags: [], allowedAttributes: {} });
  const label = sanitizeHtml(target?.label || 'sidan', { allowedTags: [], allowedAttributes: {} });
  return `<!doctype html>
<html lang="sv">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta http-equiv="refresh" content="2;url=${safeTokenUrl}" />
  <title>Öppnar ${label} · Legacy</title>
  <style>
    :root { color-scheme: dark; font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #061018; color: #f8fafc; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: radial-gradient(circle at top, rgba(45,212,191,.22), transparent 35%), #061018; padding: 18px; }
    main { width: min(460px, 100%); border: 1px solid rgba(125,211,252,.22); border-radius: 32px; background: rgba(8,24,35,.94); box-shadow: 0 30px 100px rgba(0,0,0,.55); padding: 30px; text-align: center; }
    .badge { color: #67e8f9; font-size: 12px; font-weight: 900; text-transform: uppercase; letter-spacing: .22em; }
    h1 { margin: 10px 0 10px; font-size: clamp(30px, 8vw, 44px); line-height: .96; }
    p { color: #94a3b8; line-height: 1.55; }
    .spinner { width: 42px; height: 42px; margin: 22px auto; border-radius: 999px; border: 4px solid rgba(255,255,255,.16); border-top-color: #fb9a86; animation: spin .8s linear infinite; }
    a.button { display:flex; align-items:center; justify-content:center; width:100%; box-sizing:border-box; margin-top: 18px; border:0; border-radius:18px; padding:16px 18px; background:#fb9a86; color:#091018; font-weight:1000; font-size:16px; text-decoration:none; }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <main>
    <div class="badge">Legacy säkerhet</div>
    <h1>Verifierad</h1>
    <p>Öppnar ${label}. Om webbläsaren inte går vidare automatiskt, tryck på knappen.</p>
    <div class="spinner" aria-hidden="true"></div>
    <a class="button" href="${safeTokenUrl}">Öppna ${label}</a>
  </main>
  <script>
    (() => {
      const tokenUrl = ${JSON.stringify(tokenUrl)};
      const nextUrl = ${JSON.stringify(next)};
      let navigated = false;
      const go = (url) => {
        if (navigated) return;
        navigated = true;
        window.location.replace(url);
      };
      setTimeout(() => go(tokenUrl), 80);
      setTimeout(() => {
        if (!navigated) window.location.href = nextUrl;
      }, 1800);
    })();
  </script>
</body>
</html>`;
}

function withSubdomainAuthToken(next, target) {
  const url = new URL(next);
  url.pathname = `/__legacy_auth/${encodeURIComponent(createSubdomainAuthCookie(target))}`;
  url.search = '';
  url.hash = '';
  return url.toString();
}

app.get('/api/subdomain-auth/token/:token', (req, res) => {
  const target = subdomainAuthTarget(req);
  if (!target) return res.status(403).send('Ogiltig subdomän.');
  const token = String(req.params.token || '');
  if (!readSubdomainAuthValue(token, target)) return res.status(403).send('Ogiltig eller utgången 2FA-token.');
  res.cookie(SUBDOMAIN_2FA_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: COOKIE_SECURE,
    maxAge: SUBDOMAIN_2FA_MAX_AGE_MS,
    path: '/'
  });
  res.redirect('/');
});

app.get('/subdomain-auth', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const next = String(req.query.next || '');
  const target = subdomainAuthTarget(req);
  if (!target) return res.status(400).send('Ogiltig subdomän.');
  let nextUrl;
  try {
    nextUrl = new URL(next);
  } catch {
    return res.status(400).send('Ogiltig returadress.');
  }
  if (nextUrl.hostname.toLowerCase() !== target.host) return res.status(400).send('Returadressen matchar inte subdomänen.');
  if (subdomainAuthSessionValid(req, target)) return res.redirect(next);
  subdomainTotpSecret();
  res.send(renderSubdomainAuthPage({ target, next }));
});

app.post('/subdomain-auth', express.urlencoded({ extended: false }), async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const next = String(req.body.next || '');
  const target = subdomainAuthTarget({ ...req, query: { next } });
  if (!target) return res.status(400).send('Ogiltig subdomän.');
  let nextUrl;
  try {
    nextUrl = new URL(next);
  } catch {
    return res.status(400).send('Ogiltig returadress.');
  }
  if (nextUrl.hostname.toLowerCase() !== target.host) return res.status(400).send('Returadressen matchar inte subdomänen.');
  const portalVerification = verifyAnyPortalTwoFactorCode(req.body.code);
  const sharedMatchedStep = portalVerification.ok ? 0 : matchingTotpStep(subdomainTotpSecret(), req.body.code);
  if (!portalVerification.ok && sharedMatchedStep === null) {
    console.warn(`Subdomain 2FA failed for ${target.key}: checked ${portalVerification.checked || 0} portal 2FA secrets`);
    return res.status(403).send(renderSubdomainAuthPage({ target, next, error: 'Authenticator-koden är felaktig.' }));
  }
  setSubdomainAuthCookie(res, target);
  res.set('Cache-Control', 'no-store');
  res.send(renderSubdomainAuthSuccessPage({ target, next, tokenUrl: withSubdomainAuthToken(next, target) }));
});

app.get('/api/me', async (req, res) => {
  if (req.session.userId) {
    let user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
    const cachedUntil = user ? (serverRoleChecks.get(Number(user.id)) || 0) : 0;
    if (user && cachedUntil <= Date.now()) {
      try {
        const roles = await getDiscordMemberRolesStrict(user.discord_id);
        user = persistDiscordRoles(user, roles);
        serverRoleChecks.set(Number(user.id), Date.now() + 60_000);
      } catch (error) {
        console.warn(`Kunde inte uppdatera Discord-roller vid /api/me för ${user.discord_id}:`, error.message);
      }
    }
  }
  const viewer = getViewer(req.session.userId);
  const maintenance = isMaintenanceEnabled();
  if (!viewer) return res.json({ user: null, maintenance });

  const application = db.prepare(`
    SELECT id, status, admin_note, created_at, updated_at
    FROM applications
    WHERE user_id = ?
    ORDER BY created_at DESC
    LIMIT 1
  `).get(viewer.id);

  res.json({ user: viewer, application: application || null, maintenance });
});

function getLegalAcceptance(userId) {
  return db.prepare(`
    SELECT id, accepted_at
    FROM legal_acceptances
    WHERE user_id = ?
      AND terms_version = ?
      AND privacy_version = ?
      AND accepted_terms = 1
      AND acknowledged_privacy = 1
    ORDER BY accepted_at DESC
    LIMIT 1
  `).get(userId, LEGAL_TERMS_VERSION, LEGAL_PRIVACY_VERSION);
}

app.get('/api/legal/preauth/status', (req, res) => {
  const user = req.session?.userId
    ? db.prepare('SELECT id, discord_id FROM users WHERE id = ?').get(req.session.userId)
    : null;
  const accountAccepted = user ? getLegalAcceptance(user.id) : null;
  const preauth = readLegalPreauth(req);

  res.json({
    required: !accountAccepted && !preauth,
    accepted: Boolean(accountAccepted || preauth),
    acceptedAt: accountAccepted?.accepted_at || preauth?.payload?.acceptedAt || null,
    source: accountAccepted ? 'account' : (preauth ? 'browser' : null),
    termsVersion: LEGAL_TERMS_VERSION,
    privacyVersion: LEGAL_PRIVACY_VERSION,
    redirectUrl: '/auth/discord'
  });
});

app.post('/api/legal/preauth/accept', actorRateLimit({ windowMs: 10 * 60_000, max: 12, prefix: 'legal-preauth-accept' }), (req, res) => {
  const { acceptedTerms, acknowledgedPrivacy } = req.body || {};
  if (!acceptedTerms || !acknowledgedPrivacy) {
    return res.status(400).json({
      error: 'Du behöver acceptera användarvillkoren och bekräfta att du har läst integritetspolicyn innan Discord-inloggningen.'
    });
  }

  const preauth = createLegalPreauth(req, res);

  res.json({
    ok: true,
    acceptedAt: preauth.payload.acceptedAt,
    termsVersion: LEGAL_TERMS_VERSION,
    privacyVersion: LEGAL_PRIVACY_VERSION,
    redirectUrl: '/auth/discord'
  });
});

app.get('/api/legal/status', requireAuth, (req, res) => {
  const user = db.prepare('SELECT id, discord_id FROM users WHERE id = ?').get(req.session.userId);
  if (!user) return res.status(401).json({ error: 'Sessionens användare finns inte längre.' });
  const accepted = getLegalAcceptance(user.id);
  res.json({
    required: !accepted,
    acceptedAt: accepted?.accepted_at || null,
    termsVersion: LEGAL_TERMS_VERSION,
    privacyVersion: LEGAL_PRIVACY_VERSION
  });
});

app.post('/api/legal/accept', requireAuth, actorRateLimit({ windowMs: 10 * 60_000, max: 12, prefix: 'legal-accept' }), (req, res) => {
  const user = db.prepare('SELECT id, discord_id FROM users WHERE id = ?').get(req.session.userId);
  if (!user) return res.status(401).json({ error: 'Sessionens användare finns inte längre.' });

  const { acceptedTerms, acknowledgedPrivacy } = req.body || {};
  if (!acceptedTerms || !acknowledgedPrivacy) {
    return res.status(400).json({
      error: 'Du behöver acceptera användarvillkoren och bekräfta att du har läst integritetspolicyn.'
    });
  }

  saveLegalAcceptanceForUser(user, req, 'post_login_modal');

  res.json({
    ok: true,
    acceptedAt: new Date().toISOString(),
    termsVersion: LEGAL_TERMS_VERSION,
    privacyVersion: LEGAL_PRIVACY_VERSION
  });
});

const userRoleRefreshes = new Map();
app.get('/api/me/refresh-roles', requireAuth, async (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
  if (!user) return res.status(401).json({ error: 'Sessionens användare finns inte längre.' });

  const cached = userRoleRefreshes.get(Number(user.id));
  if (cached && cached.expiresAt > Date.now()) {
    return res.json({ user: getViewer(user.id), changed: false, cached: true });
  }
  try {
    const roles = (await getDiscordMemberRolesStrict(user.discord_id)).map(String).sort();
    const previousViewer = getViewer(user.id) || getPublicUser(user);
    persistDiscordRoles(user, roles);
    const nextViewer = getViewer(user.id);
    const permissionKeys = [
      'displayRole',
      'isOwner',
      'isHeadOfDevelopment',
      'isDeveloper',
      'isAdmin',
      'canAccessDev',
      'hasApprovedDevProgram',
      'canAccessFivemConfigs',
      'canAccessAdmin',
      'canManageTickets',
      'canAccessWhitelist',
      'whitelisted',
      'twoFactorRequiredForInternalTools',
      'hasTwoFactorEnabled',
      'requiresTwoFactorSetup'
    ];
    const changed = JSON.stringify([...(previousViewer.roles || [])].map(String).sort()) !== JSON.stringify(nextViewer.roles)
      || permissionKeys.some((key) => previousViewer[key] !== nextViewer[key])
      || JSON.stringify(previousViewer.portalPageAccess || {}) !== JSON.stringify(nextViewer.portalPageAccess || {});
    userRoleRefreshes.set(Number(user.id), { expiresAt: Date.now() + 30_000 });
    serverRoleChecks.set(Number(user.id), Date.now() + 60_000);
    res.json({ user: nextViewer, changed, cached: false });
  } catch (error) {
    console.error(`Could not refresh Discord roles for ${user.discord_id}:`, error.message);
    res.status(503).json({ error: 'Discord-rollerna kunde inte kontrolleras just nu. Befintliga behörigheter behålls.' });
  }
});

app.get('/api/maintenance', (req, res) => {
  res.json({ enabled: isMaintenanceEnabled() });
});

app.get('/api/announcement-media/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  if (!/^[a-f0-9]{40}\.(png|jpg|webp)$/.test(filename)) {
    return res.status(404).json({ error: 'Bilden hittades inte' });
  }
  res.sendFile(filename, { root: announcementMediaDir }, (error) => {
    if (error && !res.headersSent) res.status(404).json({ error: 'Bilden hittades inte' });
  });
});

app.put('/api/maintenance', requireDeveloper, (req, res) => {
  const enabled = Boolean(req.body.enabled);
  db.prepare(`
    INSERT INTO portal_settings (key, value, updated_by, updated_at)
    VALUES ('maintenance_mode', ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updated_by = excluded.updated_by,
      updated_at = CURRENT_TIMESTAMP
  `).run(enabled ? 'true' : 'false', req.currentUser.id);
  res.json({ enabled });
});

app.get('/api/home', async (req, res) => {
  const announcements = db.prepare(`
    SELECT id, kind, title, body, image_url, created_at
    FROM announcements
    WHERE is_published = 1
    ORDER BY created_at DESC
    LIMIT 6
  `).all();

  const pages = db.prepare('SELECT slug, title, updated_at FROM content_pages ORDER BY slug').all();
  const server = await fetchServerStatus();

  res.json({ announcements, pages, server });
});

app.get('/api/announcements', (_req, res) => {
  const announcements = db.prepare(`
    SELECT id, kind, title, body, image_url, created_at
    FROM announcements
    WHERE is_published = 1
    ORDER BY created_at DESC
  `).all();
  res.json({ announcements });
});

app.get('/api/health', async (_req, res) => {
  let database = false;
  try {
    database = Number(db.prepare('SELECT 1 AS ok').get().ok) === 1;
  } catch {}
  const fivem = await fetchServerStatus();
  const liveMap = liveMapStatusPayload();
  res.status(database ? 200 : 503).json({
    web: true,
    database,
    fivem: {
      online: Boolean(fivem.online),
      players: Number(fivem.players || 0),
      maxPlayers: Number(fivem.maxPlayers || 0)
    },
    liveMap,
    checkedAt: new Date().toISOString()
  });
});

app.post(
  '/api/applications',
  requireAuth,
  actorRateLimit({ windowMs: 60 * 60_000, max: 3, prefix: 'application-submit' }),
  (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
  if (roleFlags(user).canAccessWhitelist) {
    return res.status(400).json({ error: 'Du har redan en roll som ger åtkomst till servern' });
  }

  const existing = db.prepare(`
    SELECT * FROM applications
    WHERE user_id = ? AND status IN ('pending', 'accepted')
    ORDER BY created_at DESC LIMIT 1
  `).get(user.id);

  if (existing && existing.status === 'pending') return res.status(400).json({ error: 'Du har redan en väntande ansökan' });
  if (existing && existing.status === 'accepted') return res.status(400).json({ error: 'Din ansökan är redan godkänd' });

  const characterName = String(req.body.characterName || '').trim();
  const age = String(req.body.age || '').trim();
  const experience = String(req.body.experience || '').trim();
  const whyJoin = String(req.body.whyJoin || '').trim();
  const characterStory = String(req.body.characterStory || '').trim();
  const rulesAnswer = String(req.body.rulesAnswer || '').trim();
  if (characterName.length < 2 || characterName.length > 100
    || age.length > 50 || experience.length > 3000
    || whyJoin.length < 20 || whyJoin.length > 4000
    || characterStory.length < 20 || characterStory.length > 8000
    || rulesAnswer.length > 4000) {
    return res.status(400).json({
      error: 'Kontrollera fältens längd. Karaktärsnamn krävs och längre svar måste innehålla 20–8000 tecken.'
    });
  }

  const result = db.prepare(`
    INSERT INTO applications (user_id, character_name, age, experience, why_join, character_story, rules_answer)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(user.id, characterName, age || '', experience || '', whyJoin, characterStory, rulesAnswer || '');

  createStaffNotification(
    'application',
    'Ny whitelistansökan',
    `${user.global_name || user.username}: ${characterName}`,
    '/admin/applications',
    'admin'
  );
  res.json({ ok: true, id: result.lastInsertRowid });
});

app.get('/api/application/my', requireAuth, (req, res) => {
  const appRow = db.prepare(`
    SELECT * FROM applications
    WHERE user_id = ?
    ORDER BY created_at DESC
    LIMIT 1
  `).get(req.session.userId);
  res.json({ application: appRow || null });
});

app.get('/api/pages/:slug', (req, res) => {
  const page = db.prepare('SELECT slug, title, content, updated_at FROM content_pages WHERE slug = ?').get(req.params.slug);
  if (!page) return res.status(404).json({ error: 'Sidan hittades inte' });
  res.json({ page: { ...page, content: sanitizeContentHtml(page.content) } });
});

function getTicketStaffAssignments(ticketId) {
  return db.prepare(`
    SELECT ticket_staff_assignments.ticket_id,
      ticket_staff_assignments.user_id,
      ticket_staff_assignments.is_claimant,
      ticket_staff_assignments.created_at,
      users.discord_id,
      users.username,
      users.global_name,
      users.avatar
    FROM ticket_staff_assignments
    JOIN users ON users.id = ticket_staff_assignments.user_id
    WHERE ticket_staff_assignments.ticket_id = ?
    ORDER BY ticket_staff_assignments.is_claimant DESC,
      COALESCE(users.global_name, users.username) COLLATE NOCASE ASC
  `).all(ticketId);
}

function addTicketClaimants(tickets) {
  const claimant = db.prepare(`
    SELECT users.id, users.username, users.global_name
    FROM ticket_staff_assignments
    JOIN users ON users.id = ticket_staff_assignments.user_id
    WHERE ticket_staff_assignments.ticket_id = ?
      AND ticket_staff_assignments.is_claimant = 1
    LIMIT 1
  `);
  return tickets.map((ticket) => ({
    ...ticket,
    claimant: claimant.get(ticket.id) || null
  }));
}

app.get('/api/tickets', requireWhitelist, (req, res) => {
  const user = req.currentUser;
  const flags = roleFlags(user);
  const scope = String(req.query.scope || '');
  const staffCategory = ['question', 'player_report'].includes(String(req.query.category || ''))
    ? String(req.query.category)
    : '';
  let tickets;

  if (scope === 'mine') {
    tickets = db.prepare(`
      SELECT * FROM tickets
      WHERE user_id = ?
        AND (status != 'closed' OR category = 'bug')
      ORDER BY updated_at DESC
    `).all(user.id);
  } else if (scope === 'staff' && flags.canManageTickets) {
    if (staffCategory) {
      tickets = db.prepare(`
        SELECT tickets.*, users.username, users.global_name
        FROM tickets
        JOIN users ON users.id = tickets.user_id
        WHERE tickets.category = ? AND tickets.status = 'open'
        ORDER BY tickets.updated_at DESC
      `).all(staffCategory);
    } else {
      tickets = db.prepare(`
        SELECT tickets.*, users.username, users.global_name
        FROM tickets
        JOIN users ON users.id = tickets.user_id
        WHERE tickets.category != 'bug' AND tickets.status = 'open'
        ORDER BY tickets.updated_at DESC
      `).all();
    }
  } else if (flags.canAccessDev) {
    // Ägare och utvecklare ser allt.
    tickets = db.prepare(`
      SELECT tickets.*, users.username, users.global_name
      FROM tickets
      JOIN users ON users.id = tickets.user_id
      ORDER BY tickets.updated_at DESC
    `).all();
  } else if (!flags.canManageTickets) {
    tickets = db.prepare(`
      SELECT * FROM tickets
      WHERE user_id = ?
      ORDER BY updated_at DESC
    `).all(user.id);
  } else {
    tickets = db.prepare(`
      SELECT tickets.*, users.username, users.global_name
      FROM tickets
      JOIN users ON users.id = tickets.user_id
      WHERE tickets.category != 'bug'
      ORDER BY tickets.updated_at DESC
    `).all();
  }

  res.json({
    tickets: flags.canManageTickets && scope !== 'mine'
      ? addTicketClaimants(tickets)
      : tickets
  });
});

app.get('/api/dev/tickets', requireDeveloper, (req, res) => {
  const tickets = db.prepare(`
    SELECT tickets.*, users.username, users.global_name
    FROM tickets
    JOIN users ON users.id = tickets.user_id
    WHERE tickets.category = 'bug'
    ORDER BY tickets.updated_at DESC
  `).all();
  res.json({ tickets });
});

app.get('/api/admin/tickets/closed', requireAdmin, (req, res) => {
  const query = String(req.query.q || '').trim().slice(0, 100);
  const like = `%${query.replace(/[%_]/g, '\\$&')}%`;
  const ticketId = /^\d+$/.test(query.replace(/^#/, '')) ? Number(query.replace(/^#/, '')) : -1;
  const tickets = db.prepare(`
    SELECT tickets.*, users.username, users.global_name, users.discord_id
    FROM tickets
    JOIN users ON users.id = tickets.user_id
    WHERE tickets.status = 'closed'
      AND tickets.category != 'bug'
      AND (
        ? = ''
        OR tickets.id = ?
        OR tickets.title LIKE ? ESCAPE '\\'
        OR users.discord_id LIKE ? ESCAPE '\\'
        OR users.username LIKE ? ESCAPE '\\'
        OR users.global_name LIKE ? ESCAPE '\\'
      )
    ORDER BY tickets.updated_at DESC, tickets.id DESC
    LIMIT 500
  `).all(query, ticketId, like, like, like, like);
  res.json({ tickets: addTicketClaimants(tickets) });
});

app.post(
  '/api/tickets',
  requireWhitelist,
  actorRateLimit({ windowMs: 60 * 60_000, max: 10, prefix: 'ticket-create' }),
  (req, res) => {
  const category = String(req.body.category || '');
  const title = String(req.body.title || '').trim();
  const message = String(req.body.message || '').trim();
  const validCategories = ['question', 'bug', 'player_report'];
  if (!validCategories.includes(category)) return res.status(400).json({ error: 'Ogiltig kategori' });
  if (title.length < 3 || title.length > 160 || message.length < 1 || message.length > 5000) {
    return res.status(400).json({ error: 'Titeln måste vara 3–160 tecken och meddelandet högst 5000 tecken.' });
  }

  const create = db.transaction(() => {
    const ticket = db.prepare('INSERT INTO tickets (user_id, category, title) VALUES (?, ?, ?)').run(req.currentUser.id, category, title);
    db.prepare('INSERT INTO ticket_messages (ticket_id, user_id, message, is_admin) VALUES (?, ?, ?, ?)')
      .run(ticket.lastInsertRowid, req.currentUser.id, message, toIntBool(roleFlags(req.currentUser).canManageTickets));
    return ticket.lastInsertRowid;
  });

  const id = create();
  const creatorName = req.currentUser.global_name || req.currentUser.username;
  const ticketTypeName = category === 'bug' ? 'Bugg / Dev' : category === 'player_report' ? 'Spelarrapport' : 'Supportfråga';
  createStaffNotification(
    'ticket',
    category === 'bug' ? 'Ny dev-ticket' : `Ny ${ticketTypeName.toLowerCase()}`,
    `#${id} · ${ticketTypeName} · ${title} · ${creatorName}`,
    category === 'bug' ? '/admin/dev-tickets' : category === 'player_report' ? '/admin/tickets/reports' : '/admin/tickets/questions',
    category === 'bug' ? 'dev' : 'staff'
  );
  void sendTicketWebhook({ id, category, title, message, creatorName })
    .catch((error) => console.warn('Could not send ticket webhook:', error.message));
  res.json({ ok: true, id });
});

app.post(
  '/api/tickets/test',
  requireStaffOrDeveloper,
  actorRateLimit({ windowMs: 10 * 60_000, max: 30, prefix: 'ticket-test-create' }),
  (req, res) => {
    const category = String(req.body.category || '');
    const validCategories = ['question', 'bug', 'player_report'];
    if (!validCategories.includes(category)) return res.status(400).json({ error: 'Ogiltig testkategori' });
    if (category === 'bug' && !roleFlags(req.currentUser).canAccessDev) {
      return res.status(403).json({ error: 'Endast utvecklare och högre kan skapa testärenden för dev.' });
    }

    const categoryNames = {
      question: 'Supportfråga',
      bug: 'Bugg/dev',
      player_report: 'Spelarrapport'
    };
    const creatorName = req.currentUser.global_name || req.currentUser.username || 'Okänd';
    const title = `[TEST] ${categoryNames[category]} · ${new Date().toLocaleString('sv-SE')}`.slice(0, 160);
    const message = [
      'Detta är ett automatiskt skapat testärende från portalens testknapp.',
      `Typ: ${categoryNames[category]}`,
      `Skapad av: ${creatorName}`,
      '',
      'Använd detta för att testa listor, notiser, Discord-webhook, claim, svar, stängning och dev-todo-flöde.'
    ].join('\n');

    const create = db.transaction(() => {
      const ticket = db.prepare('INSERT INTO tickets (user_id, category, title) VALUES (?, ?, ?)').run(req.currentUser.id, category, title);
      db.prepare('INSERT INTO ticket_messages (ticket_id, user_id, message, is_admin) VALUES (?, ?, ?, ?)')
        .run(ticket.lastInsertRowid, req.currentUser.id, message, 1);
      return ticket.lastInsertRowid;
    });

    const id = create();
    createStaffNotification(
      'ticket',
      category === 'bug' ? 'Test: ny dev-ticket' : `Test: ny ${categoryNames[category].toLowerCase()}`,
      `#${id} · ${categoryNames[category]} · ${title} · ${creatorName}`,
      category === 'bug' ? '/admin/dev-tickets' : category === 'player_report' ? '/admin/tickets/reports' : '/admin/tickets/questions',
      category === 'bug' ? 'dev' : 'staff'
    );
    void sendTicketWebhook({ id, category, title, message, creatorName })
      .catch((error) => console.warn('Could not send test ticket webhook:', error.message));
    try {
      writeAuditLog(
        req.currentUser,
        'ticket-test-create',
        'ticket',
        id,
        `Skapade testärende #${id} (${categoryNames[category]})`
      );
    } catch (error) {
      console.warn('Could not write test ticket audit log:', error.message);
    }
    res.json({ ok: true, id });
  }
);

app.get('/api/tickets/:id', requireWhitelist, (req, res) => {
  const ticket = db.prepare(`
    SELECT tickets.*, users.username, users.global_name, users.avatar, users.discord_id
    FROM tickets
    JOIN users ON users.id = tickets.user_id
    WHERE tickets.id = ?
  `).get(req.params.id);

  if (!ticket) return res.status(404).json({ error: 'Ärendet hittades inte' });
  if (!canAccessTicket(req.currentUser, ticket)) return res.status(403).json({ error: 'Du saknar behörighet till ärendet' });

  const messages = db.prepare(`
    SELECT ticket_messages.*, users.username, users.global_name, users.avatar, users.discord_id
    FROM ticket_messages
    JOIN users ON users.id = ticket_messages.user_id
    WHERE ticket_id = ?
    ORDER BY ticket_messages.created_at ASC
  `).all(ticket.id);

  const linkedTask = roleFlags(req.currentUser).canAccessDev && ticket.category === 'bug'
    ? db.prepare(`
      SELECT id, title, status, priority
      FROM dev_tasks
      WHERE source_ticket_id = ?
      LIMIT 1
    `).get(ticket.id) || null
    : null;

  const staffAssignments = roleFlags(req.currentUser).canManageTickets && ticket.category !== 'bug'
    ? getTicketStaffAssignments(ticket.id)
    : [];

  res.json({ ticket, messages, linkedTask, staffAssignments });
});

app.get('/api/staff/ticket-assignees', requireStaff, (_req, res) => {
  const users = db.prepare('SELECT * FROM users ORDER BY COALESCE(global_name, username) COLLATE NOCASE ASC')
    .all()
    .filter((user) => roleFlags(user).canManageTickets)
    .map((user) => {
      const flags = roleFlags(user);
      return {
        id: user.id,
        discord_id: user.discord_id,
        username: user.username,
        global_name: user.global_name,
        displayRole: getPublicUser(user).displayRole,
        canAccessAdmin: flags.canAccessAdmin
      };
    });
  res.json({ users });
});

app.post(
  '/api/staff/tickets/:id/claim',
  requireStaff,
  actorRateLimit({ windowMs: 10 * 60_000, max: 30, prefix: 'ticket-claim' }),
  (req, res) => {
    const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(req.params.id);
    if (!ticket || ticket.category === 'bug') {
      return res.status(404).json({ error: 'Personalärendet hittades inte.' });
    }
    if (ticket.status !== 'open') return res.status(400).json({ error: 'Ett stängt ärende kan inte claimas.' });
    const current = db.prepare(`
      SELECT user_id
      FROM ticket_staff_assignments
      WHERE ticket_id = ? AND is_claimant = 1
    `).get(ticket.id);
    if (current) {
      if (Number(current.user_id) === Number(req.currentUser.id)) {
        return res.json({ ok: true, assignments: getTicketStaffAssignments(ticket.id) });
      }
      return res.status(409).json({ error: 'Ärendet är redan claimat av en annan personalmedlem.' });
    }
    try {
      db.prepare(`
        INSERT INTO ticket_staff_assignments (ticket_id, user_id, is_claimant, assigned_by)
        VALUES (?, ?, 1, ?)
      `).run(ticket.id, req.currentUser.id, req.currentUser.id);
    } catch (error) {
      if (String(error.message || '').includes('UNIQUE')) {
        return res.status(409).json({ error: 'Ärendet hann claimas av någon annan.' });
      }
      throw error;
    }
    res.json({ ok: true, assignments: getTicketStaffAssignments(ticket.id) });
  }
);

app.put(
  '/api/staff/tickets/:id/assignees',
  requireStaff,
  actorRateLimit({ windowMs: 10 * 60_000, max: 30, prefix: 'ticket-assignees' }),
  (req, res) => {
    const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(req.params.id);
    if (!ticket || ticket.category === 'bug') {
      return res.status(404).json({ error: 'Personalärendet hittades inte.' });
    }
    const claimant = db.prepare(`
      SELECT user_id
      FROM ticket_staff_assignments
      WHERE ticket_id = ? AND is_claimant = 1
    `).get(ticket.id);
    if (!claimant) return res.status(409).json({ error: 'Ärendet måste claimas innan fler kan läggas till.' });
    const flags = roleFlags(req.currentUser);
    if (Number(claimant.user_id) !== Number(req.currentUser.id) && !flags.canAccessAdmin) {
      return res.status(403).json({ error: 'Endast den som claimat ärendet eller admin kan ändra ansvariga.' });
    }
    const userIds = [...new Set((Array.isArray(req.body.userIds) ? req.body.userIds : [])
      .map(Number).filter(Number.isInteger))];
    if (userIds.length > 30) return res.status(400).json({ error: 'För många ansvariga.' });
    const eligible = new Set(db.prepare('SELECT * FROM users').all()
      .filter((user) => roleFlags(user).canManageTickets)
      .map((user) => Number(user.id)));
    if (userIds.some((id) => !eligible.has(id))) {
      return res.status(400).json({ error: 'En vald användare saknar personalbehörighet.' });
    }
    const members = userIds.filter((id) => id !== Number(claimant.user_id));
    const update = db.transaction(() => {
      db.prepare(`
        DELETE FROM ticket_staff_assignments
        WHERE ticket_id = ? AND is_claimant = 0
      `).run(ticket.id);
      const insert = db.prepare(`
        INSERT INTO ticket_staff_assignments (ticket_id, user_id, is_claimant, assigned_by)
        VALUES (?, ?, 0, ?)
      `);
      for (const userId of members) insert.run(ticket.id, userId, req.currentUser.id);
    });
    update();
    res.json({ ok: true, assignments: getTicketStaffAssignments(ticket.id) });
  }
);

app.post(
  '/api/tickets/:id/messages',
  requireWhitelist,
  actorRateLimit({ windowMs: 10 * 60_000, max: 60, prefix: 'ticket-message' }),
  (req, res) => {
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ärendet hittades inte' });
  if (!canAccessTicket(req.currentUser, ticket)) return res.status(403).json({ error: 'Du saknar behörighet till ärendet' });
  if (ticket.status === 'closed') return res.status(400).json({ error: 'Ärendet är stängt' });
  const message = String(req.body.message || '').trim();
  if (!message || message.length > 5000) return res.status(400).json({ error: 'Meddelandet måste innehålla 1–5000 tecken' });

  db.prepare('INSERT INTO ticket_messages (ticket_id, user_id, message, is_admin) VALUES (?, ?, ?, ?)')
    .run(ticket.id, req.currentUser.id, message, toIntBool(roleFlags(req.currentUser).canManageTickets));
  db.prepare('UPDATE tickets SET updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(ticket.id);
  res.json({ ok: true });
});

app.post('/api/tickets/:id/status', requireWhitelist, (req, res) => {
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ärendet hittades inte' });
  if (!canManageTicket(req.currentUser, ticket)) return res.status(403).json({ error: 'Du saknar behörighet till ärendet' });
  const status = req.body.status === 'closed' ? 'closed' : 'open';
  db.prepare('UPDATE tickets SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(status, req.params.id);
  res.json({ ok: true });
});

app.post(
  '/api/queue/join',
  requireWhitelist,
  actorRateLimit({ windowMs: 10 * 60_000, max: 20, prefix: 'queue-join' }),
  async (req, res) => {
  cleanupQueue();
  const ipHash = queueIpHash(req);
  const sharedIpAllowed = String(process.env.QUEUE_ALLOW_SHARED_IP || 'true').toLowerCase() === 'true';
  const ipConflict = !sharedIpAllowed && db.prepare(`
    SELECT server_queue.id
    FROM server_queue
    WHERE server_queue.ip_hash = ?
      AND server_queue.user_id != ?
      AND server_queue.status IN ('waiting', 'ready', 'admitted', 'playing', 'reconnecting')
    LIMIT 1
  `).get(ipHash, req.currentUser.id);
  if (ipConflict) {
    void sendQueueAlert('duplicate_ip', 'Flera köplatser från samma nätverk blockerades', {
      Försök: req.currentUser.global_name || req.currentUser.username,
      Discord: req.currentUser.discord_id,
      Nätverk: ipHash.slice(0, 12)
    }, ipHash);
    return res.status(409).json({
      error: 'En annan köplats är redan aktiv från ditt nätverk. Kontakta personalen om flera personer spelar från samma hem.'
    });
  }
  const existing = db.prepare('SELECT * FROM server_queue WHERE user_id = ?').get(req.currentUser.id);
  if (!existing) {
    db.prepare(`
      INSERT INTO server_queue (user_id, status, joined_at, last_seen_at, ip_hash)
      VALUES (?, 'waiting', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, ?)
    `).run(req.currentUser.id, ipHash);
  } else {
    db.prepare(`
      UPDATE server_queue SET last_seen_at = CURRENT_TIMESTAMP, ip_hash = ? WHERE id = ?
    `).run(ipHash, existing.id);
  }
  await advanceQueue();
  res.json({ ok: true, queue: queueStatusForUser(req.currentUser.id) });
});

app.get('/api/queue/status', requireWhitelist, async (req, res) => {
  await advanceQueue();
  res.json({ queue: queueStatusForUser(req.currentUser.id) });
});

app.post('/api/queue/heartbeat', requireWhitelist, async (req, res) => {
  db.prepare(`
    UPDATE server_queue
    SET last_seen_at = CURRENT_TIMESTAMP
    WHERE user_id = ? AND status IN ('waiting', 'ready')
  `).run(req.currentUser.id);
  await advanceQueue();
  res.json({ ok: true, queue: queueStatusForUser(req.currentUser.id) });
});

app.delete('/api/queue/leave', requireWhitelist, (req, res) => {
  db.prepare(`
    DELETE FROM server_queue
    WHERE user_id = ? AND status IN ('waiting', 'ready')
  `).run(req.currentUser.id);
  res.json({ ok: true });
});

app.post('/api/queue/leave', requireWhitelist, (req, res) => {
  db.prepare(`
    DELETE FROM server_queue
    WHERE user_id = ? AND status IN ('waiting', 'ready')
  `).run(req.currentUser.id);
  res.json({ ok: true });
});

app.get('/api/staff/queue', requireStaff, async (_req, res) => {
  await advanceQueue();
  const entries = db.prepare(`
    SELECT server_queue.*, users.username, users.global_name, users.discord_id
    FROM server_queue
    JOIN users ON users.id = server_queue.user_id
    WHERE server_queue.status IN ('waiting', 'ready', 'admitted', 'playing', 'reconnecting')
    ORDER BY
      CASE server_queue.status
        WHEN 'playing' THEN 0
        WHEN 'reconnecting' THEN 1
        WHEN 'ready' THEN 2
        WHEN 'admitted' THEN 3
        ELSE 4
      END,
      server_queue.joined_at ASC
  `).all();
  res.json({ entries });
});

app.post('/api/internal/queue/verify', express.json(), async (req, res) => {
  if (!queueSecretMatches(req.get('X-Queue-Secret'))) {
    void sendQueueAlert('invalid_secret', 'FiveM-kön nekade en ogiltig serverhemlighet', {
      IP: req.ip
    }, req.ip);
    return res.status(401).json({ allowed: false, error: 'Ogiltig könyckel' });
  }
  const discordId = String(req.body.discordId || '').trim();
  if (!discordId) return res.status(400).json({ allowed: false, error: 'Discord ID saknas' });

  if (isMaintenanceEnabled()) {
    const joiningUser = db.prepare('SELECT * FROM users WHERE discord_id = ?').get(discordId);
    if (!joiningUser || !roleFlags(joiningUser).canAccessDev) {
      return res.json({
        allowed: false,
        maintenance: true,
        error: 'Servern är i underhållsläge. Endast utvecklare kan ansluta.'
      });
    }
  }

  await advanceQueue();
  const entry = db.prepare(`
    SELECT server_queue.*, users.global_name, users.username
    FROM server_queue
    JOIN users ON users.id = server_queue.user_id
    WHERE users.discord_id = ?
  `).get(discordId);

  if (!entry) {
    void sendQueueAlert('join_denied', 'Direktanslutning utan köplats blockerades', {
      Discord: discordId
    }, discordId);
    return res.json({ allowed: false, error: 'Gå med i serverkön via portalen först.' });
  }
  if (entry.status === 'reconnecting') {
    const reconnectExpiresAt = entry.reconnect_expires_at
      ? new Date(`${entry.reconnect_expires_at}Z`).getTime()
      : 0;
    if (reconnectExpiresAt > Date.now()) {
      db.prepare(`
        UPDATE server_queue
        SET status = 'admitted', admitted_at = CURRENT_TIMESTAMP,
            disconnected_at = NULL, reconnect_expires_at = NULL
        WHERE id = ? AND status = 'reconnecting'
      `).run(entry.id);
      return res.json({
        allowed: true,
        player: entry.global_name || entry.username,
        reconnect: true
      });
    }
    cleanupQueue();
    return res.json({ allowed: false, error: 'Dina 5 minuter har gått ut. Gå med i kön igen.' });
  }
  if (entry.status === 'playing') {
    return res.json({ allowed: false, error: 'Ditt Discord-konto är redan inne på servern.' });
  }
  if (entry.status === 'admitted' && entry.admitted_at) {
    const admittedAt = new Date(`${entry.admitted_at}Z`).getTime();
    if (admittedAt > Date.now() - 120_000) {
      return res.json({ allowed: true, player: entry.global_name || entry.username, retry: true });
    }
  }
  if (entry.status !== 'ready') {
    const status = queueStatusForUser(entry.user_id);
    return res.json({
      allowed: false,
      error: status.position
        ? `Du står på plats ${status.position} i kön. Vänta tills portalen säger att du kan ansluta.`
        : 'Du är inte redo att ansluta ännu.',
      position: status.position
    });
  }
  if (entry.ready_expires_at && new Date(`${entry.ready_expires_at}Z`).getTime() <= Date.now()) {
    cleanupQueue();
    return res.json({ allowed: false, error: 'Din anslutningstid har gått ut. Gå med i kön igen.' });
  }

  const admitted = db.prepare(`
    UPDATE server_queue
    SET status = 'admitted', admitted_at = CURRENT_TIMESTAMP
    WHERE id = ? AND status = 'ready'
  `).run(entry.id);
  if (Number(admitted.changes || 0) !== 1) {
    return res.json({ allowed: false, error: 'Köplatsen användes redan. Gå med i kön igen.' });
  }
  res.json({ allowed: true, player: entry.global_name || entry.username });
});

app.post('/api/internal/reports', requireReportSecret, (req, res) => {
  const reporterDiscordId = String(req.body.reporterDiscordId || '').trim();
  const reporterName = String(req.body.reporterName || 'Spelare').trim().slice(0, 100);
  const message = String(req.body.message || '').trim();
  const playerSource = Number(req.body.playerSource);
  if (!reporterDiscordId || message.length < 5 || message.length > 1500) {
    return res.status(400).json({ error: 'Discord-ID och meddelande på 5–1500 tecken krävs' });
  }
  const activeCount = Number(db.prepare(`
    SELECT COUNT(*) AS count
    FROM ingame_reports
    WHERE reporter_discord_id = ? AND status IN ('open', 'claimed')
  `).get(reporterDiscordId).count);
  if (activeCount >= 3) return res.status(429).json({ error: 'Du har redan tre aktiva rapporter' });

  const create = db.transaction(() => {
    const report = db.prepare(`
      INSERT INTO ingame_reports (
        reporter_discord_id, reporter_name, player_source, message
      )
      VALUES (?, ?, ?, ?)
    `).run(
      reporterDiscordId,
      reporterName,
      Number.isInteger(playerSource) ? playerSource : null,
      message
    );
    db.prepare(`
      INSERT INTO ingame_report_messages (
        report_id, author_type, author_discord_id, author_name,
        message, origin, delivered_ingame
      )
      VALUES (?, 'player', ?, ?, ?, 'ingame', 1)
    `).run(report.lastInsertRowid, reporterDiscordId, reporterName, message);
    return report.lastInsertRowid;
  });
  const id = create();
  createStaffNotification(
    'report',
    'Ny ingame report',
    `#${id} · ${reporterName}: ${message.slice(0, 180)}`,
    '/admin/reports',
    'staff'
  );
  res.json({ ok: true, id });
});

app.get('/api/internal/reports/open', requireReportSecret, (_req, res) => {
  const liveByDiscord = activeLivePlayersByDiscord();
  const reports = db.prepare(`
    SELECT *
    FROM ingame_reports
    WHERE status IN ('open', 'claimed')
    ORDER BY
      CASE status WHEN 'open' THEN 0 ELSE 1 END,
      created_at ASC
    LIMIT 100
  `).all().map((report) => withLiveReportStatus(report, liveByDiscord));
  res.json({ reports });
});

app.post('/api/internal/reports/:id/reply', requireReportSecret, (req, res) => {
  const report = db.prepare('SELECT * FROM ingame_reports WHERE id = ?').get(req.params.id);
  if (!report) return res.status(404).json({ error: 'Rapporten hittades inte' });
  if (report.status === 'closed') return res.status(400).json({ error: 'Rapporten är stängd' });
  const message = String(req.body.message || '').trim();
  const authorType = req.body.authorType === 'player' ? 'player' : 'staff';
  const authorName = String(req.body.authorName || (authorType === 'staff' ? 'Staff' : report.reporter_name)).trim().slice(0, 100);
  const authorDiscordId = String(req.body.authorDiscordId || '').trim();
  if (message.length < 1 || message.length > 1500) return res.status(400).json({ error: 'Meddelande krävs' });

  db.prepare(`
    INSERT INTO ingame_report_messages (
      report_id, author_type, author_discord_id, author_name,
      message, origin, delivered_ingame
    )
    VALUES (?, ?, ?, ?, ?, 'ingame', ?)
  `).run(report.id, authorType, authorDiscordId || null, authorName, message, authorType === 'staff' ? 0 : 1);
  db.prepare('UPDATE ingame_reports SET updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(report.id);
  res.json({ ok: true });
});

app.post('/api/internal/reports/:id/status', requireReportSecret, (req, res) => {
  const report = db.prepare('SELECT * FROM ingame_reports WHERE id = ?').get(req.params.id);
  if (!report) return res.status(404).json({ error: 'Rapporten hittades inte' });
  const action = String(req.body.action || '');
  const actorDiscordId = String(req.body.actorDiscordId || '').trim();
  const actorName = String(req.body.actorName || 'Staff').trim().slice(0, 100);

  if (action === 'claim') {
    db.prepare(`
      UPDATE ingame_reports
      SET status = 'claimed', claimed_by = NULL, claimed_discord_id = ?,
          claimed_name = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(actorDiscordId || null, actorName, report.id);
  } else if (action === 'close') {
    db.prepare(`
      UPDATE ingame_reports
      SET status = 'closed', closed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(report.id);
  } else if (action === 'reopen') {
    db.prepare(`
      UPDATE ingame_reports
      SET status = 'open', closed_at = NULL, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(report.id);
  } else {
    return res.status(400).json({ error: 'Ogiltig rapportåtgärd' });
  }
  res.json({ ok: true });
});

app.post('/api/internal/reports/poll', requireReportSecret, (req, res) => {
  const onlineDiscordIds = Array.isArray(req.body.onlineDiscordIds)
    ? [...new Set(req.body.onlineDiscordIds.map((id) => String(id || '').trim()).filter(Boolean))].slice(0, 512)
    : [];
  if (onlineDiscordIds.length === 0) return res.json({ messages: [] });
  const placeholders = onlineDiscordIds.map(() => '?').join(', ');
  const messages = db.prepare(`
    SELECT ingame_report_messages.id, ingame_report_messages.report_id,
      ingame_report_messages.author_name, ingame_report_messages.message,
      ingame_reports.reporter_discord_id
    FROM ingame_report_messages
    JOIN ingame_reports ON ingame_reports.id = ingame_report_messages.report_id
    WHERE ingame_report_messages.author_type = 'staff'
      AND ingame_report_messages.delivered_ingame = 0
      AND ingame_reports.reporter_discord_id IN (${placeholders})
    ORDER BY ingame_report_messages.created_at ASC
    LIMIT 100
  `).all(...onlineDiscordIds);
  if (messages.length > 0) {
    const markDelivered = db.prepare('UPDATE ingame_report_messages SET delivered_ingame = 1 WHERE id = ?');
    const deliver = db.transaction(() => {
      for (const message of messages) markDelivered.run(message.id);
    });
    deliver();
  }
  res.json({ messages });
});

app.post('/api/internal/players/snapshot', requireReportSecret, (req, res) => {
  if (!Array.isArray(req.body.players) || req.body.players.length > 512) {
    return res.status(400).json({ error: 'Ogiltig spelarlista' });
  }
  const players = req.body.players.map((player) => ({
    source: Number(player.source),
    name: String(player.name || 'Spelare').slice(0, 100),
    discordId: String(player.discordId || '').slice(0, 32),
    citizenId: String(player.citizenId || '').slice(0, 64),
    licenseId: String(player.licenseId || '').slice(0, 128),
    license2Id: String(player.license2Id || '').slice(0, 128),
    fivemId: String(player.fivemId || '').slice(0, 128),
    steamId: String(player.steamId || '').slice(0, 128),
    x: Number(player.x),
    y: Number(player.y),
    z: Number(player.z),
    heading: Number(player.heading || 0),
    health: Math.max(0, Math.min(200, Number(player.health || 0))),
    ping: Math.max(0, Number(player.ping || 0)),
    job: String(player.job || '').slice(0, 64),
    jobLabel: String(player.jobLabel || player.job || '').slice(0, 100),
    onDuty: Boolean(player.onDuty)
  })).filter((player) => (
    Number.isInteger(player.source)
    && Number.isFinite(player.x)
    && Number.isFinite(player.y)
    && Number.isFinite(player.z)
  ));
  livePlayerSnapshot = { updatedAt: Date.now(), players };
  const saveIdentifiers = db.prepare(`
    INSERT INTO player_identifiers (
      discord_id, citizen_id, license_id, license2_id, fivem_id,
      steam_id, last_source, last_seen_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(discord_id) DO UPDATE SET
      citizen_id = COALESCE(NULLIF(excluded.citizen_id, ''), player_identifiers.citizen_id),
      license_id = COALESCE(NULLIF(excluded.license_id, ''), player_identifiers.license_id),
      license2_id = COALESCE(NULLIF(excluded.license2_id, ''), player_identifiers.license2_id),
      fivem_id = COALESCE(NULLIF(excluded.fivem_id, ''), player_identifiers.fivem_id),
      steam_id = COALESCE(NULLIF(excluded.steam_id, ''), player_identifiers.steam_id),
      last_source = excluded.last_source,
      last_seen_at = CURRENT_TIMESTAMP
  `);
  const persistIdentifiers = db.transaction(() => {
    for (const player of players) {
      if (!player.discordId) continue;
      saveIdentifiers.run(
        player.discordId,
        player.citizenId,
        player.licenseId,
        player.license2Id,
        player.fivemId,
        player.steamId,
        player.source
      );
    }
  });
  persistIdentifiers();
  reconcileQueueWithLivePlayers(players);
  res.json({ ok: true, count: players.length });
});

app.post('/api/internal/live-map/markers', requireReportSecret, (req, res) => {
  try {
    const marker = insertLiveMapMarker({
      ...buildLiveMapMarkerInput(req.body),
      source: 'ingame'
    });
    res.status(201).json({ ok: true, marker });
  } catch (error) {
    res.status(400).json({ error: error.message || 'Kunde inte skapa kartmarkör' });
  }
});

app.get('/api/dev/live-players', requireDeveloper, async (_req, res) => {
  try {
    await syncDiscordGuildMembers();
  } catch (error) {
    console.warn('Could not sync Discord profiles for live map:', error.message);
  }
  const stale = Date.now() - livePlayerSnapshot.updatedAt > LIVE_PLAYER_SNAPSHOT_TTL_MS;
  const activePlayers = activeLivePlayers();
  const discordIds = [...new Set(activePlayers.map((player) => player.discordId).filter(Boolean))];
  const discordProfiles = new Map();
  if (discordIds.length > 0) {
    const placeholders = discordIds.map(() => '?').join(', ');
    const users = db.prepare(`
      SELECT discord_id, username, global_name, avatar
      FROM users
      WHERE discord_id IN (${placeholders})
    `).all(...discordIds);
    for (const user of users) discordProfiles.set(user.discord_id, user);
  }
  const players = activePlayers.map((player) => {
    const discord = discordProfiles.get(player.discordId);
    const discordName = discord?.global_name || discord?.username || player.name;
    return {
      ...player,
      discordName,
      discordUsername: discord?.username || '',
      discordAvatarUrl: discord?.avatar
        ? `https://cdn.discordapp.com/avatars/${discord.discord_id}/${discord.avatar}.png?size=128`
        : `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(discordName)}`,
      discordProfileUrl: player.discordId ? `https://discord.com/users/${player.discordId}` : ''
    };
  });
  res.json({
    online: !stale,
    updatedAt: livePlayerSnapshot.updatedAt || null,
    players,
    markers: activeLiveMapMarkers(),
    mapImageUrl: String(process.env.FIVEM_MAP_IMAGE_URL || ''),
    bounds: {
      minX: Number(process.env.FIVEM_MAP_MIN_X || -4000),
      maxX: Number(process.env.FIVEM_MAP_MAX_X || 4500),
      minY: Number(process.env.FIVEM_MAP_MIN_Y || -4500),
      maxY: Number(process.env.FIVEM_MAP_MAX_Y || 8000)
    }
  });
});

app.get('/api/staff/reports', requireStaff, (req, res) => {
  const liveByDiscord = activeLivePlayersByDiscord();
  const reports = db.prepare(`
    SELECT ingame_reports.*,
      (SELECT COUNT(*) FROM ingame_report_messages WHERE report_id = ingame_reports.id) AS message_count
    FROM ingame_reports
    ORDER BY
      CASE status WHEN 'open' THEN 0 WHEN 'claimed' THEN 1 ELSE 2 END,
      updated_at DESC
    LIMIT 250
  `).all().map((report) => withLiveReportStatus(report, liveByDiscord));
  res.json({ reports });
});

app.get('/api/staff/reports/:id', requireStaff, (req, res) => {
  const storedReport = db.prepare('SELECT * FROM ingame_reports WHERE id = ?').get(req.params.id);
  const report = storedReport ? withLiveReportStatus(storedReport) : null;
  if (!report) return res.status(404).json({ error: 'Rapporten hittades inte' });
  const messages = db.prepare(`
    SELECT *
    FROM ingame_report_messages
    WHERE report_id = ?
    ORDER BY created_at ASC, id ASC
  `).all(report.id);
  res.json({ report, messages });
});

app.post('/api/staff/reports/:id/reply', requireStaff, (req, res) => {
  const report = db.prepare('SELECT * FROM ingame_reports WHERE id = ?').get(req.params.id);
  if (!report) return res.status(404).json({ error: 'Rapporten hittades inte' });
  if (report.status === 'closed') return res.status(400).json({ error: 'Rapporten är stängd' });
  const message = String(req.body.message || '').trim();
  if (!message || message.length > 1500) return res.status(400).json({ error: 'Meddelande krävs' });
  const author = getPublicUser(req.currentUser);
  db.prepare(`
    INSERT INTO ingame_report_messages (
      report_id, author_type, author_discord_id, author_name,
      message, origin, delivered_ingame
    )
    VALUES (?, 'staff', ?, ?, ?, 'web', 0)
  `).run(report.id, req.currentUser.discord_id, author.globalName || author.username || 'Staff', message);
  db.prepare('UPDATE ingame_reports SET updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(report.id);
  res.json({ ok: true });
});

app.post('/api/staff/reports/:id/claim', requireStaff, (req, res) => {
  const report = db.prepare('SELECT * FROM ingame_reports WHERE id = ?').get(req.params.id);
  if (!report) return res.status(404).json({ error: 'Rapporten hittades inte' });
  const author = getPublicUser(req.currentUser);
  db.prepare(`
    UPDATE ingame_reports
    SET status = 'claimed', claimed_by = ?, claimed_discord_id = ?,
        claimed_name = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(req.currentUser.id, req.currentUser.discord_id, author.globalName || author.username || 'Staff', report.id);
  res.json({ ok: true });
});

app.post('/api/staff/reports/:id/status', requireStaff, (req, res) => {
  const report = db.prepare('SELECT * FROM ingame_reports WHERE id = ?').get(req.params.id);
  if (!report) return res.status(404).json({ error: 'Rapporten hittades inte' });
  const status = req.body.status === 'closed' ? 'closed' : 'open';
  if (status === 'closed') {
    db.prepare(`
      UPDATE ingame_reports
      SET status = 'closed', closed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(report.id);
  } else {
    db.prepare(`
      UPDATE ingame_reports
      SET status = 'open', closed_at = NULL, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(report.id);
  }
  res.json({ ok: true });
});

app.get('/api/staff/users', requireStaff, async (req, res) => {
  try {
    await syncDiscordGuildMembers();
  } catch (error) {
    console.warn('Could not sync offline Discord members:', error.message);
  }
  const liveByDiscord = activeLivePlayersByDiscord();
  const users = db.prepare(`
    SELECT id, discord_id, username, global_name, avatar
    FROM users
    ORDER BY COALESCE(global_name, username) COLLATE NOCASE ASC
    LIMIT 500
  `).all().map((user) => {
    const live = liveByDiscord.get(user.discord_id);
    return {
      ...user,
      online: Boolean(live),
      source: live?.source || null,
      job: live?.job || '',
      jobLabel: live?.jobLabel || '',
      onDuty: Boolean(live?.onDuty)
    };
  }).sort((a, b) => Number(b.online) - Number(a.online) || String(a.global_name || a.username).localeCompare(String(b.global_name || b.username), 'sv'));
  res.json({ users });
});

app.get('/api/staff/notifications', requireStaff, (req, res) => {
  const flags = roleFlags(req.currentUser);
  const audiences = ['staff'];
  if (flags.canAccessAdmin) audiences.push('admin');
  if (flags.canAccessDev) audiences.push('dev');
  const placeholders = audiences.map(() => '?').join(', ');
  const notifications = db.prepare(`
    SELECT staff_notifications.*,
      CASE WHEN notification_reads.notification_id IS NULL THEN 0 ELSE 1 END AS is_read
    FROM staff_notifications
    LEFT JOIN notification_reads
      ON notification_reads.notification_id = staff_notifications.id
      AND notification_reads.user_id = ?
    WHERE staff_notifications.audience IN (${placeholders})
    ORDER BY staff_notifications.created_at DESC, staff_notifications.id DESC
    LIMIT 50
  `).all(req.currentUser.id, ...audiences);
  const unread = notifications.filter((notification) => !notification.is_read).length;
  res.json({ notifications, unread });
});

app.post('/api/staff/notifications/read', requireStaff, (req, res) => {
  const ids = Array.isArray(req.body.ids)
    ? [...new Set(req.body.ids.map(Number).filter((id) => Number.isInteger(id) && id > 0))].slice(0, 100)
    : [];
  let notificationIds = ids;
  if (req.body.all === true) {
    notificationIds = db.prepare('SELECT id FROM staff_notifications ORDER BY id DESC LIMIT 100').all().map((row) => row.id);
  }
  const mark = db.prepare(`
    INSERT OR IGNORE INTO notification_reads (notification_id, user_id)
    VALUES (?, ?)
  `);
  const save = db.transaction(() => {
    for (const id of notificationIds) mark.run(id, req.currentUser.id);
  });
  save();
  res.json({ ok: true, count: notificationIds.length });
});

app.get('/api/staff/search', requireStaff, (req, res) => {
  const query = String(req.query.q || '').trim().slice(0, 100);
  if (query.length < 2 && !/^\d+$/.test(query)) return res.json({ players: [], tickets: [] });
  const like = `%${query.replace(/[%_]/g, '\\$&')}%`;
  const liveByDiscord = activeLivePlayersByDiscord();
  const players = db.prepare(`
    SELECT DISTINCT users.id, users.discord_id, users.username, users.global_name, users.avatar,
      users.last_web_seen_at,
      CASE
        WHEN datetime(users.last_web_seen_at) >= datetime('now', '-2 minutes') THEN 1
        ELSE 0
      END AS web_online,
      applications.character_name,
      player_identifiers.citizen_id, player_identifiers.license_id,
      player_identifiers.license2_id, player_identifiers.fivem_id,
      player_identifiers.steam_id, player_identifiers.last_source,
      player_identifiers.last_seen_at AS last_fivem_seen_at,
      (SELECT COUNT(*) FROM player_warnings WHERE player_warnings.user_id = users.id) AS warning_count,
      (SELECT COUNT(*) FROM discord_bans WHERE discord_bans.target_discord_id = users.discord_id) AS ban_count,
      (SELECT COUNT(*) FROM player_staff_notes WHERE player_staff_notes.user_id = users.id) AS staff_note_count
    FROM users
    LEFT JOIN applications ON applications.user_id = users.id
    LEFT JOIN player_identifiers ON player_identifiers.discord_id = users.discord_id
    WHERE users.discord_id LIKE ? ESCAPE '\\'
       OR users.username LIKE ? ESCAPE '\\'
       OR users.global_name LIKE ? ESCAPE '\\'
       OR applications.character_name LIKE ? ESCAPE '\\'
       OR player_identifiers.citizen_id LIKE ? ESCAPE '\\'
       OR player_identifiers.license_id LIKE ? ESCAPE '\\'
       OR player_identifiers.license2_id LIKE ? ESCAPE '\\'
       OR player_identifiers.fivem_id LIKE ? ESCAPE '\\'
       OR player_identifiers.steam_id LIKE ? ESCAPE '\\'
    ORDER BY users.global_name, users.username
    LIMIT 30
  `).all(like, like, like, like, like, like, like, like, like).map((player) => {
    const live = liveByDiscord.get(player.discord_id);
    return {
      ...player,
      online: Boolean(live),
      source: live?.source || player.last_source || null,
      citizen_id: live?.citizenId || player.citizen_id || '',
      license_id: live?.licenseId || player.license_id || '',
      license2_id: live?.license2Id || player.license2_id || '',
      fivem_id: live?.fivemId || player.fivem_id || '',
      steam_id: live?.steamId || player.steam_id || '',
      avatarUrl: player.avatar
        ? `https://cdn.discordapp.com/avatars/${player.discord_id}/${player.avatar}.png?size=128`
        : `https://cdn.discordapp.com/embed/avatars/${/^\d+$/.test(player.discord_id) ? Number(BigInt(player.discord_id) % 6n) : 0}.png`
    };
  });
  const ticketId = /^\d+$/.test(query) ? Number(query) : -1;
  const tickets = db.prepare(`
    SELECT tickets.id, tickets.title, tickets.category, tickets.status, tickets.created_at,
      users.discord_id, users.username, users.global_name
    FROM tickets
    JOIN users ON users.id = tickets.user_id
    WHERE tickets.id = ?
       OR tickets.title LIKE ? ESCAPE '\\'
       OR users.discord_id LIKE ? ESCAPE '\\'
       OR users.global_name LIKE ? ESCAPE '\\'
    ORDER BY tickets.updated_at DESC
    LIMIT 30
  `).all(ticketId, like, like, like);
  res.json({ players, tickets });
});

app.get('/api/staff/players/:id/notes', requireStaff, (req, res) => {
  const userId = Number(req.params.id);
  if (!Number.isInteger(userId)) return res.status(400).json({ error: 'Ogiltig spelare.' });
  if (!db.prepare('SELECT id FROM users WHERE id = ?').get(userId)) {
    return res.status(404).json({ error: 'Spelaren hittades inte.' });
  }
  const notes = db.prepare(`
    SELECT player_staff_notes.*,
      author.username AS author_username,
      author.global_name AS author_global_name
    FROM player_staff_notes
    JOIN users AS author ON author.id = player_staff_notes.created_by
    WHERE player_staff_notes.user_id = ?
    ORDER BY player_staff_notes.created_at DESC, player_staff_notes.id DESC
    LIMIT 50
  `).all(userId);
  res.json({ notes });
});

app.post('/api/staff/players/:id/notes', requireStaff, actorRateLimit({ windowMs: 10 * 60_000, max: 30, prefix: 'player-staff-note' }), (req, res) => {
  const userId = Number(req.params.id);
  const body = String(req.body.body || '').trim();
  if (!Number.isInteger(userId)) return res.status(400).json({ error: 'Ogiltig spelare.' });
  if (body.length < 2 || body.length > 2000) return res.status(400).json({ error: 'Anteckningen måste vara 2–2000 tecken.' });
  const target = db.prepare('SELECT id, discord_id, username, global_name FROM users WHERE id = ?').get(userId);
  if (!target) return res.status(404).json({ error: 'Spelaren hittades inte.' });
  const result = db.prepare(`
    INSERT INTO player_staff_notes (user_id, body, created_by)
    VALUES (?, ?, ?)
  `).run(userId, body, req.currentUser.id);
  writeAuditLog(
    req.currentUser,
    'player-note-create',
    'user',
    String(userId),
    `Skrev spelaranteckning på ${target.global_name || target.username || target.discord_id}`
  );
  const note = db.prepare(`
    SELECT player_staff_notes.*,
      author.username AS author_username,
      author.global_name AS author_global_name
    FROM player_staff_notes
    JOIN users AS author ON author.id = player_staff_notes.created_by
    WHERE player_staff_notes.id = ?
  `).get(result.lastInsertRowid);
  res.status(201).json({ ok: true, note });
});

app.get('/api/staff/players/:id', requireStaff, async (req, res) => {
  try {
    await syncDiscordGuildMembers();
  } catch (error) {
    console.warn('Kunde inte uppdatera Discord-roller före spelarprofilen:', error.message);
  }
  const userId = Number(req.params.id);
  const player = Number.isInteger(userId)
    ? db.prepare(`
      SELECT users.id, users.discord_id, users.username, users.global_name, users.avatar,
        users.roles_json, users.whitelisted, users.is_admin, users.is_developer,
        users.created_at, users.last_web_seen_at,
        player_identifiers.citizen_id, player_identifiers.license_id,
        player_identifiers.license2_id, player_identifiers.fivem_id,
        player_identifiers.steam_id, player_identifiers.last_source,
        player_identifiers.last_seen_at AS last_fivem_seen_at
      FROM users
      LEFT JOIN player_identifiers ON player_identifiers.discord_id = users.discord_id
      WHERE users.id = ?
    `).get(userId)
    : null;
  if (!player) return res.status(404).json({ error: 'Spelaren hittades inte' });

  const includeBugs = roleFlags(req.currentUser).canAccessDev;
  const tickets = db.prepare(`
    SELECT id, title, category, status, created_at, updated_at
    FROM tickets
    WHERE user_id = ? ${includeBugs ? '' : `AND category != 'bug'`}
    ORDER BY created_at DESC
    LIMIT 100
  `).all(userId);
  const applications = db.prepare(`
    SELECT id, character_name, status, admin_note, reviewed_at, created_at
    FROM applications
    WHERE user_id = ?
    ORDER BY created_at DESC
    LIMIT 100
  `).all(userId);
  const canViewAllEvidence = roleFlags(req.currentUser).canAccessAdmin;
  const warnings = db.prepare(`
    SELECT player_warnings.*, author.global_name AS author_name
    FROM player_warnings
    JOIN users AS author ON author.id = player_warnings.created_by
    WHERE player_warnings.user_id = ?
    ORDER BY player_warnings.created_at DESC
  `).all(userId).map((warning) => withModerationEvidence(
    warning,
    canViewAllEvidence || Number(warning.created_by) === Number(req.currentUser.id)
  ));
  const bans = db.prepare(`
    SELECT discord_bans.*, author.global_name AS author_name
    FROM discord_bans
    JOIN users AS author ON author.id = discord_bans.banned_by
    WHERE discord_bans.target_discord_id = ?
    ORDER BY discord_bans.created_at DESC
  `).all(player.discord_id).map((ban) => withModerationEvidence(
    ban,
    canViewAllEvidence || Number(ban.banned_by) === Number(req.currentUser.id)
  ));
  const live = activeLivePlayersByDiscord().get(player.discord_id);
  const publicPlayer = getPublicUser(player);
  res.json({
    player: {
      ...player,
      displayRole: publicPlayer.displayRole,
      isOwner: publicPlayer.isOwner,
      isDeveloper: publicPlayer.isDeveloper,
      isAdmin: publicPlayer.isAdmin,
      isStaff: publicPlayer.isStaff,
      online: Boolean(live),
      source: live?.source || player.last_source || null,
      job: live?.job || '',
      jobLabel: live?.jobLabel || ''
    },
    applications,
    tickets,
    warnings,
    bans
  });
});

app.get('/api/dev/audit-log', requireDeveloper, (req, res) => {
  const query = String(req.query.q || '').trim().slice(0, 100);
  const like = `%${query.replace(/[%_]/g, '\\$&')}%`;
  const logs = db.prepare(`
    SELECT *
    FROM audit_logs
    WHERE ? = ''
       OR actor_name LIKE ? ESCAPE '\\'
       OR actor_discord_id LIKE ? ESCAPE '\\'
       OR action LIKE ? ESCAPE '\\'
       OR target_type LIKE ? ESCAPE '\\'
       OR target_id LIKE ? ESCAPE '\\'
       OR summary LIKE ? ESCAPE '\\'
    ORDER BY created_at DESC, id DESC
    LIMIT 500
  `).all(query, like, like, like, like, like, like).map((entry) => ({
    ...entry,
    metadata: safeJson(entry.metadata_json, {})
  }));
  res.json({ logs });
});

function sessionPublicKey(sid) {
  return createHash('sha256').update(String(sid)).digest('hex').slice(0, 20);
}

function describeUserAgent(value) {
  const userAgent = String(value || '');
  const browser = /Edg\//.test(userAgent)
    ? 'Edge'
    : /CriOS|Chrome\//.test(userAgent)
      ? 'Chrome'
      : /FxiOS|Firefox\//.test(userAgent)
        ? 'Firefox'
        : /Safari\//.test(userAgent)
          ? 'Safari'
          : 'Okänd webbläsare';
  const platform = /iPhone|iPad/.test(userAgent)
    ? 'iPhone/iPad'
    : /Android/.test(userAgent)
      ? 'Android'
      : /Windows/.test(userAgent)
        ? 'Windows'
        : /Macintosh|Mac OS/.test(userAgent)
          ? 'macOS'
          : /Linux/.test(userAgent)
            ? 'Linux'
            : 'Okänd enhet';
  return `${browser} · ${platform}`;
}

function activeSessions() {
  const users = new Map(db.prepare(`
    SELECT id, discord_id, username, global_name
    FROM users
  `).all().map((user) => [Number(user.id), user]));
  return db.prepare(`
    SELECT sid, sess, expired_at, created_at, last_seen_at, ip_address, user_agent
    FROM sessions
    WHERE expired_at > ?
    ORDER BY last_seen_at DESC
    LIMIT 1000
  `).all(Date.now()).flatMap((row) => {
    const userId = Number(safeJson(row.sess, {}).userId);
    const user = users.get(userId);
    if (!user) return [];
    return [{
      key: sessionPublicKey(row.sid),
      sid: row.sid,
      userId,
      discordId: user.discord_id,
      username: user.global_name || user.username || 'Okänd användare',
      createdAt: new Date(Number(row.created_at || row.last_seen_at || Date.now())).toISOString(),
      lastSeenAt: new Date(Number(row.last_seen_at || row.created_at || Date.now())).toISOString(),
      expiresAt: new Date(Number(row.expired_at)).toISOString(),
      ipAddress: row.ip_address || 'Saknas',
      device: describeUserAgent(row.user_agent),
      userAgent: row.user_agent || ''
    }];
  });
}

app.get('/api/dev/sessions', requireDeveloper, (req, res) => {
  const sessions = activeSessions().map(({ sid, ...item }) => ({
    ...item,
    current: sid === req.sessionID
  }));
  res.json({
    sessions,
    users: new Set(sessions.map((item) => item.userId)).size
  });
});

app.delete(
  '/api/dev/sessions/user/:userId',
  requireDeveloper,
  actorRateLimit({ windowMs: 60 * 60_000, max: 30, prefix: 'revoke-user-sessions' }),
  (req, res) => {
    const userId = Number(req.params.userId);
    if (!Number.isInteger(userId) || userId < 1) return res.status(400).json({ error: 'Ogiltigt användar-ID' });
    const matching = activeSessions().filter((item) => item.userId === userId);
    const remove = db.prepare('DELETE FROM sessions WHERE sid = ?');
    for (const item of matching) {
      remove.run(item.sid);
      sessionPresenceWrites.delete(item.sid);
    }
    res.json({
      ok: true,
      revoked: matching.length,
      currentRevoked: matching.some((item) => item.sid === req.sessionID)
    });
  }
);

app.delete(
  '/api/dev/sessions/:key',
  requireDeveloper,
  actorRateLimit({ windowMs: 60 * 60_000, max: 60, prefix: 'revoke-session' }),
  (req, res) => {
    const key = String(req.params.key || '');
    const item = activeSessions().find((sessionItem) => sessionItem.key === key);
    if (!item) return res.status(404).json({ error: 'Sessionen finns inte längre' });
    if (item.sid === req.sessionID) {
      return res.status(400).json({ error: 'Använd ”Logga ut alla” om du vill avsluta din egen session.' });
    }
    db.prepare('DELETE FROM sessions WHERE sid = ?').run(item.sid);
    sessionPresenceWrites.delete(item.sid);
    res.json({ ok: true });
  }
);

app.get('/api/dev/system-status', requireDeveloper, async (_req, res) => {
  let database = { ok: false, error: 'Databasen svarar inte' };
  try {
    db.prepare('SELECT 1 AS ok').get();
    database = {
      ok: true,
      sizeBytes: fs.existsSync(databasePath) ? fs.statSync(databasePath).size : 0
    };
  } catch (error) {
    database = { ok: false, error: String(error.message || error).slice(0, 500) };
  }

  let bot = { ok: false, error: 'Bot-API är inte konfigurerat' };
  try {
    const health = await legacyBotRequest('/health');
    bot = health
      ? { ok: Boolean(health.ready), name: health.bot || '', error: health.ready ? '' : 'Boten är inte redo' }
      : bot;
  } catch (error) {
    bot = { ok: false, error: String(error.message || error).slice(0, 500) };
  }

  const latestBackup = db.prepare(`
    SELECT id, filename, size_bytes, kind, status, created_at
    FROM database_backups
    ORDER BY created_at DESC, id DESC
    LIMIT 1
  `).get();
  const liveMap = liveMapStatusPayload();
  const fivem = await fetchServerStatus();
  res.json({
    checkedAt: new Date().toISOString(),
    portal: { ok: true, uptimeSeconds: Math.floor(process.uptime()) },
    errorMonitoring: {
      ok: Boolean(sentryDsn),
      detail: sentryDsn ? 'Sentry är anslutet' : 'SENTRY_DSN saknas'
    },
    bot: {
      ...bot,
      monitor: {
        failures: legacyBotHealthMonitor.failures,
        incidentOpen: legacyBotHealthMonitor.incidentOpen,
        lastCheckedAt: legacyBotHealthMonitor.lastCheckedAt,
        lastOkAt: legacyBotHealthMonitor.lastOkAt,
        lastError: legacyBotHealthMonitor.lastError
      }
    },
    database,
    fiveM: {
      ok: Boolean(fivem.online),
      players: Number(fivem.players || 0),
      maxPlayers: Number(fivem.maxPlayers || 0),
      updatedAt: fivem.online ? new Date().toISOString() : null,
      error: fivem.online ? '' : (fivem.error || 'FiveM-servern svarar inte')
    },
    liveMap,
    backup: latestBackup
      ? {
        ...latestBackup,
        ok: latestBackup.status === 'ready' && fs.existsSync(path.join(databaseBackupDir, latestBackup.filename))
      }
      : { ok: false, error: 'Ingen backup har skapats' }
  });
});

app.get('/api/dev/fivem-configs', requireDeveloper, (req, res) => {
  ensureFivemDevConfigFile();
  const flags = roleFlags(req.currentUser);
  const activeDevProgram = activeDevInstallerRequestForUser(req.currentUser.id);
  if (!canAccessFivemConfigs(req.currentUser)) {
    return res.status(403).json({
      error: 'FiveM configs låses upp när ditt dev-program har blivit godkänt. Begär paket under Dev-installer och vänta på Discord-godkännande.',
      hasApprovedDevProgram: Boolean(activeDevProgram),
      canManageAll: flags.isOwner
    });
  }
  const configs = fivemConfigFiles().map((filename) => publicFivemConfigMeta(req.currentUser, filename));
  const recentChanges = db.prepare(`
    SELECT audit_logs.id, audit_logs.actor_name, audit_logs.actor_discord_id,
      audit_logs.target_id AS file, audit_logs.summary, audit_logs.metadata_json,
      audit_logs.created_at
    FROM audit_logs
    WHERE audit_logs.target_type = 'fivem_config'
    ORDER BY audit_logs.created_at DESC, audit_logs.id DESC
    LIMIT 30
  `).all().map((row) => ({
    ...row,
    metadata: safeJson(row.metadata_json, {})
  }));
  res.json({
    baseDir: flags.isOwner ? FIVEM_SERVER_CONFIG_DIR : '',
    devConfigFile: FIVEM_DEV_CONFIG_FILE,
    canManageAll: flags.isOwner,
    hasApprovedDevProgram: Boolean(activeDevProgram),
    devProgramAccess: activeDevProgram ? {
      id: activeDevProgram.id,
      giteaUsername: activeDevProgram.gitea_username || '',
      packageBuildVersion: activeDevProgram.package_build_version || '',
      approvedAt: activeDevProgram.reviewed_at || activeDevProgram.created_at,
      firstSeenAt: activeDevProgram.first_seen_at,
      lastSeenAt: activeDevProgram.last_seen_at
    } : null,
    configs,
    recentChanges
  });
});

app.get('/api/dev/fivem-configs/:name', requireDeveloper, (req, res) => {
  ensureFivemDevConfigFile();
  const filename = safeFivemConfigName(req.params.name);
  if (!filename) return res.status(400).json({ error: 'Ogiltigt config-namn.' });
  if (!canReadFivemConfig(req.currentUser, filename)) {
    return res.status(403).json({ error: 'FiveM configs kräver godkänt dev-program. Godkända devs får läsa server.cfg och ändra dev-safe configen; owner/HoD hanterar övriga filer.' });
  }
  const filePath = fivemConfigPath(filename);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Config-filen finns inte.' });
  const content = fs.readFileSync(filePath, 'utf8');
  res.json({
    config: publicFivemConfigMeta(req.currentUser, filename),
    content
  });
});

app.put(
  '/api/dev/fivem-configs/:name',
  requireDeveloper,
  requireSensitiveConfirmation('fivem-config-save', (req) => safeFivemConfigName(req.params.name)),
  actorRateLimit({ windowMs: 60 * 60_000, max: 20, prefix: 'fivem-config-save' }),
  (req, res) => {
    ensureFivemDevConfigFile();
    const filename = safeFivemConfigName(req.params.name);
    if (!filename) return res.status(400).json({ error: 'Ogiltigt config-namn.' });
    const content = String(req.body.content || '').replace(/\r\n/g, '\n');
    const changeSummary = String(req.body.changeSummary || '').trim();
    const reason = String(req.body.reason || '').trim();
    const validationErrors = validateFivemConfigSave(req.currentUser, filename, content, changeSummary, reason);
    if (validationErrors.length) return res.status(400).json({ error: validationErrors.join(' ') });

    const filePath = fivemConfigPath(filename);
    const before = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
    const backupName = backupFivemConfig(filename);
    fs.writeFileSync(filePath, content.endsWith('\n') ? content : `${content}\n`, { encoding: 'utf8', mode: 0o640 });
    const after = fs.readFileSync(filePath, 'utf8');
    const diff = fivemConfigDiffStats(before, after);

    writeAuditLog(
      req.currentUser,
      'fivem-config-save',
      'fivem_config',
      filename,
      `${filename}: ${changeSummary}`,
      {
        file: filename,
        reason,
        changeSummary,
        backupName,
        diff,
        devSafeOnly: filename === FIVEM_DEV_CONFIG_FILE,
        ownerEdit: roleFlags(req.currentUser).isOwner
      }
    );

    res.json({
      ok: true,
      config: publicFivemConfigMeta(req.currentUser, filename),
      backupName,
      diff
    });
  }
);

app.post(
  '/api/dev/system-tests',
  requireDeveloper,
  actorRateLimit({ windowMs: 60 * 60_000, max: 10, prefix: 'system-message-test' }),
  async (req, res) => {
    const kind = ['warning', 'critical', 'announcement', 'update'].includes(req.body.kind)
      ? req.body.kind
      : '';
    if (!kind) return res.status(400).json({ error: 'Ogiltig testtyp' });
    try {
      const result = await legacyBotRequest('/actions/test-message', {
        method: 'POST',
        body: JSON.stringify({ kind })
      });
      if (!result) return res.status(503).json({ error: 'Bot-API är inte konfigurerat' });
      res.json(result);
    } catch (error) {
      res.status(502).json({ error: `Testmeddelandet kunde inte skickas: ${error.message}` });
    }
  }
);

app.get('/api/admin/staff-activity', requireAdmin, (req, res) => {
  const query = String(req.query.q || '').trim().slice(0, 100);
  const like = `%${query.replace(/[%_]/g, '\\$&')}%`;
  const logs = db.prepare(`
    SELECT *
    FROM audit_logs
    WHERE (
      action LIKE '% /staff/%'
      OR action LIKE '% /tickets/%'
      OR action LIKE '% /admin/applications/%/review'
    )
    AND (
      ? = ''
      OR actor_name LIKE ? ESCAPE '\\'
      OR actor_discord_id LIKE ? ESCAPE '\\'
      OR action LIKE ? ESCAPE '\\'
      OR target_id LIKE ? ESCAPE '\\'
      OR summary LIKE ? ESCAPE '\\'
      OR metadata_json LIKE ? ESCAPE '\\'
    )
    ORDER BY created_at DESC, id DESC
    LIMIT 500
  `).all(query, like, like, like, like, like, like).map((entry) => ({
    ...entry,
    metadata: safeJson(entry.metadata_json, {})
  }));

  const userIds = [...new Set(logs
    .map((entry) => Number(entry.metadata?.userId))
    .filter((id) => Number.isInteger(id) && id > 0))];
  const usersById = new Map();
  if (userIds.length) {
    const placeholders = userIds.map(() => '?').join(', ');
    for (const user of db.prepare(`
      SELECT id, username, global_name, discord_id FROM users WHERE id IN (${placeholders})
    `).all(...userIds)) {
      usersById.set(Number(user.id), user);
    }
  }

  const applicationIds = [...new Set(logs
    .filter((entry) => entry.action.includes('/admin/applications/'))
    .map((entry) => Number(entry.target_id))
    .filter((id) => Number.isInteger(id) && id > 0))];
  const applicantsById = new Map();
  if (applicationIds.length) {
    const placeholders = applicationIds.map(() => '?').join(', ');
    for (const application of db.prepare(`
      SELECT applications.id, users.username, users.global_name, users.discord_id
      FROM applications
      JOIN users ON users.id = applications.user_id
      WHERE applications.id IN (${placeholders})
    `).all(...applicationIds)) {
      applicantsById.set(Number(application.id), application);
    }
  }

  const enriched = logs.map((entry) => {
    const target = usersById.get(Number(entry.metadata?.userId))
      || applicantsById.get(Number(entry.target_id));
    return {
      ...entry,
      target_name: target?.global_name || target?.username || '',
      target_discord_id: target?.discord_id || ''
    };
  });
  res.json({ logs: enriched });
});

app.get('/api/admin/ip-bans', requireAdmin, (req, res) => {
  const bans = db.prepare(`
    SELECT ip_bans.*,
      creator.global_name AS creator_name,
      creator.username AS creator_username,
      revoker.global_name AS revoker_name,
      revoker.username AS revoker_username
    FROM ip_bans
    JOIN users AS creator ON creator.id = ip_bans.created_by
    LEFT JOIN users AS revoker ON revoker.id = ip_bans.revoked_by
    ORDER BY (ip_bans.revoked_at IS NULL) DESC, ip_bans.created_at DESC, ip_bans.id DESC
    LIMIT 500
  `).all();
  res.json({ bans, currentIp: normalizeIpAddress(req.ip) });
});

app.post(
  '/api/admin/ip-bans',
  requireAdmin,
  actorRateLimit({ windowMs: 10 * 60_000, max: 10, prefix: 'ip-ban' }),
  requireSensitiveConfirmation('ip-ban', (req) => normalizeIpAddress(req.body.ipAddress)),
  (req, res) => {
    const ipAddress = normalizeIpAddress(req.body.ipAddress);
    const reason = String(req.body.reason || '').trim();
    if (!isIP(ipAddress)) return res.status(400).json({ error: 'Ange en giltig IPv4- eller IPv6-adress.' });
    if (reason.length < 10) return res.status(400).json({ error: 'Anledningen måste vara minst 10 tecken.' });
    if (ipAddress === normalizeIpAddress(req.ip)) {
      return res.status(400).json({ error: 'Du kan inte blockera IP-adressen du använder just nu.' });
    }
    const existing = db.prepare(`
      SELECT id FROM ip_bans WHERE ip_address = ? AND revoked_at IS NULL
    `).get(ipAddress);
    if (existing) return res.status(409).json({ error: 'IP-adressen är redan blockerad.' });
    const result = db.prepare(`
      INSERT INTO ip_bans (ip_address, reason, created_by) VALUES (?, ?, ?)
    `).run(ipAddress, reason, req.currentUser.id);
    res.status(201).json({ ok: true, id: Number(result.lastInsertRowid) });
  }
);

app.post(
  '/api/admin/ip-bans/:id/revoke',
  requireAdmin,
  actorRateLimit({ windowMs: 10 * 60_000, max: 20, prefix: 'revoke-ip-ban' }),
  requireSensitiveConfirmation('revoke-ip-ban', (req) => req.params.id),
  (req, res) => {
    const result = db.prepare(`
      UPDATE ip_bans
      SET revoked_at = CURRENT_TIMESTAMP, revoked_by = ?
      WHERE id = ? AND revoked_at IS NULL
    `).run(req.currentUser.id, req.params.id);
    if (!result.changes) return res.status(404).json({ error: 'Den aktiva IP-blockeringen hittades inte.' });
    res.json({ ok: true });
  }
);

app.get('/api/appeals', requireAuth, (req, res) => {
  const appeals = db.prepare(`
    SELECT moderation_appeals.*, reviewer.global_name AS reviewer_name
    FROM moderation_appeals
    LEFT JOIN users AS reviewer ON reviewer.id = moderation_appeals.reviewed_by
    WHERE moderation_appeals.user_id = ?
    ORDER BY moderation_appeals.created_at DESC
  `).all(req.session.userId);
  const warnings = db.prepare(`
    SELECT id, kind, reason, created_at FROM player_warnings
    WHERE user_id = ? ORDER BY created_at DESC
  `).all(req.session.userId);
  const user = db.prepare('SELECT discord_id FROM users WHERE id = ?').get(req.session.userId);
  const bans = db.prepare(`
    SELECT id, reason, status, created_at FROM discord_bans
    WHERE target_discord_id = ? ORDER BY created_at DESC
  `).all(user.discord_id);
  res.json({ appeals, warnings, bans });
});

app.post(
  '/api/appeals',
  requireAuth,
  actorRateLimit({ windowMs: 60 * 60_000, max: 5, prefix: 'appeal-create' }),
  (req, res) => {
  const kind = req.body.kind === 'ban' ? 'ban' : req.body.kind === 'warning' ? 'warning' : '';
  const referenceId = Number(req.body.referenceId);
  const reason = String(req.body.reason || '').trim();
  if (!kind || !Number.isInteger(referenceId) || referenceId < 1 || reason.length < 20 || reason.length > 2000) {
    return res.status(400).json({ error: 'Välj en varning eller ban och skriv en anledning på 20–2000 tecken.' });
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
  const reference = kind === 'warning'
    ? db.prepare('SELECT id FROM player_warnings WHERE id = ? AND user_id = ?').get(referenceId, user.id)
    : db.prepare('SELECT id FROM discord_bans WHERE id = ? AND target_discord_id = ?').get(referenceId, user.discord_id);
  if (!reference) return res.status(404).json({ error: 'Moderationsåtgärden hittades inte på ditt konto.' });
  const existing = db.prepare(`
    SELECT id FROM moderation_appeals
    WHERE user_id = ? AND kind = ? AND reference_id = ? AND status = 'pending'
  `).get(user.id, kind, referenceId);
  if (existing) return res.status(409).json({ error: 'Det finns redan ett öppet överklagande för denna åtgärd.' });
  const result = db.prepare(`
    INSERT INTO moderation_appeals (user_id, kind, reference_id, reason)
    VALUES (?, ?, ?, ?)
  `).run(user.id, kind, referenceId, reason);
  res.status(201).json({ id: Number(result.lastInsertRowid) });
});

app.get('/api/staff/appeals', requireStaff, (_req, res) => {
  const appeals = db.prepare(`
    SELECT moderation_appeals.*, users.discord_id, users.username, users.global_name,
      reviewer.global_name AS reviewer_name
    FROM moderation_appeals
    JOIN users ON users.id = moderation_appeals.user_id
    LEFT JOIN users AS reviewer ON reviewer.id = moderation_appeals.reviewed_by
    ORDER BY CASE moderation_appeals.status WHEN 'pending' THEN 0 ELSE 1 END,
      moderation_appeals.created_at DESC
  `).all();
  res.json({ appeals });
});

app.patch('/api/staff/appeals/:id', requireStaff, (req, res) => {
  const status = ['approved', 'denied'].includes(req.body.status) ? req.body.status : '';
  const staffReply = String(req.body.staffReply || '').trim();
  if (!status || staffReply.length < 10 || staffReply.length > 2000) {
    return res.status(400).json({ error: 'Beslut och svar på minst 10 tecken krävs.' });
  }
  const result = db.prepare(`
    UPDATE moderation_appeals
    SET status = ?, staff_reply = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND status = 'pending'
  `).run(status, staffReply, req.currentUser.id, req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Överklagandet är redan hanterat eller saknas.' });
  res.json({ ok: true });
});

app.get('/api/staff/evidence/:filename', requireStaff, (req, res) => {
  const filename = String(req.params.filename || '');
  if (!/^[a-f0-9]{40}\.(png|jpg|webp)$/.test(filename)) {
    return res.status(404).json({ error: 'Bilden hittades inte' });
  }
  const ownerId = moderationEvidenceOwnerId(filename);
  if (ownerId === null) return res.status(404).json({ error: 'Bilden hittades inte' });
  const canViewAll = roleFlags(req.currentUser).canAccessAdmin;
  if (!canViewAll && ownerId !== Number(req.currentUser.id)) {
    return res.status(403).json({ error: 'Du kan bara se bildbevis som du själv har lagt in' });
  }
  res.sendFile(filename, { root: moderationEvidenceDir }, (error) => {
    if (error && !res.headersSent) res.status(404).json({ error: 'Bilden hittades inte' });
  });
});

app.get('/api/staff/warnings', requireStaff, (req, res) => {
  const canViewEvidence = roleFlags(req.currentUser).canAccessAdmin;
  const warnings = db.prepare(`
    SELECT player_warnings.*,
      target.username AS target_username,
      target.global_name AS target_global_name,
      target.discord_id AS target_discord_id,
      author.username AS author_username,
      author.global_name AS author_global_name
    FROM player_warnings
    JOIN users AS target ON target.id = player_warnings.user_id
    JOIN users AS author ON author.id = player_warnings.created_by
    ORDER BY player_warnings.created_at DESC
  `).all().map((warning) => withModerationEvidence(
    warning,
    canViewEvidence || Number(warning.created_by) === Number(req.currentUser.id)
  ));
  res.json({ warnings });
});

app.post('/api/staff/warnings', requireStaff, (req, res) => {
  const userId = Number(req.body.userId);
  const kind = req.body.kind === 'strike' ? 'strike' : 'warning';
  const reason = String(req.body.reason || '').trim();
  if (!Number.isInteger(userId) || reason.length < 20 || reason.length > 2000) {
    return res.status(400).json({ error: 'Spelare och en anledning på 20–2000 tecken krävs' });
  }
  if (!db.prepare('SELECT id FROM users WHERE id = ?').get(userId)) return res.status(404).json({ error: 'Spelaren hittades inte' });
  let evidence;
  try {
    evidence = saveModerationEvidence(req.body.evidenceImages);
  } catch (error) {
    return res.status(error.statusCode || 400).json({ error: error.message });
  }

  const result = db.prepare(`
    INSERT INTO player_warnings (user_id, kind, reason, evidence_json, created_by)
    VALUES (?, ?, ?, ?, ?)
  `).run(userId, kind, reason, JSON.stringify(evidence), req.currentUser.id);
  res.json({ ok: true, id: result.lastInsertRowid });
});

app.delete(
  '/api/staff/warnings/:id',
  requireStaff,
  actorRateLimit({ windowMs: 10 * 60_000, max: 15, prefix: 'delete-warning' }),
  requireSensitiveConfirmation('delete-warning', (req) => req.params.id),
  (req, res) => {
  const warning = db.prepare('SELECT evidence_json FROM player_warnings WHERE id = ?').get(req.params.id);
  if (!warning) return res.status(404).json({ error: 'Varningen hittades inte' });
  db.prepare('DELETE FROM player_warnings WHERE id = ?').run(req.params.id);
  deleteModerationEvidence(safeJson(warning?.evidence_json, []));
  res.json({ ok: true });
});

app.get('/api/staff/bans', requireStaff, (req, res) => {
  const canViewEvidence = roleFlags(req.currentUser).canAccessAdmin;
  const bans = db.prepare(`
    SELECT discord_bans.*,
      author.username AS author_username,
      author.global_name AS author_global_name
    FROM discord_bans
    JOIN users AS author ON author.id = discord_bans.banned_by
    ORDER BY discord_bans.created_at DESC
    LIMIT 250
  `).all().map((ban) => withModerationEvidence(
    ban,
    canViewEvidence || Number(ban.banned_by) === Number(req.currentUser.id)
  ));
  res.json({ bans });
});

app.post(
  '/api/staff/bans',
  requireStaff,
  actorRateLimit({ windowMs: 10 * 60_000, max: 5, prefix: 'discord-ban' }),
  requireSensitiveConfirmation('discord-ban', (req) => req.body.userId),
  async (req, res) => {
  const userId = Number(req.body.userId);
  const reason = String(req.body.reason || '').trim();
  if (!Number.isInteger(userId) || reason.length < 20 || reason.length > 2000) {
    return res.status(400).json({ error: 'Spelare och en tydlig anledning på 20–2000 tecken krävs' });
  }

  try {
    await syncDiscordGuildMembers();
  } catch (error) {
    console.warn('Could not refresh Discord members before ban:', error.message);
  }

  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!target) return res.status(404).json({ error: 'Spelaren hittades inte' });
  if (Number(target.id) === Number(req.currentUser.id)) {
    return res.status(400).json({ error: 'Du kan inte banna dig själv' });
  }
  if (roleFlags(target).canManageTickets) {
    return res.status(403).json({ error: 'Personal, administratörer och utvecklare kan inte stängas av via panelen' });
  }

  const token = process.env.DISCORD_BOT_TOKEN;
  const guildId = process.env.DISCORD_GUILD_ID;
  if (!token || !guildId) {
    return res.status(503).json({ error: 'Discord-boten är inte konfigurerad' });
  }
  let evidence;
  try {
    evidence = saveModerationEvidence(req.body.evidenceImages);
  } catch (error) {
    return res.status(error.statusCode || 400).json({ error: error.message });
  }

  const targetName = target.global_name || target.username || target.discord_id;
  const authorName = req.currentUser.global_name || req.currentUser.username || 'Staff';
  const deleteMessageSeconds = Math.max(
    0,
    Math.min(604800, Number(process.env.DISCORD_BAN_DELETE_MESSAGE_SECONDS || 0))
  );
  const auditReason = encodeURIComponent(`${authorName}: ${reason}`.slice(0, 512));
  let discordResponse;
  let discordError = '';

  try {
    const botResult = await legacyBotRequest('/actions/ban', {
      method: 'POST',
      body: JSON.stringify({
        discordId: target.discord_id,
        reason: `${authorName}: ${reason}`.slice(0, 512),
        deleteMessageSeconds
      })
    });
    discordResponse = botResult
      ? { ok: true }
      : await fetch(
        `${DISCORD_API_BASE_URL}/guilds/${guildId}/bans/${target.discord_id}`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bot ${token}`,
            'Content-Type': 'application/json',
            'X-Audit-Log-Reason': auditReason
          },
          body: JSON.stringify({ delete_message_seconds: deleteMessageSeconds }),
          signal: AbortSignal.timeout(8000)
        }
      );
    if (!discordResponse.ok) {
      discordError = (await discordResponse.text().catch(() => '')) || `Discord status ${discordResponse.status}`;
    }
  } catch (error) {
    discordError = error.message;
  }

  const status = discordResponse?.ok ? 'success' : 'failed';
  const result = db.prepare(`
    INSERT INTO discord_bans (
      target_user_id, target_discord_id, target_name, reason, evidence_json,
      banned_by, status, error_message
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    target.id,
    target.discord_id,
    targetName,
    reason,
    JSON.stringify(evidence),
    req.currentUser.id,
    status,
    String(discordError || '').slice(0, 1000)
  );

  if (status === 'failed') {
    void sendSystemAlert(
      'critical',
      'Discord-ban misslyckades',
      `Staff: ${authorName}\nSpelare: ${targetName} (${target.discord_id})\nFel: ${String(discordError || 'Okänt Discord-fel').slice(0, 1000)}`
    );
    return res.status(502).json({
      error: 'Discord kunde inte banna spelaren. Försöket har loggats.',
      id: result.lastInsertRowid
    });
  }
  void sendSystemAlert(
    'warning',
    'Spelare avstängd',
    `Staff: ${authorName}\nSpelare: ${targetName} (${target.discord_id})\nAnledning: ${reason.slice(0, 1000)}`
  );
  const review = ensureDiscordBanReview(result.lastInsertRowid);
  res.json({ ok: true, id: result.lastInsertRowid, reviewId: review?.id || null });
});

app.get('/api/admin/ban-reviews', requireAdmin, (req, res) => {
  backfillDiscordBanReviews();
  const status = String(req.query.status || 'pending');
  const validStatus = ['pending', 'confirmed', 'revoked', 'converted', 'info_requested', 'all'].includes(status) ? status : 'pending';
  const rows = db.prepare(`
    SELECT ban_reviews.*,
      creator.username AS creator_username,
      creator.global_name AS creator_global_name,
      reviewer.username AS reviewer_username,
      reviewer.global_name AS reviewer_global_name
    FROM ban_reviews
    LEFT JOIN users AS creator ON creator.id = ban_reviews.created_by
    LEFT JOIN users AS reviewer ON reviewer.id = ban_reviews.reviewed_by
    WHERE (? = 'all' OR ban_reviews.status = ?)
    ORDER BY
      CASE WHEN ban_reviews.status = 'pending' AND datetime(ban_reviews.review_due_at) <= datetime('now') THEN 0 ELSE 1 END,
      datetime(ban_reviews.review_due_at) ASC,
      ban_reviews.id DESC
    LIMIT 500
  `).all(validStatus, validStatus).map(publicBanReview);
  const stats = db.prepare(`
    SELECT
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status = 'pending' AND datetime(review_due_at) <= datetime('now') THEN 1 ELSE 0 END) AS due,
      SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed,
      SUM(CASE WHEN status = 'revoked' THEN 1 ELSE 0 END) AS revoked,
      SUM(CASE WHEN status = 'converted' THEN 1 ELSE 0 END) AS converted,
      SUM(CASE WHEN status = 'info_requested' THEN 1 ELSE 0 END) AS infoRequested
    FROM ban_reviews
  `).get();
  res.json({
    reviews: rows,
    stats: Object.fromEntries(Object.entries(stats || {}).map(([key, value]) => [key, Number(value || 0)]))
  });
});

app.post(
  '/api/admin/ban-reviews/:id/decision',
  requireAdmin,
  actorRateLimit({ windowMs: 10 * 60_000, max: 30, prefix: 'ban-review-decision' }),
  requireSensitiveConfirmation('ban-review-decision', (req) => req.params.id),
  async (req, res) => {
    const review = db.prepare('SELECT * FROM ban_reviews WHERE id = ?').get(req.params.id);
    if (!review) return res.status(404).json({ error: 'Ban review hittades inte.' });
    if (review.status !== 'pending' && req.body?.decision !== 'info_requested') {
      return res.status(400).json({ error: 'Den här bannen är redan granskad.' });
    }
    const decision = ['confirm', 'revoke', 'convert', 'info_requested'].includes(String(req.body?.decision || ''))
      ? String(req.body.decision)
      : '';
    const note = String(req.body?.note || '').trim().slice(0, 1200);
    if (!decision) return res.status(400).json({ error: 'Ogiltigt beslut.' });
    if ((decision === 'revoke' || decision === 'convert' || decision === 'info_requested') && note.length < 5) {
      return res.status(400).json({ error: 'Skriv en kort motivering.' });
    }

    let nextStatus = decision === 'confirm'
      ? 'confirmed'
      : decision === 'revoke'
        ? 'revoked'
        : decision === 'convert'
          ? 'converted'
          : 'info_requested';
    let discordError = '';

    if (decision === 'revoke' && review.ban_kind === 'discord') {
      const token = process.env.DISCORD_BOT_TOKEN;
      const guildId = process.env.DISCORD_GUILD_ID;
      if (!token || !guildId) return res.status(503).json({ error: 'Discord-boten är inte konfigurerad.' });
      const auditReason = encodeURIComponent(`${req.currentUser.global_name || req.currentUser.username || 'Admin'} revokerade ban review #${review.id}: ${note || 'Ingen notering'}`.slice(0, 512));
      try {
        const response = await fetch(`${DISCORD_API_BASE_URL}/guilds/${guildId}/bans/${review.target_identifier}`, {
          method: 'DELETE',
          headers: {
            Authorization: `Bot ${token}`,
            'X-Audit-Log-Reason': auditReason
          },
          signal: AbortSignal.timeout(8000)
        });
        if (!response.ok && response.status !== 404) {
          discordError = (await response.text().catch(() => '')) || `Discord status ${response.status}`;
        }
      } catch (error) {
        discordError = error.message;
      }
      if (discordError) return res.status(502).json({ error: `Discord-unban misslyckades: ${discordError}` });
    }

    db.prepare(`
      UPDATE ban_reviews
      SET status = ?,
          decision = ?,
          decision_note = ?,
          reviewed_by = ?,
          reviewed_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(nextStatus, decision, note, req.currentUser.id, review.id);

    const updated = db.prepare(`
      SELECT ban_reviews.*,
        creator.username AS creator_username,
        creator.global_name AS creator_global_name,
        reviewer.username AS reviewer_username,
        reviewer.global_name AS reviewer_global_name
      FROM ban_reviews
      LEFT JOIN users AS creator ON creator.id = ban_reviews.created_by
      LEFT JOIN users AS reviewer ON reviewer.id = ban_reviews.reviewed_by
      WHERE ban_reviews.id = ?
    `).get(review.id);

    try {
      writeAuditLog(
        req.currentUser,
        'ban-review-decision',
        'ban-review',
        review.id,
        `Ban review #${review.id}: ${nextStatus}`,
        { decision, note, review }
      );
    } catch (error) {
      console.warn('Could not write ban review audit log:', error.message);
    }

    void sendSystemAlert(
      decision === 'revoke' ? 'critical' : 'warning',
      'Ban review beslutad',
      `Beslut: ${nextStatus}\nSpelare: ${review.target_name} (${review.target_identifier})\nAdmin: ${req.currentUser.global_name || req.currentUser.username}\nNotering: ${note || 'Ingen'}`
    );

    res.json({ ok: true, review: publicBanReview(updated) });
  }
);

app.get('/api/staff/notes', requireStaff, (req, res) => {
  const notes = db.prepare(`
    SELECT staff_notes.*, users.username, users.global_name
    FROM staff_notes
    JOIN users ON users.id = staff_notes.created_by
    ORDER BY staff_notes.pinned DESC, staff_notes.updated_at DESC
  `).all();
  res.json({ notes });
});

app.post('/api/staff/notes', requireStaff, (req, res) => {
  const title = String(req.body.title || '').trim();
  const body = String(req.body.body || '').trim();
  if (!title || title.length > 160 || !body || body.length > 10_000) {
    return res.status(400).json({ error: 'Titel på högst 160 tecken och anteckning på högst 10000 tecken krävs' });
  }
  const result = db.prepare(`
    INSERT INTO staff_notes (title, body, pinned, created_by)
    VALUES (?, ?, ?, ?)
  `).run(title, body, toIntBool(req.body.pinned), req.currentUser.id);
  res.json({ ok: true, id: result.lastInsertRowid });
});

app.put('/api/staff/notes/:id', requireStaff, (req, res) => {
  const title = String(req.body.title || '').trim();
  const body = String(req.body.body || '').trim();
  if (!title || title.length > 160 || !body || body.length > 10_000) {
    return res.status(400).json({ error: 'Titel på högst 160 tecken och anteckning på högst 10000 tecken krävs' });
  }
  db.prepare(`
    UPDATE staff_notes
    SET title = ?, body = ?, pinned = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(title, body, toIntBool(req.body.pinned), req.params.id);
  res.json({ ok: true });
});

app.delete(
  '/api/staff/notes/:id',
  requireStaff,
  actorRateLimit({ windowMs: 10 * 60_000, max: 15, prefix: 'delete-staff-note' }),
  requireSensitiveConfirmation('delete-staff-note', (req) => req.params.id),
  (req, res) => {
  if (!db.prepare('SELECT id FROM staff_notes WHERE id = ?').get(req.params.id)) {
    return res.status(404).json({ error: 'Anteckningen hittades inte' });
  }
  db.prepare('DELETE FROM staff_notes WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.get('/api/staff/stats', requireStaff, (req, res) => {
  const flags = roleFlags(req.currentUser);
  const includeBugs = flags.canAccessDev;
  const includeAdminStats = flags.canAccessAdmin;
  const ticketFilter = includeBugs ? '' : `WHERE category != 'bug'`;
  const andTicketFilter = includeBugs ? '' : `AND category != 'bug'`;
  const stats = db.prepare(`
    SELECT
      COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END), 0) AS open,
      COALESCE(SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END), 0) AS closed,
      COALESCE(SUM(CASE WHEN category = 'question' THEN 1 ELSE 0 END), 0) AS questions,
      COALESCE(SUM(CASE WHEN category = 'player_report' THEN 1 ELSE 0 END), 0) AS player_reports,
      COALESCE(SUM(CASE WHEN category = 'question' AND status = 'open' THEN 1 ELSE 0 END), 0) AS open_questions,
      COALESCE(SUM(CASE WHEN category = 'player_report' AND status = 'open' THEN 1 ELSE 0 END), 0) AS open_player_reports,
      COALESCE(SUM(CASE WHEN category = 'bug' THEN 1 ELSE 0 END), 0) AS bugs,
      COALESCE(SUM(CASE WHEN datetime(created_at) >= datetime('now', '-24 hours') THEN 1 ELSE 0 END), 0) AS last_24_hours,
      COALESCE(SUM(CASE WHEN datetime(created_at) >= datetime('now', '-7 days') THEN 1 ELSE 0 END), 0) AS last_7_days
    FROM tickets
    ${ticketFilter}
  `).get();
  const unclaimed = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN tickets.category = 'question' THEN 1 ELSE 0 END), 0) AS unclaimed_questions,
      COALESCE(SUM(CASE WHEN tickets.category = 'player_report' THEN 1 ELSE 0 END), 0) AS unclaimed_player_reports,
      COUNT(*) AS unclaimed_total
    FROM tickets
    LEFT JOIN ticket_staff_assignments AS claimant
      ON claimant.ticket_id = tickets.id AND claimant.is_claimant = 1
    WHERE tickets.status = 'open'
      AND tickets.category != 'bug'
      AND claimant.user_id IS NULL
  `).get();
  const discipline = db.prepare(`
    SELECT
      SUM(CASE WHEN kind = 'warning' THEN 1 ELSE 0 END) AS warnings,
      SUM(CASE WHEN kind = 'strike' THEN 1 ELSE 0 END) AS strikes
    FROM player_warnings
  `).get();
  const pendingApplications = includeAdminStats
    ? db.prepare(`SELECT COUNT(*) AS count FROM applications WHERE status = 'pending'`).get().count
    : 0;
  const openAppeals = db.prepare(`SELECT COUNT(*) AS count FROM moderation_appeals WHERE status = 'pending'`).get().count;
  const dueBanReviews = includeAdminStats
    ? db.prepare(`SELECT COUNT(*) AS count FROM ban_reviews WHERE status = 'pending' AND datetime(review_due_at) <= datetime('now')`).get().count
    : 0;
  const recentTickets = db.prepare(`
    SELECT tickets.id, tickets.category, tickets.title, tickets.status, tickets.created_at,
      users.username, users.global_name
    FROM tickets
    JOIN users ON users.id = tickets.user_id
    WHERE 1 = 1 ${andTicketFilter}
    ORDER BY tickets.created_at DESC
    LIMIT 8
  `).all();
  const users = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;

  res.json({
    stats: {
      ...stats,
      ...unclaimed,
      ...discipline,
      users,
      pendingApplications,
      openAppeals,
      dueBanReviews,
      onlinePlayers: activeLivePlayers().length,
      bugsVisible: includeBugs
    },
    recentTickets
  });
});


function getDevTaskWithAssignees(taskId = null) {
  const baseSql = `
    SELECT dev_tasks.*, creator.username AS creator_username, creator.global_name AS creator_global_name,
      (SELECT COUNT(*) FROM dev_task_comments WHERE dev_task_comments.task_id = dev_tasks.id) AS comments_count
    FROM dev_tasks
    LEFT JOIN users AS creator ON creator.id = dev_tasks.created_by
    ${taskId ? 'WHERE dev_tasks.id = ?' : ''}
    ORDER BY
      CASE dev_tasks.status
        WHEN 'todo' THEN 1
        WHEN 'development' THEN 2
        WHEN 'testing' THEN 3
        WHEN 'done' THEN 4
        ELSE 5
      END,
      dev_tasks.sort_order ASC,
      dev_tasks.updated_at DESC
  `;

  const rows = taskId ? db.prepare(baseSql).all(taskId) : db.prepare(baseSql).all();

  const getAssignees = db.prepare(`
    SELECT users.id, users.username, users.global_name, users.avatar, users.discord_id, dev_task_assignees.created_at
    FROM dev_task_assignees
    JOIN users ON users.id = dev_task_assignees.user_id
    WHERE dev_task_assignees.task_id = ?
    ORDER BY dev_task_assignees.created_at ASC
  `);

  return rows.map((task) => {
    const assignees = getAssignees.all(task.id).map((assignee) => ({
      id: assignee.id,
      username: assignee.username,
      global_name: assignee.global_name,
      avatar: assignee.avatar,
      discord_id: assignee.discord_id,
      tag: `@${assignee.username || assignee.global_name || 'dev'}`,
      created_at: assignee.created_at
    }));

    return {
      ...task,
      assignees,
      assignee_tags: assignees.map((assignee) => assignee.tag).join(' '),
      assigned_to: assignees[0]?.id || null
    };
  });
}

app.get('/api/dev/tasks', requireDeveloper, (req, res) => {
  res.json({ tasks: getDevTaskWithAssignees() });
});

app.get('/api/dev/gitea/status', requireDeveloper, async (_req, res) => {
  try {
    res.json({ status: await getGiteaStatus() });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.get('/api/dev/gitea/dashboard', requireDeveloper, async (_req, res) => {
  if (!giteaConfigured()) {
    return res.json({ configured: false, error: 'Gitea är inte konfigurerat.' });
  }
  const call = async (key, fn) => {
    try {
      return { key, ok: true, value: await fn() };
    } catch (error) {
      return { key, ok: false, error: String(error.message || error).slice(0, 500) };
    }
  };
  const [
    status,
    repo,
    branches,
    commits,
    issues,
    pulls,
    hooks
  ] = await Promise.all([
    call('status', () => getGiteaStatus()),
    call('repo', () => giteaRequest(giteaRepoPath())),
    call('branches', () => giteaRequest(`${giteaRepoPath()}/branches?limit=20`)),
    call('commits', () => giteaRequest(`${giteaRepoPath()}/commits?sha=${encodeURIComponent(GITEA_DEFAULT_BRANCH)}&limit=10`)),
    call('issues', () => giteaRequest(`${giteaRepoPath()}/issues?state=open&type=issues&limit=10`)),
    call('pulls', () => giteaRequest(`${giteaRepoPath()}/pulls?state=open&limit=10`)),
    call('hooks', () => giteaRequest(`${giteaRepoPath()}/hooks`))
  ]);
  const payload = Object.fromEntries([status, repo, branches, commits, issues, pulls, hooks].map((item) => [
    item.key,
    item.ok ? item.value : { error: item.error }
  ]));
  res.json({
    configured: true,
    publicUrl: GITEA_PUBLIC_URL || GITEA_BASE_URL,
    owner: GITEA_OWNER,
    repoName: GITEA_REPO,
    defaultBranch: GITEA_DEFAULT_BRANCH,
    ...payload
  });
});

app.post('/api/dev/gitea/webhook/setup', requireDeveloper, async (_req, res) => {
  try {
    res.json(await ensureGiteaWebhook());
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

function publicOwnerRoleUser(user) {
  const flags = roleFlags(user);
  const roles = safeJson(user.roles_json, []).map(String);
  return {
    id: user.id,
    discordId: user.discord_id,
    username: user.username || '',
    globalName: user.global_name || '',
    name: user.global_name || user.username || user.discord_id,
    avatar: user.avatar,
    roles,
    whitelisted: Boolean(user.whitelisted),
    isAdmin: flags.isAdmin,
    isDeveloper: flags.isDeveloper,
    isStaff: flags.isStaff,
    isOwner: flags.isOwner,
    isWhitelisted: flags.isWhitelisted,
    displayRole: getPublicUser(user).displayRole,
    canAccessDev: flags.canAccessDev,
    canAccessAdmin: flags.canAccessAdmin,
    canManageTickets: flags.canManageTickets,
    canAccessWhitelist: flags.canAccessWhitelist,
    local: {
      admin: Boolean(user.is_admin),
      developer: Boolean(user.is_developer),
      whitelist: Boolean(user.whitelisted)
    },
    discord: {
      admin: adminRoleIds().some((id) => roles.includes(id)),
      developer: developerRoleIds().some((id) => roles.includes(id)),
      staff: staffRoleIds().some((id) => roles.includes(id)),
      whitelist: whitelistRoleIds().some((id) => roles.includes(id)),
      owner: ownerRoleIds().some((id) => roles.includes(id))
    }
  };
}

function ownerRoleConfigPayload() {
  return ['admin', 'developer', 'staff', 'whitelist'].map((role) => {
    const config = ownerRoleConfig(role);
    return {
      key: config.key,
      label: config.label,
      hasDiscordRole: Boolean(config.ids[0]),
      localColumn: config.localColumn
    };
  });
}

app.get('/api/owner/roles', requireOwner, (req, res) => {
  const query = String(req.query.q || '').trim().toLowerCase();
  const users = query.length >= 2 ? db.prepare(`
    SELECT id, discord_id, username, global_name, avatar, roles_json, whitelisted, is_admin, is_developer, last_web_seen_at, created_at, updated_at
    FROM users
    ORDER BY COALESCE(NULLIF(global_name, ''), username, discord_id) COLLATE NOCASE
    LIMIT 1000
  `).all()
    .filter((user) => {
      if (!query) return true;
      return [
        user.discord_id,
        user.username,
        user.global_name,
        getPublicUser(user).displayRole
      ].filter(Boolean).join(' ').toLowerCase().includes(query);
    })
    .slice(0, 250)
    .map(publicOwnerRoleUser) : [];
  res.json({
    users,
    roles: ownerRoleConfigPayload()
  });
});

app.post('/api/owner/roles/:id/sync', requireOwner, async (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'Användaren hittades inte.' });
  try {
    const roles = await getDiscordMemberRolesStrict(user.discord_id);
    const updated = persistDiscordRoles(user, roles);
    serverRoleChecks.delete(Number(user.id));
    userRoleRefreshes.delete(Number(user.id));
    res.json({ ok: true, user: publicOwnerRoleUser(updated) });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.patch('/api/owner/roles/:id', requireOwner, actorRateLimit({ windowMs: 60 * 60_000, max: 80, prefix: 'owner-role-update' }), async (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'Användaren hittades inte.' });
  const config = ownerRoleConfig(req.body.role);
  if (!config) return res.status(400).json({ error: 'Ogiltig roll.' });
  if (roleFlags(user).isOwner && !roleFlags(req.currentUser).isOwner) return res.status(403).json({ error: 'Du kan inte ändra owner-konton.' });
  const enabled = Boolean(req.body.enabled);
  if (config.key === 'staff' && !config.ids[0]) {
    return res.status(400).json({ error: 'Staff kräver STAFF_ROLE_IDS i serverns miljövariabler.' });
  }

  let discord = { skipped: true };
  if (config.ids[0]) {
    discord = await setConfiguredDiscordRole(
      user.discord_id,
      config.ids[0],
      enabled,
      `Legacy Portal owner ${enabled ? 'added' : 'removed'} ${config.label}`
    );
  }

  const currentRoles = new Set(safeJson(user.roles_json, []).map(String));
  for (const id of config.ids) {
    if (enabled) currentRoles.add(id);
    else currentRoles.delete(id);
  }
  const nextRoles = [...currentRoles].filter(Boolean);
  if (config.localColumn) {
    db.prepare(`
      UPDATE users
      SET roles_json = ?, ${config.localColumn} = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(JSON.stringify(nextRoles), toIntBool(enabled), user.id);
  } else {
    db.prepare(`
      UPDATE users
      SET roles_json = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(JSON.stringify(nextRoles), user.id);
  }
  serverRoleChecks.delete(Number(user.id));
  userRoleRefreshes.delete(Number(user.id));
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  try {
    writeAuditLog(
      req.currentUser,
      'owner-role-update',
      'user',
      user.id,
      `${enabled ? 'Gav' : 'Tog bort'} ${config.label} för ${user.global_name || user.username || user.discord_id}`,
      { role: config.key, enabled, targetDiscordId: user.discord_id, discord }
    );
  } catch (error) {
    console.warn('Could not write owner role audit log:', error.message);
  }
  res.json({ ok: true, user: publicOwnerRoleUser(updated), discord });
});

app.get('/api/owner/portal-config', requireOwner, (_req, res) => {
  const row = db.prepare(`
    SELECT portal_settings.updated_at, users.username, users.global_name
    FROM portal_settings
    LEFT JOIN users ON users.id = portal_settings.updated_by
    WHERE portal_settings.key = ?
  `).get(PORTAL_OWNER_CONFIG_SETTING_KEY);
  res.json({
    config: publicPortalOwnerConfig(),
    accessLevels: PORTAL_ACCESS_LEVELS.map((level) => ({
      key: level,
      label: {
        open: 'Alla inloggade',
        whitelist: 'Whitelist och uppåt',
        staff: 'Staff och uppåt',
        admin: 'Admin och uppåt',
        dev: 'Dev/Head of Development/Owner',
        owner: 'Endast Owner/Head of Development'
      }[level] || level
    })),
    pages: PORTAL_PAGE_DEFINITIONS,
    updatedAt: row?.updated_at || null,
    updatedBy: row ? (row.global_name || row.username || 'Okänd') : ''
  });
});

app.put(
  '/api/owner/portal-config',
  requireOwner,
  actorRateLimit({ windowMs: 10 * 60_000, max: 40, prefix: 'owner-portal-config' }),
  requireSensitiveConfirmation('owner-portal-config', 'portal-config'),
  (req, res) => {
    const previous = publicPortalOwnerConfig();
    const config = savePortalOwnerConfig(req.body?.config || req.body || {}, req.currentUser.id);
    try {
      writeAuditLog(
        req.currentUser,
        'owner-portal-config',
        'portal',
        'config',
        'Uppdaterade portalinställningar och sidbehörigheter',
        { previous, next: config }
      );
    } catch (error) {
      console.warn('Could not write portal config audit log:', error.message);
    }
    res.json({ ok: true, config, updatedAt: new Date().toISOString() });
  }
);

app.get('/api/owner/discord-bot/config', requireOwner, (_req, res) => {
  const row = db.prepare(`
    SELECT portal_settings.updated_at, users.username, users.global_name
    FROM portal_settings
    LEFT JOIN users ON users.id = portal_settings.updated_by
    WHERE portal_settings.key = ?
  `).get(BOT_CONFIG_SETTING_KEY);
  res.json({
    config: getDiscordBotConfig(),
    updatedAt: row?.updated_at || null,
    updatedBy: row ? (row.global_name || row.username || 'Okänd') : ''
  });
});

app.put(
  '/api/owner/discord-bot/config',
  requireOwner,
  actorRateLimit({ windowMs: 10 * 60_000, max: 40, prefix: 'owner-discord-bot-config' }),
  (req, res) => {
    const config = saveDiscordBotConfig(req.body?.config || req.body || {}, req.currentUser.id);
    try {
      writeAuditLog(
        req.currentUser,
        'owner-discord-bot-config',
        'discord-bot',
        'config',
        'Uppdaterade Discord-botens konfiguration',
        { config }
      );
    } catch (error) {
      console.warn('Could not write Discord bot config audit log:', error.message);
    }
    res.json({ ok: true, config, updatedAt: new Date().toISOString() });
  }
);

app.get('/api/owner/discord-bot/channels', requireOwner, async (_req, res) => {
  try {
    const result = await legacyBotRequest('/guild/channels', { method: 'GET' });
    if (!result) return res.status(503).json({ error: 'Bot-API är inte konfigurerat.' });
    res.json({ channels: Array.isArray(result.channels) ? result.channels : [] });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.get('/api/owner/discord-bot/roles', requireOwner, async (_req, res) => {
  try {
    const result = await legacyBotRequest('/guild/roles', { method: 'GET' });
    if (!result) return res.status(503).json({ error: 'Bot-API är inte konfigurerat.' });
    res.json({ roles: Array.isArray(result.roles) ? result.roles : [] });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.post(
  '/api/owner/discord-bot/channels',
  requireOwner,
  actorRateLimit({ windowMs: 10 * 60_000, max: 30, prefix: 'owner-discord-bot-channel-create' }),
  async (req, res) => {
    try {
      const name = cleanConfigText(req.body?.name, 90);
      const type = ['text', 'voice', 'category'].includes(String(req.body?.type || '').toLowerCase())
        ? String(req.body.type).toLowerCase()
        : 'text';
      const parentId = cleanDiscordId(req.body?.parentId);
      if (name.length < 2) return res.status(400).json({ error: 'Kanalnamnet måste vara minst 2 tecken.' });
      const result = await legacyBotRequest('/actions/create-channel', {
        method: 'POST',
        body: JSON.stringify({ name, type, parentId })
      });
      if (!result?.channel) return res.status(503).json({ error: 'Bot-API kunde inte skapa kanalen.' });
      try {
        writeAuditLog(
          req.currentUser,
          'owner-discord-bot-channel-create',
          'discord-channel',
          result.channel.id,
          `Skapade Discord-kanal ${result.channel.name}`,
          { channel: result.channel }
        );
      } catch (error) {
        console.warn('Could not write Discord channel create audit log:', error.message);
      }
      res.json({ ok: true, channel: result.channel });
    } catch (error) {
      res.status(502).json({ error: error.message });
    }
  }
);

app.post(
  '/api/owner/discord-bot/channel-permissions',
  requireOwner,
  actorRateLimit({ windowMs: 10 * 60_000, max: 80, prefix: 'owner-discord-channel-permission' }),
  async (req, res) => {
    const channelId = cleanDiscordId(req.body?.channelId);
    const targetId = cleanDiscordId(req.body?.targetId);
    const targetType = ['role', 'user'].includes(String(req.body?.targetType || '').toLowerCase())
      ? String(req.body.targetType).toLowerCase()
      : 'role';
    const mode = ['allow', 'deny', 'clear'].includes(String(req.body?.mode || '').toLowerCase())
      ? String(req.body.mode).toLowerCase()
      : 'allow';
    const allowedPermissions = new Set([
      'ViewChannel',
      'SendMessages',
      'ReadMessageHistory',
      'Connect',
      'Speak',
      'Stream',
      'AttachFiles',
      'EmbedLinks',
      'MentionEveryone',
      'ManageChannels',
      'MoveMembers'
    ]);
    const permissions = Array.isArray(req.body?.permissions)
      ? [...new Set(req.body.permissions.map((item) => String(item || '').trim()).filter((item) => allowedPermissions.has(item)))]
      : [];
    if (!channelId || !targetId || !permissions.length) {
      return res.status(400).json({ error: 'Kanal, roll/användare och minst en permission krävs.' });
    }
    try {
      const result = await legacyBotRequest('/actions/channel-permission', {
        method: 'POST',
        body: JSON.stringify({ channelId, targetId, targetType, mode, permissions })
      });
      if (!result?.ok) return res.status(503).json({ error: 'Bot-API kunde inte ändra kanalbehörigheten.' });
      try {
        writeAuditLog(
          req.currentUser,
          'owner-discord-channel-permission',
          'discord-channel',
          channelId,
          `Ändrade Discord-kanalbehörighet för ${targetId}`,
          { channelId, targetId, targetType, mode, permissions, result }
        );
      } catch (error) {
        console.warn('Could not write Discord channel permission audit log:', error.message);
      }
      res.json({ ok: true, result });
    } catch (error) {
      res.status(502).json({ error: error.message });
    }
  }
);

app.post(
  '/api/owner/discord-bot/test',
  requireOwner,
  actorRateLimit({ windowMs: 10 * 60_000, max: 12, prefix: 'owner-discord-bot-test' }),
  async (req, res) => {
    const kind = ['welcome', 'dm', 'log'].includes(String(req.body?.kind || '')) ? String(req.body.kind) : 'welcome';
    const config = getDiscordBotConfig();
    const actorName = req.currentUser.global_name || req.currentUser.username || req.currentUser.discord_id;
    const fallbackChannel = kind === 'log'
      ? (config.channels.logChannelId || config.moderation.logChannelId)
      : (config.channels.welcomeChannelId || config.welcome.channelId || config.channels.logChannelId || config.moderation.logChannelId);
    const content = [
      '🧪 **Test från Legacy Portal**',
      `Typ: ${kind === 'dm' ? 'DM' : kind === 'log' ? 'Loggkanal' : 'Välkomstkanal'}`,
      `Skickad av: ${actorName}`,
      kind === 'welcome' ? config.welcome.message.replaceAll('{user}', actorName) : '',
      kind === 'dm' ? config.welcome.dmMessage.replaceAll('{user}', actorName) : ''
    ].filter(Boolean).join('\n').slice(0, 2000);

    try {
      if (kind === 'dm') {
        await sendDiscordDm(req.currentUser.discord_id, content);
        return res.json({ ok: true, sent: true, target: 'dm' });
      }
      if (!fallbackChannel) return res.status(400).json({ error: 'Ingen kanal är vald för detta test.' });
      const result = await legacyBotRequest('/actions/channel-message', {
        method: 'POST',
        body: JSON.stringify({ channelId: fallbackChannel, content, deleteAfterSeconds: 60 })
      });
      if (!result) return res.status(503).json({ error: 'Bot-API är inte konfigurerat för kanalmeddelanden.' });
      res.json({ ok: true, sent: true, channelId: fallbackChannel });
    } catch (error) {
      res.status(502).json({ error: error.message });
    }
  }
);

app.get('/api/admin/gitea/accounts', requireOwner, async (_req, res) => {
  try {
    const portalDevelopers = db.prepare(`
      SELECT id, discord_id, username, global_name, avatar, roles_json, is_admin, is_developer
      FROM users
      ORDER BY COALESCE(NULLIF(global_name, ''), username) COLLATE NOCASE
      LIMIT 500
    `).all()
      .filter((user) => roleFlags(user).canAccessDev)
      .map((user) => ({
        id: user.id,
        discord_id: user.discord_id,
        name: user.global_name || user.username || user.discord_id,
        suggested_username: devInstallerUsername(user)
      }));
    const portalDeveloperByGiteaUsername = new Map(portalDevelopers.map((user) => [user.suggested_username, user]));
    const installerRows = db.prepare(`
      SELECT *
      FROM dev_installer_requests
      WHERE gitea_username != ''
      ORDER BY created_at DESC, id DESC
      LIMIT 300
    `).all();
    const installersByGiteaUsername = new Map();
    for (const row of installerRows) {
      if (!installersByGiteaUsername.has(row.gitea_username)) installersByGiteaUsername.set(row.gitea_username, []);
      installersByGiteaUsername.get(row.gitea_username).push(publicInstallerRequest(row));
    }
    const accounts = (await listGiteaDeveloperAccounts()).map((account) => {
      const portalUser = portalDeveloperByGiteaUsername.get(account.username);
      const installerRequests = installersByGiteaUsername.get(account.username) || [];
      const baseAccount = {
        ...account,
        installer_requests: installerRequests,
        latest_installer: installerRequests[0] || null
      };
      return portalUser ? {
        ...baseAccount,
        portal_user_id: portalUser.id,
        portal_name: portalUser.name,
        portal_discord_id: portalUser.discord_id
      } : baseAccount;
    });
    res.json({
      accounts,
      portalDevelopers,
      loginUrl: GITEA_PUBLIC_URL || GITEA_BASE_URL,
      repo: `${GITEA_OWNER}/${GITEA_REPO}`
    });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.post('/api/admin/gitea/accounts', requireOwner, async (req, res) => {
  try {
    let username = '';
    let fullName = '';
    let email = '';
    let portalUser = null;
    if (req.body.portal_user_id) {
      portalUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.body.portal_user_id);
      if (!portalUser) return res.status(404).json({ error: 'Portal-användaren hittades inte.' });
      if (!roleFlags(portalUser).canAccessDev) return res.status(400).json({ error: 'Användaren är inte utvecklare i portalen.' });
      username = devInstallerUsername(portalUser);
      fullName = portalUser.global_name || portalUser.username || username;
      email = `${username}@legacy.local`;
    } else {
      username = normalizeGiteaUsername(req.body.username);
      fullName = String(req.body.full_name || username).trim().slice(0, 100);
      email = `${username}@legacy.local`;
    }
    const initialPassword = randomPassword(18);
    const account = await upsertGiteaUserPassword({
      username,
      email,
      fullName,
      password: initialPassword,
      mustChange: true,
      portalUser
    });
    let dmSent = false;
    let dmError = '';
    if (portalUser?.discord_id) {
      try {
        await sendDevProgramGiteaDm({
          discordId: portalUser.discord_id,
          username,
          initialPassword,
          loginUrl: giteaLoginUrl(),
          installerUrl: `${CLIENT_ORIGIN}/admin/dev-installer`,
          reason: 'access'
        });
        dmSent = true;
      } catch (error) {
        dmError = String(error.message || error);
        console.warn(`Could not DM Gitea login to ${portalUser.discord_id}:`, dmError);
      }
    }
    res.status(201).json({
      ok: true,
      account,
      initialPassword,
      mustChangePassword: true,
      loginUrl: giteaLoginUrl(),
      dmSent,
      dmError,
      dmSkipped: !portalUser?.discord_id
    });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.post('/api/admin/gitea/accounts/:username/reset-password', requireOwner, async (req, res) => {
  try {
    const username = normalizeGiteaUsername(req.params.username);
    if (username === 'legacyadmin' || username === 'legacy-portal-bot') return res.status(403).json({ error: 'Det kontot får inte ändras här.' });
    const existing = await giteaAdminRequest(`/users/${encodeURIComponent(username)}`);
    const portalUser = findPortalDeveloperByGiteaUsername(username);
    const initialPassword = randomPassword(18);
    const account = await upsertGiteaUserPassword({
      username,
      email: existing.email || `${username}@legacy.local`,
      fullName: existing.full_name || username,
      password: initialPassword,
      mustChange: true,
      portalUser
    });
    let dmSent = false;
    let dmError = '';
    if (portalUser?.discord_id) {
      try {
        await sendDevProgramGiteaDm({
          discordId: portalUser.discord_id,
          username,
          initialPassword,
          loginUrl: giteaLoginUrl(),
          installerUrl: `${CLIENT_ORIGIN}/admin/dev-installer`,
          reason: 'reset'
        });
        dmSent = true;
      } catch (error) {
        dmError = String(error.message || error);
        console.warn(`Could not DM reset Gitea login to ${portalUser.discord_id}:`, dmError);
      }
    }
    res.json({
      ok: true,
      account,
      initialPassword,
      mustChangePassword: true,
      loginUrl: giteaLoginUrl(),
      dmSent,
      dmError,
      dmSkipped: !portalUser?.discord_id
    });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.delete('/api/admin/gitea/accounts/:username', requireOwner, async (req, res) => {
  try {
    const username = normalizeGiteaUsername(req.params.username);
    if (username === 'legacyadmin' || username === 'legacy-portal-bot') return res.status(403).json({ error: 'Det kontot får inte tas bort här.' });
    await giteaAdminRequest(`${giteaRepoPath()}/collaborators/${encodeURIComponent(username)}`, { method: 'DELETE' }).catch(() => null);
    await giteaAdminRequest(`/admin/users/${encodeURIComponent(username)}`, { method: 'DELETE' });
    res.json({ ok: true });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

function publicInstallerRequest(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    status: row.status,
    requested_by_name: row.requested_by_name,
    requested_by_discord_id: row.requested_by_discord_id,
    reviewed_by_name: row.reviewed_by_name,
    reviewed_at: row.reviewed_at,
    gitea_username: row.gitea_username,
    has_package: Boolean(row.package_filename),
    package_build_version: row.package_build_version || '',
    package_is_current: installerVersionOnly(row.package_build_version) === currentDevInstallerBuildVersion(),
    package_password: row.status === 'approved' && row.package_password_encrypted ? decryptInstallerSecret(row.package_password_encrypted) : '',
    fingerprint: safeJson(row.fingerprint_json, null),
    first_seen_at: row.first_seen_at,
    last_seen_at: row.last_seen_at,
    revoked_at: row.revoked_at,
    revoked_reason: row.revoked_reason,
    error: row.error,
    superseded_at: row.superseded_at,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

app.get('/api/dev/installer/requests', requireDeveloper, (req, res) => {
  const flags = roleFlags(req.currentUser);
  const canSeeAll = flags.isOwner || flags.isAdmin;
  const source = devInstallerSourceInfo();
  const rows = canSeeAll
    ? db.prepare(`
      SELECT *
      FROM dev_installer_requests
      ORDER BY created_at DESC, id DESC
      LIMIT 100
    `).all()
    : db.prepare(`
      SELECT *
      FROM dev_installer_requests
      WHERE user_id = ? AND status <> 'superseded'
      ORDER BY created_at DESC, id DESC
      LIMIT 20
    `).all(req.currentUser.id);
  res.json({
    sourceReady: source.ready,
    currentVersion: source.version,
    source,
    canSeeAll,
    canUploadSource: flags.isOwner,
    requests: rows.map(publicInstallerRequest)
  });
});

app.post(
  '/api/dev/installer/source',
  requireOwner,
  express.raw({ type: '*/*', limit: '150mb' }),
  (req, res) => {
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
    if (!body.length) return res.status(400).json({ error: 'Ingen ZIP-fil skickades.' });
    if (body.length < 4 || body[0] !== 0x50 || body[1] !== 0x4b) {
      return res.status(400).json({ error: 'Filen ser inte ut som en ZIP-fil.' });
    }

    const sourceDir = path.dirname(DEV_INSTALLER_SOURCE_ZIP);
    const backupDir = path.join(sourceDir, 'source-backups');
    fs.mkdirSync(sourceDir, { recursive: true, mode: 0o700 });
    fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });

    const tempPath = path.join(sourceDir, `.upload-${Date.now()}-${randomBytes(4).toString('hex')}.zip`);
    try {
      fs.writeFileSync(tempPath, body, { mode: 0o600 });
      execFileSync('unzip', ['-tq', tempPath], { timeout: 30_000 });
      const listing = execFileSync('unzip', ['-Z1', tempPath], { encoding: 'utf8', timeout: 10_000 });
      if (!String(listing || '').includes('fivem_git_deploy_installer/client-tools/')) {
        throw new Error('ZIP-filen måste innehålla mappen fivem_git_deploy_installer/client-tools.');
      }

      const sha256 = fileSha256(tempPath);
      const uploadedAt = new Date().toISOString();
      const requestedVersion = installerVersionOnly(req.query.version || req.get('x-installer-version'));
      const version = requestedVersion || defaultInstallerUploadVersion(new Date(uploadedAt));
      const filename = `legacy-devprogram-${version}.zip`;
      const notes = String(req.query.notes || req.get('x-installer-notes') || '').slice(0, 500);

      if (fs.existsSync(DEV_INSTALLER_SOURCE_ZIP)) {
        const backupPath = path.join(backupDir, `fivem_git_deploy_installer-${Date.now()}.zip`);
        fs.copyFileSync(DEV_INSTALLER_SOURCE_ZIP, backupPath);
        fs.chmodSync(backupPath, 0o600);
      }

      fs.renameSync(tempPath, DEV_INSTALLER_SOURCE_ZIP);
      fs.chmodSync(DEV_INSTALLER_SOURCE_ZIP, 0o600);
      fs.writeFileSync(DEV_INSTALLER_SOURCE_META_FILE, JSON.stringify({
        version,
        filename,
        size: body.length,
        sha256,
        uploadedAt,
        uploadedBy: req.currentUser.global_name || req.currentUser.username || req.currentUser.discord_id || 'Owner',
        uploadedByUserId: req.currentUser.id,
        notes
      }, null, 2), { mode: 0o600 });

      const stale = db.prepare(`
        SELECT COUNT(*) AS count
        FROM dev_installer_requests
        WHERE status = 'approved' AND COALESCE(package_build_version, '') <> ?
      `).get(version);

      writeAuditLog(
        req.currentUser,
        'dev-installer-source-upload',
        'dev_installer_source',
        version,
        `Laddade upp nytt devprogram: ${version}`,
        { filename, size: body.length, sha256, notes }
      );

      res.json({ ok: true, source: devInstallerSourceInfo(), stalePackages: Number(stale?.count || 0) });
    } catch (error) {
      fs.rmSync(tempPath, { force: true });
      res.status(400).json({ error: String(error.message || error).slice(0, 800) });
    }
  }
);

app.post('/api/dev/installer/requests', requireDeveloper, actorRateLimit({ windowMs: 60 * 60_000, max: 6, prefix: 'dev-installer-request' }), async (req, res) => {
  supersedeInstallerRequests(req.currentUser.id);
  const name = req.currentUser.global_name || req.currentUser.username || req.currentUser.discord_id;
  const result = db.prepare(`
    INSERT INTO dev_installer_requests (user_id, requested_by_discord_id, requested_by_name)
    VALUES (?, ?, ?)
  `).run(req.currentUser.id, req.currentUser.discord_id || '', name);
  const requestId = Number(result.lastInsertRowid);
  try {
    await legacyBotRequest('/actions/dev-installer-approval', {
      method: 'POST',
      body: JSON.stringify({
        requestId,
        requesterDiscordId: req.currentUser.discord_id,
        requesterName: name,
        portalUrl: `${CLIENT_ORIGIN}/admin/dev-installer`
      })
    });
  } catch (error) {
    db.prepare('UPDATE dev_installer_requests SET error = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(`Discord approval kunde inte skickas: ${String(error.message || error).slice(0, 700)}`, requestId);
    return res.status(502).json({ error: 'Förfrågan skapades men Discord-boten kunde inte skicka approval.', requestId });
  }
  const request = db.prepare('SELECT * FROM dev_installer_requests WHERE id = ?').get(requestId);
  res.status(201).json({ ok: true, request: publicInstallerRequest(request) });
});

app.post('/api/dev/installer/check-update', actorRateLimit({ windowMs: 10 * 60_000, max: 120, prefix: 'dev-installer-update-check' }), (req, res) => {
  const requestId = Number(req.body.requestId);
  const installToken = String(req.body.installToken || '');
  const clientVersion = installerVersionOnly(req.body.clientVersion);
  if (!Number.isInteger(requestId) || !installToken) return res.status(400).json({ error: 'Installer-metadata saknas.' });
  const row = db.prepare('SELECT * FROM dev_installer_requests WHERE id = ?').get(requestId);
  if (!row) return res.status(404).json({ error: 'Installerförfrågan hittades inte.' });
  if (row.status !== 'approved') return res.status(403).json({ error: `Dev-programmet är inte aktivt (${row.status}).` });
  if (row.revoked_at) return res.status(403).json({ error: 'Dev-programmet är spärrat.' });
  const expectedToken = row.install_token_encrypted ? decryptInstallerSecret(row.install_token_encrypted) : '';
  if (!expectedToken || !safeEqualString(expectedToken, installToken)) {
    return res.status(403).json({ error: 'Installer-token är ogiltig. Ladda ner ett nytt paket.' });
  }

  const latestVersion = currentDevInstallerBuildVersion();
  const currentVersion = clientVersion || installerVersionOnly(row.package_build_version);
  res.json({
    ok: true,
    currentVersion,
    latestVersion,
    updateAvailable: Boolean(currentVersion && currentVersion !== latestVersion),
    sourceReady: fs.existsSync(DEV_INSTALLER_SOURCE_ZIP),
    downloadUrl: `${CLIENT_ORIGIN}/admin/dev-installer`
  });
});

app.post('/api/dev/installer/activate', actorRateLimit({ windowMs: 10 * 60_000, max: 60, prefix: 'dev-installer-activate' }), async (req, res) => {
  const requestId = Number(req.body.requestId);
  const installToken = String(req.body.installToken || '');
  if (!Number.isInteger(requestId) || !installToken) return res.status(400).json({ error: 'Installer-metadata saknas.' });
  const row = db.prepare(`
    SELECT dev_installer_requests.*, users.discord_id, users.username, users.global_name
    FROM dev_installer_requests
    JOIN users ON users.id = dev_installer_requests.user_id
    WHERE dev_installer_requests.id = ?
  `).get(requestId);
  if (!row) return res.status(404).json({ error: 'Installerförfrågan hittades inte.' });
  if (row.status !== 'approved') return res.status(403).json({ error: `Dev-programmet är inte aktivt (${row.status}).` });
  if (row.revoked_at) return res.status(403).json({ error: 'Dev-programmet är spärrat.' });
  const expectedToken = row.install_token_encrypted ? decryptInstallerSecret(row.install_token_encrypted) : '';
  if (!expectedToken || !safeEqualString(expectedToken, installToken)) {
    return res.status(403).json({ error: 'Installer-token är ogiltig. Ladda ner ett nytt paket.' });
  }

  const fingerprint = {
    giteaUsername: String(req.body.giteaUsername || '').slice(0, 100),
    discordId: String(req.body.discordId || '').slice(0, 40),
    windowsUsername: String(req.body.windowsUsername || '').slice(0, 120),
    hostname: String(req.body.hostname || '').slice(0, 120),
    machineIdHash: String(req.body.machineIdHash || '').slice(0, 160),
    os: String(req.body.os || '').slice(0, 120),
    clientVersion: String(req.body.clientVersion || '').slice(0, 80)
  };
  if (!fingerprint.machineIdHash || !fingerprint.hostname) {
    return res.status(400).json({ error: 'Datorfingerprint saknas.' });
  }
  const existing = safeJson(row.fingerprint_json, null);
  if (existing?.machineIdHash && existing.machineIdHash !== fingerprint.machineIdHash) {
    await revokeDevInstallerRequest(row, null, `Fingerprint mismatch. Ursprung: ${existing.hostname || 'okänd'} / Ny: ${fingerprint.hostname || 'okänd'}`);
    void sendSystemAlert(
      'critical',
      'Dev-program spärrat automatiskt',
      `Paket #${row.id} kördes på annan dator.\nDev: ${row.requested_by_name || row.gitea_username}\nGitea: ${row.gitea_username}\nNy dator: ${fingerprint.hostname}\nWindows user: ${fingerprint.windowsUsername}`
    );
    return res.status(403).json({ error: 'Det här paketet är redan bundet till en annan dator. Token spärrades automatiskt.' });
  }

  db.prepare(`
    UPDATE dev_installer_requests
    SET fingerprint_json = ?,
        first_seen_at = COALESCE(first_seen_at, CURRENT_TIMESTAMP),
        last_seen_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(JSON.stringify(existing || fingerprint), row.id);
  const latestVersion = currentDevInstallerBuildVersion();
  const currentVersion = installerVersionOnly(fingerprint.clientVersion || row.package_build_version);
  const updateAvailable = Boolean(currentVersion && currentVersion !== latestVersion);
  res.json({
    ok: true,
    bound: Boolean(existing?.machineIdHash),
    currentVersion,
    latestVersion,
    updateAvailable,
    downloadUrl: `${CLIENT_ORIGIN}/admin/dev-installer`,
    message: updateAvailable
      ? `Dator verifierad. Ny devprogram-version finns (${latestVersion}). Ladda ner ett nytt paket i portalen.`
      : (existing?.machineIdHash ? 'Dator verifierad.' : 'Paketet är nu bundet till denna dator.')
  });
});

app.get('/api/dev/installer/requests/:id/download', requireDeveloper, async (req, res) => {
  const flags = roleFlags(req.currentUser);
  const canSeeAll = flags.isOwner || flags.isAdmin;
  let row = canSeeAll
    ? db.prepare(`
      SELECT dev_installer_requests.*, users.discord_id, users.username, users.global_name
      FROM dev_installer_requests
      JOIN users ON users.id = dev_installer_requests.user_id
      WHERE dev_installer_requests.id = ?
    `).get(req.params.id)
    : db.prepare(`
      SELECT dev_installer_requests.*, users.discord_id, users.username, users.global_name
      FROM dev_installer_requests
      JOIN users ON users.id = dev_installer_requests.user_id
      WHERE dev_installer_requests.id = ? AND dev_installer_requests.user_id = ?
    `).get(req.params.id, req.currentUser.id);
  if (!row) return res.status(404).json({ error: 'Installerförfrågan hittades inte.' });
  if (row.status !== 'approved' || !row.package_filename) return res.status(403).json({ error: 'Paketet är inte godkänt ännu.' });
  try {
    row = await refreshDevInstallerPackageIfStale(row);
  } catch (error) {
    db.prepare('UPDATE dev_installer_requests SET error = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(`Kunde inte bygga om installerpaket: ${String(error.message || error).slice(0, 700)}`, row.id);
    return res.status(500).json({ error: 'Kunde inte bygga om installerpaketet. Skicka en ny förfrågan eller kolla serverloggar.' });
  }
  const filePath = zipPathSafe(row.package_filename);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Paketfilen saknas. Skicka en ny förfrågan.' });
  const downloadVersion = installerVersionOnly(row.package_build_version) || currentDevInstallerBuildVersion();
  res.download(filePath, `legacy-devprogram-${downloadVersion}.zip`);
});

app.post('/api/dev/installer/requests/:id/revoke', requireOwner, async (req, res) => {
  const row = db.prepare(`
    SELECT dev_installer_requests.*, users.discord_id, users.username, users.global_name
    FROM dev_installer_requests
    JOIN users ON users.id = dev_installer_requests.user_id
    WHERE dev_installer_requests.id = ?
  `).get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Installerförfrågan hittades inte.' });
  if (row.status === 'revoked') return res.json({ ok: true, request: publicInstallerRequest(row) });
  try {
    await revokeDevInstallerRequest(row, req.currentUser, String(req.body.reason || 'Spärrad av owner').trim());
    const updated = db.prepare('SELECT * FROM dev_installer_requests WHERE id = ?').get(row.id);
    res.json({ ok: true, request: publicInstallerRequest(updated) });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.post('/api/internal/dev-installer-requests/:id/review', express.json({ limit: '32kb' }), async (req, res) => {
  const secret = String(process.env.LEGACY_BOT_API_SECRET || process.env.SESSION_SECRET || '');
  if (!secret || !safeEqualString(req.get('x-legacy-bot-secret'), secret)) {
    return res.status(401).json({ error: 'Ogiltig bot-secret' });
  }
  const decision = req.body.decision === 'approved' ? 'approved' : req.body.decision === 'denied' ? 'denied' : '';
  if (!decision) return res.status(400).json({ error: 'Ogiltigt beslut.' });
  try {
    const request = await reviewDevInstallerRequest(req.params.id, decision, {
      discordId: String(req.body.reviewerDiscordId || ''),
      name: String(req.body.reviewerName || 'Discord approval')
    });
    const requester = db.prepare(`
      SELECT users.discord_id, users.username, users.global_name
      FROM users
      JOIN dev_installer_requests ON dev_installer_requests.user_id = users.id
      WHERE dev_installer_requests.id = ?
    `).get(req.params.id);
    if (requester?.discord_id) {
      const dmPromise = decision === 'approved'
        ? sendDevProgramGiteaDm({
          discordId: requester.discord_id,
          username: request.gitea_username,
          initialPassword: request.gitea_initial_password,
          loginUrl: request.gitea_login_url,
          installerUrl: `${CLIENT_ORIGIN}/admin/dev-installer`,
          reason: 'access'
        })
        : sendDiscordDm(requester.discord_id, '❌ Din förfrågan om Legacy dev-installerpaket blev nekad.');
      dmPromise.catch((error) => console.warn('Could not DM installer decision:', error.message));
    }
    res.json({ ok: true, request: publicInstallerRequest(request) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/internal/discord-bot/config', (req, res) => {
  const secret = String(process.env.LEGACY_BOT_API_SECRET || process.env.SESSION_SECRET || '');
  if (!secret || !safeEqualString(req.get('x-legacy-bot-secret'), secret)) {
    return res.status(401).json({ error: 'Ogiltig bot-secret' });
  }
  const row = db.prepare('SELECT updated_at FROM portal_settings WHERE key = ?').get(BOT_CONFIG_SETTING_KEY);
  res.json({
    config: getDiscordBotConfig(),
    updatedAt: row?.updated_at || null
  });
});

app.get('/api/internal/discord-bot/status-data', async (req, res) => {
  const secret = String(process.env.LEGACY_BOT_API_SECRET || process.env.SESSION_SECRET || '');
  if (!secret || !safeEqualString(req.get('x-legacy-bot-secret'), secret)) {
    return res.status(401).json({ error: 'Ogiltig bot-secret' });
  }
  try {
    const [fivem, latestPush] = await Promise.all([
      fetchServerStatus(),
      latestGiteaPushPresence()
    ]);
    const staffTickets = db.prepare(`
      SELECT COUNT(*) AS count
      FROM tickets
      WHERE status = 'open'
        AND category != 'bug'
    `).get();
    res.json({
      checkedAt: new Date().toISOString(),
      fivem: {
        online: Boolean(fivem.online),
        players: Number(fivem.players || 0),
        maxPlayers: Number(fivem.maxPlayers || 0),
        hostname: fivem.hostname || 'Legacy Roleplay'
      },
      tickets: {
        staffOpen: Number(staffTickets?.count || 0)
      },
      gitea: {
        latestPush
      }
    });
  } catch (error) {
    res.status(500).json({ error: String(error.message || error).slice(0, 300) });
  }
});

app.get('/api/dev/users', requireDeveloper, async (_req, res) => {
  try {
    await syncDiscordGuildMembers();
  } catch (error) {
    console.warn('Could not sync offline Discord developers:', error.message);
  }
  const users = db.prepare(`
    SELECT id, discord_id, username, global_name, avatar, roles_json, whitelisted, is_admin, is_developer
    FROM users
    ORDER BY COALESCE(global_name, username) COLLATE NOCASE ASC
  `).all()
    .filter((user) => roleFlags(user).canAccessDev)
    .map((user) => ({
      id: user.id,
      discord_id: user.discord_id,
      username: user.username,
      global_name: user.global_name,
      avatar: user.avatar
    }));
  res.json({ users });
});

function validatedDeveloperIds(values) {
  const ids = [...new Set((Array.isArray(values) ? values : []).map(Number).filter(Number.isInteger))];
  if (ids.length > 20) throw new Error('För många ansvariga');
  const validUsers = db.prepare('SELECT * FROM users').all()
    .filter((user) => roleFlags(user).canAccessDev);
  const validIds = new Set(validUsers.map((user) => Number(user.id)));
  if (ids.some((id) => !validIds.has(id))) {
    throw new Error('En vald ansvarig saknar utvecklarbehörighet');
  }
  return ids;
}

function assignDevelopersToTask(taskId, assigneeIds) {
  db.prepare('DELETE FROM dev_task_assignees WHERE task_id = ?').run(taskId);
  const assign = db.prepare('INSERT INTO dev_task_assignees (task_id, user_id) VALUES (?, ?)');
  for (const userId of assigneeIds) assign.run(taskId, userId);
  db.prepare('UPDATE dev_tasks SET assigned_to = ? WHERE id = ?')
    .run(assigneeIds[0] || null, taskId);
}

async function notifyNewTaskAssignees(task, assigneeIds, actor) {
  if (!assigneeIds.length) return [];
  const users = db.prepare(`
    SELECT id, discord_id, username, global_name
    FROM users
    WHERE id IN (${assigneeIds.map(() => '?').join(', ')})
  `).all(...assigneeIds);
  const failures = [];
  await Promise.all(users.map(async (user) => {
    const content = [
      '🛠️ Du har blivit tilldelad en utvecklaruppgift i Legacy Portal.',
      `**${task.title}**`,
      `Prioritet: ${devPriorityLabel(task.priority)}`,
      task.source_ticket_id ? `Kopplad ticket: #${task.source_ticket_id}` : '',
      `Tilldelad av: ${actor.global_name || actor.username || 'Utvecklare'}`,
      `${CLIENT_ORIGIN}/admin/dev-todo?task=${task.id}`
    ].filter(Boolean).join('\n').slice(0, 2000);
    try {
      const result = await legacyBotRequest('/actions/dm', {
        method: 'POST',
        body: JSON.stringify({ discordId: user.discord_id, content })
      });
      if (!result) throw new Error('Bot-API är inte konfigurerat');
    } catch (error) {
      failures.push({
        userId: Number(user.id),
        name: user.global_name || user.username || user.discord_id,
        error: String(error.message || error).slice(0, 300)
      });
    }
  }));
  return failures;
}

function devPriorityLabel(priority) {
  return ({ low: 'Låg', normal: 'Normal', high: 'Hög', urgent: 'Akut' })[priority] || 'Normal';
}

function normalizeTaskScript(value, maxLength = 120) {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, maxLength);
}

app.post(
  '/api/dev/tasks/from-ticket/:ticketId',
  requireDeveloper,
  actorRateLimit({ windowMs: 60 * 60_000, max: 30, prefix: 'task-from-ticket' }),
  async (req, res) => {
    const ticket = db.prepare(`
      SELECT tickets.*, users.username, users.global_name
      FROM tickets
      JOIN users ON users.id = tickets.user_id
      WHERE tickets.id = ? AND tickets.category = 'bug'
    `).get(req.params.ticketId);
    if (!ticket) return res.status(404).json({ error: 'Utvecklarärendet hittades inte.' });

    const existing = db.prepare('SELECT id FROM dev_tasks WHERE source_ticket_id = ?').get(ticket.id);
    if (existing) {
      return res.status(409).json({
        error: 'Det finns redan en todo för detta ärende.',
        taskId: Number(existing.id)
      });
    }
    let assigneeIds;
    try {
      assigneeIds = validatedDeveloperIds(req.body.assignee_ids);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
    const priority = ['low', 'normal', 'high', 'urgent'].includes(req.body.priority)
      ? req.body.priority
      : 'normal';
    const scriptName = normalizeTaskScript(req.body.script_name);
    const scriptPath = normalizeTaskScript(req.body.script_path, 240);

    const firstMessage = db.prepare(`
      SELECT message
      FROM ticket_messages
      WHERE ticket_id = ?
      ORDER BY created_at ASC, id ASC
      LIMIT 1
    `).get(ticket.id)?.message || '';
    const maxOrder = Number(db.prepare(`
      SELECT COALESCE(MAX(sort_order), 0) AS max_order
      FROM dev_tasks
      WHERE status = 'todo'
    `).get().max_order || 0);
    const title = `#${ticket.id} · ${ticket.title}`.slice(0, 200);
    const description = [
      `Skapad från utvecklarärende #${ticket.id}.`,
      `Rapporterad av: ${ticket.global_name || ticket.username || 'Okänd användare'}`,
      '',
      firstMessage
    ].join('\n').slice(0, 10_000);
    const create = db.transaction(() => {
      const result = db.prepare(`
        INSERT INTO dev_tasks (
          title, description, script_name, script_path, status, priority, created_by, source_ticket_id, sort_order
        )
        VALUES (?, ?, ?, ?, 'todo', ?, ?, ?, ?)
      `).run(title, description, scriptName, scriptPath, priority, req.currentUser.id, ticket.id, maxOrder + 1);
      assignDevelopersToTask(Number(result.lastInsertRowid), assigneeIds);
      return Number(result.lastInsertRowid);
    });
    const taskId = create();
    const task = getDevTaskWithAssignees(taskId)[0];
    const dmFailures = await notifyNewTaskAssignees(task, assigneeIds, req.currentUser);
    res.status(201).json({ ok: true, task, dmFailures });
  }
);

app.post('/api/dev/tasks', requireDeveloper, async (req, res) => {
  const { title, description = '', progress_text = '', priority = 'normal', status = 'todo' } = req.body;
  const validStatuses = ['todo', 'development', 'testing', 'done'];
  const validPriorities = ['low', 'normal', 'high', 'urgent'];
  if (!title || String(title).trim().length < 2) return res.status(400).json({ error: 'Titel krävs' });
  if (!validStatuses.includes(status)) return res.status(400).json({ error: 'Ogiltig status' });
  let assigneeIds;
  try {
    assigneeIds = validatedDeveloperIds(req.body.assignee_ids);
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }

  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM dev_tasks WHERE status = ?').get(status).max_order;
  const resolvedPriority = validPriorities.includes(priority) ? priority : 'normal';
  const scriptName = normalizeTaskScript(req.body.script_name);
  const scriptPath = normalizeTaskScript(req.body.script_path, 240);
  const create = db.transaction(() => {
    const result = db.prepare(`
      INSERT INTO dev_tasks (title, description, progress_text, script_name, script_path, status, priority, created_by, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      String(title).trim(),
      String(description || '').trim(),
      String(progress_text || '').trim(),
      scriptName,
      scriptPath,
      status,
      resolvedPriority,
      req.currentUser.id,
      Number(maxOrder) + 1
    );
    assignDevelopersToTask(Number(result.lastInsertRowid), assigneeIds);
    return Number(result.lastInsertRowid);
  });
  const taskId = create();
  const task = getDevTaskWithAssignees(taskId)[0];
  const dmFailures = await notifyNewTaskAssignees(task, assigneeIds, req.currentUser);
  res.json({ ok: true, id: taskId, task, dmFailures });
});

app.patch('/api/dev/tasks/:id', requireDeveloper, async (req, res) => {
  const task = db.prepare('SELECT * FROM dev_tasks WHERE id = ?').get(req.params.id);
  if (!task) return res.status(404).json({ error: 'Uppgiften hittades inte' });

  const validStatuses = ['todo', 'development', 'testing', 'done'];
  const validPriorities = ['low', 'normal', 'high', 'urgent'];
  const title = req.body.title !== undefined ? String(req.body.title).trim() : task.title;
  const description = req.body.description !== undefined ? String(req.body.description).trim() : task.description;
  const progress_text = req.body.progress_text !== undefined ? String(req.body.progress_text).trim() : (task.progress_text || '');
  const script_name = req.body.script_name !== undefined ? normalizeTaskScript(req.body.script_name) : (task.script_name || '');
  const script_path = req.body.script_path !== undefined ? normalizeTaskScript(req.body.script_path, 240) : (task.script_path || '');
  const status = req.body.status !== undefined ? String(req.body.status) : task.status;
  const priority = req.body.priority !== undefined ? String(req.body.priority) : task.priority;
  const assigneeIds = Array.isArray(req.body.assignee_ids)
    ? [...new Set(req.body.assignee_ids.map(Number).filter(Number.isInteger))]
    : null;

  if (!title || title.length < 2) return res.status(400).json({ error: 'Titel krävs' });
  if (!validStatuses.includes(status)) return res.status(400).json({ error: 'Ogiltig status' });
  if (!validPriorities.includes(priority)) return res.status(400).json({ error: 'Ogiltig prioritet' });

  const previousAssigneeIds = db.prepare('SELECT user_id FROM dev_task_assignees WHERE task_id = ?')
    .all(req.params.id).map((item) => Number(item.user_id));
  if (assigneeIds) {
    try {
      validatedDeveloperIds(assigneeIds);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  }

  const update = db.transaction(() => {
    db.prepare(`
      UPDATE dev_tasks
      SET title = ?, description = ?, progress_text = ?, script_name = ?, script_path = ?, status = ?, priority = ?,
          assigned_to = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      title,
      description,
      progress_text,
      script_name,
      script_path,
      status,
      priority,
      assigneeIds ? (assigneeIds[0] || null) : (task.assigned_to || null),
      req.params.id
    );

    if (assigneeIds) {
      assignDevelopersToTask(req.params.id, assigneeIds);
    }
  });
  update();

  const updatedTask = getDevTaskWithAssignees(req.params.id)[0];
  const newlyAssigned = assigneeIds
    ? assigneeIds.filter((id) => !previousAssigneeIds.includes(id))
    : [];
  const dmFailures = await notifyNewTaskAssignees(updatedTask, newlyAssigned, req.currentUser);
  res.json({ ok: true, task: updatedTask, dmFailures });
});

app.post('/api/dev/tasks/:id/gitea/issue', requireDeveloper, actorRateLimit({ windowMs: 60 * 60_000, max: 40, prefix: 'gitea-issue' }), async (req, res) => {
  const task = db.prepare('SELECT * FROM dev_tasks WHERE id = ?').get(req.params.id);
  if (!task) return res.status(404).json({ error: 'Uppgiften hittades inte' });
  if (task.gitea_issue_number && task.gitea_issue_url) {
    return res.json({ ok: true, task: getDevTaskWithAssignees(req.params.id)[0], existing: true });
  }
  try {
    const body = [
      `Portal todo #${task.id}`,
      task.source_ticket_id ? `Kopplad ticket #${task.source_ticket_id}` : '',
      '',
      task.description || '_Ingen beskrivning_',
      '',
      `Portal: ${CLIENT_ORIGIN}/admin/dev-todo?task=${task.id}`
    ].filter((line) => line !== '').join('\n');
    const issue = await giteaRequest(`${giteaRepoPath()}/issues`, {
      method: 'POST',
      body: JSON.stringify({
        title: task.title,
        body,
        ref: GITEA_DEFAULT_BRANCH
      })
    });
    db.prepare(`
      UPDATE dev_tasks
      SET gitea_issue_id = ?, gitea_issue_number = ?, gitea_issue_url = ?,
          gitea_issue_state = ?, gitea_last_event_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      Number(issue.id || 0) || null,
      Number(issue.number || 0) || null,
      issue.html_url || publicGiteaUrl(`${GITEA_OWNER}/${GITEA_REPO}/issues/${issue.number}`),
      issue.state || 'open',
      task.id
    );
    res.status(201).json({ ok: true, task: getDevTaskWithAssignees(req.params.id)[0] });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.post('/api/dev/tasks/:id/gitea/pr', requireDeveloper, actorRateLimit({ windowMs: 60 * 60_000, max: 60, prefix: 'gitea-pr-link' }), async (req, res) => {
  const task = db.prepare('SELECT * FROM dev_tasks WHERE id = ?').get(req.params.id);
  if (!task) return res.status(404).json({ error: 'Uppgiften hittades inte' });
  const prNumber = parseGiteaPrNumber(req.body.pr || req.body.pr_number || req.body.url);
  if (!prNumber) return res.status(400).json({ error: 'Skriv ett PR-nummer eller en Gitea PR-länk.' });
  try {
    const pr = await giteaRequest(`${giteaRepoPath()}/pulls/${prNumber}`);
    const merged = Boolean(pr.merged);
    const state = merged ? 'merged' : (pr.state || 'open');
    const nextStatus = merged ? 'testing' : (task.status === 'todo' ? 'development' : task.status);
    const actions = await latestGiteaActionsStatus();
    db.prepare(`
      UPDATE dev_tasks
      SET gitea_pr_number = ?, gitea_pr_url = ?, gitea_pr_state = ?,
          gitea_actions_status = ?, gitea_last_event_at = CURRENT_TIMESTAMP,
          status = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      prNumber,
      pr.html_url || publicGiteaUrl(`${GITEA_OWNER}/${GITEA_REPO}/pulls/${prNumber}`),
      state,
      actions.status || '',
      nextStatus,
      task.id
    );
    res.json({ ok: true, task: getDevTaskWithAssignees(req.params.id)[0], actions });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.get('/api/dev/tasks/:id/comments', requireDeveloper, (req, res) => {
  const task = db.prepare('SELECT id FROM dev_tasks WHERE id = ?').get(req.params.id);
  if (!task) return res.status(404).json({ error: 'Uppgiften hittades inte' });
  const comments = db.prepare(`
    SELECT dev_task_comments.*, users.username, users.global_name, users.avatar, users.discord_id
    FROM dev_task_comments
    JOIN users ON users.id = dev_task_comments.user_id
    WHERE dev_task_comments.task_id = ?
    ORDER BY dev_task_comments.created_at ASC, dev_task_comments.id ASC
  `).all(req.params.id);
  res.json({ comments });
});

app.post(
  '/api/dev/tasks/:id/comments',
  requireDeveloper,
  actorRateLimit({ windowMs: 10 * 60_000, max: 60, prefix: 'dev-task-comment' }),
  (req, res) => {
    const task = db.prepare('SELECT id FROM dev_tasks WHERE id = ?').get(req.params.id);
    if (!task) return res.status(404).json({ error: 'Uppgiften hittades inte' });
    const body = String(req.body.body || '').trim();
    if (!body || body.length > 5000) {
      return res.status(400).json({ error: 'Kommentaren måste innehålla 1–5000 tecken.' });
    }
    const result = db.prepare(`
      INSERT INTO dev_task_comments (task_id, user_id, body)
      VALUES (?, ?, ?)
    `).run(req.params.id, req.currentUser.id, body);
    db.prepare('UPDATE dev_tasks SET updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(req.params.id);
    res.status(201).json({ ok: true, id: Number(result.lastInsertRowid) });
  }
);

app.post('/api/dev/tasks/:id/move', requireDeveloper, (req, res) => {
  const task = db.prepare('SELECT * FROM dev_tasks WHERE id = ?').get(req.params.id);
  if (!task) return res.status(404).json({ error: 'Uppgiften hittades inte' });

  const status = String(req.body.status || '');
  const validStatuses = ['todo', 'development', 'testing', 'done'];
  if (!validStatuses.includes(status)) return res.status(400).json({ error: 'Ogiltig status' });

  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM dev_tasks WHERE status = ?').get(status).max_order;
  db.prepare('UPDATE dev_tasks SET status = ?, sort_order = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(status, Number(maxOrder) + 1, req.params.id);

  res.json({ ok: true });
});



app.delete('/api/dev/tasks/:id', requireDeveloper, (req, res) => {
  const task = db.prepare('SELECT * FROM dev_tasks WHERE id = ?').get(req.params.id);
  if (!task) return res.status(404).json({ error: 'Uppgiften hittades inte' });
  db.prepare('DELETE FROM dev_task_comments WHERE task_id = ?').run(req.params.id);
  db.prepare('DELETE FROM dev_task_assignees WHERE task_id = ?').run(req.params.id);
  db.prepare('DELETE FROM dev_tasks WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});



app.get('/api/dev/changelog', requireDeveloper, (req, res) => {
  const entries = db.prepare(`
    SELECT dev_changelogs.*, users.username, users.global_name
    FROM dev_changelogs
    LEFT JOIN users ON users.id = dev_changelogs.created_by
    ORDER BY dev_changelogs.created_at DESC
  `).all();
  res.json({ entries });
});

app.post('/api/dev/changelog', requireDeveloper, (req, res) => {
  const { title, version = '', body, is_public = false } = req.body;
  if (!title || !body) return res.status(400).json({ error: 'Titel och text krävs' });
  const result = db.prepare(`
    INSERT INTO dev_changelogs (version, title, body, is_public, created_by)
    VALUES (?, ?, ?, ?, ?)
  `).run(String(version || '').trim(), String(title).trim(), String(body).trim(), toIntBool(is_public), req.currentUser.id);
  res.json({ ok: true, id: result.lastInsertRowid });
});

app.put('/api/dev/changelog/:id', requireDeveloper, (req, res) => {
  const entry = db.prepare('SELECT * FROM dev_changelogs WHERE id = ?').get(req.params.id);
  if (!entry) return res.status(404).json({ error: 'Ändringsloggen hittades inte' });
  const { title, version = '', body, is_public = false } = req.body;
  if (!title || !body) return res.status(400).json({ error: 'Titel och text krävs' });
  db.prepare(`
    UPDATE dev_changelogs
    SET version = ?, title = ?, body = ?, is_public = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(String(version || '').trim(), String(title).trim(), String(body).trim(), toIntBool(is_public), req.params.id);
  res.json({ ok: true });
});

app.delete('/api/dev/changelog/:id', requireDeveloper, (req, res) => {
  db.prepare('DELETE FROM dev_changelogs WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.get('/api/dev/notes', requireDeveloper, (req, res) => {
  const notes = db.prepare(`
    SELECT dev_notes.*, users.username, users.global_name
    FROM dev_notes
    LEFT JOIN users ON users.id = dev_notes.created_by
    ORDER BY dev_notes.pinned DESC, dev_notes.updated_at DESC
  `).all();
  res.json({ notes });
});

app.post('/api/dev/notes', requireDeveloper, (req, res) => {
  const { title, body, pinned = false } = req.body;
  if (!title || !body) return res.status(400).json({ error: 'Titel och text krävs' });
  const result = db.prepare(`
    INSERT INTO dev_notes (title, body, pinned, created_by)
    VALUES (?, ?, ?, ?)
  `).run(String(title).trim(), String(body).trim(), toIntBool(pinned), req.currentUser.id);
  res.json({ ok: true, id: result.lastInsertRowid });
});

app.put('/api/dev/notes/:id', requireDeveloper, (req, res) => {
  const note = db.prepare('SELECT * FROM dev_notes WHERE id = ?').get(req.params.id);
  if (!note) return res.status(404).json({ error: 'Anteckning hittades inte' });
  const { title, body, pinned = false } = req.body;
  if (!title || !body) return res.status(400).json({ error: 'Titel och text krävs' });
  db.prepare(`
    UPDATE dev_notes
    SET title = ?, body = ?, pinned = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(String(title).trim(), String(body).trim(), toIntBool(pinned), req.params.id);
  res.json({ ok: true });
});

app.delete('/api/dev/notes/:id', requireDeveloper, (req, res) => {
  db.prepare('DELETE FROM dev_notes WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.get('/api/admin/applications', requireAdmin, (req, res) => {
  const applications = db.prepare(`
    SELECT applications.*, users.username, users.global_name, users.discord_id, users.avatar
    FROM applications
    JOIN users ON users.id = applications.user_id
    WHERE applications.status = 'pending'
    ORDER BY applications.created_at DESC
  `).all();
  res.json({ applications });
});

app.get('/api/staff/application-history', requireStaff, (req, res) => {
  const query = String(req.query.q || '').trim().slice(0, 100);
  const like = `%${query.replace(/[%_]/g, '\\$&')}%`;
  const applications = db.prepare(`
    SELECT applications.*,
      applicant.username,
      applicant.global_name,
      applicant.discord_id,
      applicant.avatar,
      reviewer.username AS reviewer_username,
      reviewer.global_name AS reviewer_global_name
    FROM applications
    JOIN users AS applicant ON applicant.id = applications.user_id
    LEFT JOIN users AS reviewer ON reviewer.id = applications.reviewed_by
    WHERE ? = ''
       OR applicant.discord_id LIKE ? ESCAPE '\\'
       OR applicant.username LIKE ? ESCAPE '\\'
       OR applicant.global_name LIKE ? ESCAPE '\\'
       OR applications.character_name LIKE ? ESCAPE '\\'
    ORDER BY applications.created_at DESC
    LIMIT 500
  `).all(query, like, like, like, like);
  res.json({ applications });
});

app.post('/api/admin/applications/:id/review', requireAdmin, async (req, res) => {
  const status = ['accepted', 'denied'].includes(req.body.status) ? req.body.status : null;
  if (!status) return res.status(400).json({ error: 'Ogiltig status' });
  const adminNote = String(req.body.adminNote || '').trim();
  if (adminNote.length > 2000) return res.status(400).json({ error: 'Administratörskommentaren får vara högst 2000 tecken' });

  const application = db.prepare(`
    SELECT applications.*, users.discord_id, users.roles_json
    FROM applications
    JOIN users ON users.id = applications.user_id
    WHERE applications.id = ?
  `).get(req.params.id);
  if (!application) return res.status(404).json({ error: 'Ansökan hittades inte' });
  if (application.status !== 'pending') {
    return res.status(409).json({
      error: 'Ansökan är redan granskad. Ett fattat beslut kan inte ändras.'
    });
  }

  let changedRoleId = '';
  try {
    if (status === 'accepted') changedRoleId = await setDiscordWhitelistRole(application.discord_id, true);
    if (status === 'denied' && whitelistRoleId()) {
      changedRoleId = await setDiscordWhitelistRole(application.discord_id, false);
    }
  } catch (error) {
    void sendSystemAlert(
      'warning',
      'Discord-roll kunde inte uppdateras',
      `Whitelistansökan #${req.params.id} ändrades inte.\nFel: ${String(error.message || error).slice(0, 1000)}`
    );
    return res.status(502).json({
      error: `Ansökan ändrades inte eftersom Discord-rollen inte kunde uppdateras: ${error.message}`
    });
  }

  const review = db.transaction(() => {
    db.prepare(`
      UPDATE applications
      SET status = ?, admin_note = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(status, adminNote, req.currentUser.id, application.id);

    if (status === 'accepted') {
      const roles = [...new Set([...safeJson(application.roles_json, []), changedRoleId].filter(Boolean))];
      db.prepare(`
        UPDATE users SET whitelisted = 1, roles_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
      `).run(JSON.stringify(roles), application.user_id);
    }
    if (status === 'denied') {
      const roles = safeJson(application.roles_json, []).filter((role) => role !== changedRoleId);
      db.prepare(`
        UPDATE users SET whitelisted = 0, roles_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
      `).run(JSON.stringify(roles), application.user_id);
    }
  });

  review();
  let dmSent = false;
  let dmError = '';
  if (status === 'accepted') {
    try {
      await sendWhitelistAcceptedDm(application.discord_id, application.character_name);
      dmSent = true;
    } catch (error) {
      dmError = error.message;
      console.warn(`Whitelist approved for ${application.discord_id}, but DM failed:`, error.message);
      void sendSystemAlert(
        'warning',
        'Discord-DM misslyckades',
        `Godkännandet för ${application.discord_id} lyckades, men användaren kunde inte få ett DM.\nFel: ${String(error.message || error).slice(0, 1000)}`
      );
    }
  }
  if (status === 'denied') {
    try {
      await sendWhitelistDeniedDm(application.discord_id, application.character_name, adminNote);
      dmSent = true;
    } catch (error) {
      dmError = error.message;
      console.warn(`Whitelist denied for ${application.discord_id}, but DM failed:`, error.message);
      void sendSystemAlert(
        'warning',
        'Discord-DM misslyckades',
        `Avslaget för ${application.discord_id} sparades, men användaren kunde inte få ett DM.\nFel: ${String(error.message || error).slice(0, 1000)}`
      );
    }
  }
  res.json({ ok: true, dmSent, dmError });
});

app.get('/api/dev/backups', requireDeveloper, (_req, res) => {
  const backups = db.prepare(`
    SELECT database_backups.*,
      creator.global_name AS creator_name,
      restorer.global_name AS restorer_name
    FROM database_backups
    LEFT JOIN users AS creator ON creator.id = database_backups.created_by
    LEFT JOIN users AS restorer ON restorer.id = database_backups.restored_by
    ORDER BY database_backups.created_at DESC, database_backups.id DESC
    LIMIT 100
  `).all().map((item) => ({
    ...item,
    available: fs.existsSync(path.join(databaseBackupDir, item.filename))
  }));
  res.json({
    backups,
    intervalHours: automaticBackupHours,
    drillIntervalHours: restoreDrillHours,
    retention: Math.max(3, Math.min(100, Number(process.env.DATABASE_BACKUP_RETENTION || 20)))
  });
});

app.post(
  '/api/dev/backups',
  requireDeveloper,
  actorRateLimit({ windowMs: 60 * 60_000, max: 10, prefix: 'create-backup' }),
  async (req, res) => {
    try {
      const item = await createDatabaseBackup('manual', req.currentUser.id);
      res.status(201).json({ backup: item });
    } catch (error) {
      console.error('Manual database backup failed:', error);
      void sendSystemAlert(
        'critical',
        'Manuell databasbackup misslyckades',
        `Backup begärd av ${req.currentUser.global_name || req.currentUser.username || 'okänd användare'} misslyckades.\nFel: ${String(error.message || error).slice(0, 1000)}`
      );
      res.status(500).json({ error: 'Backupen kunde inte skapas' });
    }
  }
);

app.post(
  '/api/dev/backups/:id/test-restore',
  requireDeveloper,
  actorRateLimit({ windowMs: 60 * 60_000, max: 10, prefix: 'test-restore-backup' }),
  (req, res) => {
    const item = db.prepare('SELECT * FROM database_backups WHERE id = ?').get(req.params.id);
    if (!item || item.status !== 'ready') return res.status(404).json({ error: 'Backupen hittades inte' });
    try {
      res.json(runBackupRestoreDrill(item.id, item.filename));
    } catch (error) {
      void sendSystemAlert(
        'critical',
        'Manuell provåterställning misslyckades',
        `Backup #${item.id} kunde inte provåterställas.\nStartad av: ${req.currentUser.global_name || req.currentUser.username || 'okänd användare'}\nFel: ${String(error.message || error).slice(0, 1000)}`
      );
      res.status(500).json({ error: `Provåterställningen misslyckades: ${error.message}` });
    }
  }
);

app.post(
  '/api/dev/backups/:id/restore',
  requireDeveloper,
  actorRateLimit({ windowMs: 60 * 60_000, max: 2, prefix: 'restore-backup' }),
  requireSensitiveConfirmation('restore-backup', (req) => req.params.id),
  async (req, res) => {
    const item = db.prepare('SELECT * FROM database_backups WHERE id = ?').get(req.params.id);
    if (!item || item.status !== 'ready') return res.status(404).json({ error: 'Backupen hittades inte' });
    try {
      await createDatabaseBackup('pre-restore', req.currentUser.id);
      restoreDatabaseBackup(item.filename);
      db.prepare(`
        UPDATE database_backups
        SET restored_at = CURRENT_TIMESTAMP, restored_by = ?
        WHERE id = ?
      `).run(req.currentUser.id, item.id);
      res.json({ ok: true });
    } catch (error) {
      console.error('Database restore failed:', error);
      void sendSystemAlert(
        'critical',
        'Databasåterställning misslyckades',
        `Återställning av backup #${req.params.id} misslyckades.\nStartad av: ${req.currentUser.global_name || req.currentUser.username || 'okänd användare'}\nFel: ${String(error.message || error).slice(0, 1000)}`
      );
      res.status(500).json({ error: `Återställningen misslyckades: ${error.message}` });
    }
  }
);

app.get('/api/admin/pages', requireAdmin, (req, res) => {
  const pages = db.prepare('SELECT slug, title, content, updated_at FROM content_pages ORDER BY title').all();
  res.json({ pages });
});

app.put('/api/admin/pages/:slug', requireAdmin, (req, res) => {
  const { title, content } = req.body;
  if (!title || !content) return res.status(400).json({ error: 'Titel och innehåll krävs' });
  const sanitizedContent = sanitizeContentHtml(content);
  if (!sanitizedContent.trim()) return res.status(400).json({ error: 'Innehållet blev tomt efter säkerhetskontrollen' });
  db.prepare(`
    INSERT INTO content_pages (slug, title, content, updated_by)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(slug) DO UPDATE SET
      title = excluded.title,
      content = excluded.content,
      updated_by = excluded.updated_by,
      updated_at = CURRENT_TIMESTAMP
  `).run(req.params.slug, String(title).trim().slice(0, 200), sanitizedContent, req.currentUser.id);
  res.json({ ok: true });
});

app.get('/api/admin/announcements', requireAdmin, (req, res) => {
  const announcements = db.prepare('SELECT * FROM announcements ORDER BY created_at DESC').all();
  res.json({ announcements });
});

app.post(
  '/api/admin/announcements',
  requireAdmin,
  actorRateLimit({ windowMs: 10 * 60_000, max: 5, prefix: 'save-announcement' }),
  async (req, res) => {
  const title = String(req.body.title || '').trim();
  const body = String(req.body.body || '').trim();
  const kind = String(req.body.kind || 'update');
  if (!['update', 'announcement'].includes(kind)) {
    return res.status(400).json({ error: 'Ogiltig annonseringstyp' });
  }
  if (!title || title.length > 256 || !body || body.length > 4000) {
    return res.status(400).json({ error: 'Titel på högst 256 tecken och text på högst 4000 tecken krävs' });
  }
  let imageUrl;
  try {
    imageUrl = saveAnnouncementImage(req.body.image);
  } catch (error) {
    return res.status(error.statusCode || 400).json({ error: error.message });
  }
  const published = req.body.isPublished === undefined ? 1 : toIntBool(req.body.isPublished);
  const result = db.prepare(`
    INSERT INTO announcements (kind, title, body, image_url, author_id, is_published) VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    kind,
    title,
    body,
    imageUrl,
    req.currentUser.id,
    published
  );
  const discord = published
    ? await sendPortalAnnouncement({
      kind,
      title,
      body,
      imageUrl,
      authorName: req.currentUser.global_name || req.currentUser.username || 'Legacy Staff'
    })
    : { sent: false, skipped: true };
  res.json({ ok: true, id: result.lastInsertRowid, discord });
});

app.put(
  '/api/admin/announcements/:id',
  requireAdmin,
  actorRateLimit({ windowMs: 10 * 60_000, max: 5, prefix: 'save-announcement' }),
  async (req, res) => {
  const title = String(req.body.title || '').trim();
  const body = String(req.body.body || '').trim();
  const { isPublished } = req.body;
  const kind = String(req.body.kind || 'update');
  if (!['update', 'announcement'].includes(kind)) {
    return res.status(400).json({ error: 'Ogiltig annonseringstyp' });
  }
  if (!title || title.length > 256 || !body || body.length > 4000) {
    return res.status(400).json({ error: 'Titel på högst 256 tecken och text på högst 4000 tecken krävs' });
  }
  const existing = db.prepare('SELECT * FROM announcements WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Annonseringen hittades inte' });
  let imageUrl = existing.image_url || '';
  if (req.body.image !== undefined && req.body.image !== imageUrl) {
    try {
      imageUrl = saveAnnouncementImage(req.body.image);
    } catch (error) {
      return res.status(error.statusCode || 400).json({ error: error.message });
    }
  }
  const published = toIntBool(isPublished);
  db.prepare(`
    UPDATE announcements
    SET kind = ?, title = ?, body = ?, image_url = ?, is_published = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(kind, title, body, imageUrl, published, req.params.id);
  if (imageUrl !== existing.image_url) deleteAnnouncementImage(existing.image_url);
  const discord = published && !existing.is_published
    ? await sendPortalAnnouncement({
      kind,
      title,
      body,
      imageUrl,
      authorName: req.currentUser.global_name || req.currentUser.username || 'Legacy Staff'
    })
    : { sent: false, skipped: true };
  res.json({ ok: true, discord });
});

app.delete(
  '/api/admin/announcements/:id',
  requireAdmin,
  actorRateLimit({ windowMs: 10 * 60_000, max: 15, prefix: 'delete-announcement' }),
  requireSensitiveConfirmation('delete-announcement', (req) => req.params.id),
  (req, res) => {
  const existing = db.prepare('SELECT image_url FROM announcements WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Uppdateringen hittades inte' });
  db.prepare('DELETE FROM announcements WHERE id = ?').run(req.params.id);
  deleteAnnouncementImage(existing?.image_url);
  res.json({ ok: true });
});

let serverStatusCache = { expiresAt: 0, value: null };

async function fetchServerStatus() {
  if (serverStatusCache.value && serverStatusCache.expiresAt > Date.now()) {
    return serverStatusCache.value;
  }
  const url = process.env.SERVER_STATUS_URL;
  if (!url) return { online: false, players: 0, maxPlayers: Number(process.env.SERVER_MAX_PLAYERS || 0) };
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (!response.ok) throw new Error(`Status ${response.status}`);
    const data = await response.json();
    const value = {
      online: true,
      players: Number(data.clients || data.players || 0),
      maxPlayers: Number(data.sv_maxclients || process.env.SERVER_MAX_PLAYERS || 0),
      hostname: data.hostname || 'Legacy Roleplay'
    };
    serverStatusCache = { value, expiresAt: Date.now() + 10_000 };
    return value;
  } catch {
    const value = { online: false, players: 0, maxPlayers: Number(process.env.SERVER_MAX_PLAYERS || 0) };
    serverStatusCache = { value, expiresAt: Date.now() + 5_000 };
    return value;
  }
}

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API-routen hittades inte' });
});

const distPath = path.join(__dirname, '..', 'dist');
const mapTilesPath = path.join(__dirname, '..', 'map-tiles');
app.use('/map-tiles', express.static(mapTilesPath, {
  immutable: true,
  maxAge: '30d',
  fallthrough: true
}));
app.use('/assets', express.static(path.join(distPath, 'assets'), {
  immutable: true,
  maxAge: '1y'
}));
app.use(express.static(distPath, {
  index: false,
  maxAge: '1h'
}));

// React SPA fallback.
// Express 5 does not support app.get('*') anymore because path-to-regexp
// requires named wildcard parameters. A RegExp route works in Express 4 and 5.
app.get(/^\/(?!api|auth|map-tiles).*/, (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.sendFile(path.join(distPath, 'index.html'), (err) => {
    if (err) res.status(404).send('Kör npm run build först eller använd npm run dev.');
  });
});

app.use((error, req, res, next) => {
  if (error?.type === 'entity.too.large' || error?.status === 413) {
    return res.status(413).json({ error: 'Begäran är för stor.' });
  }
  if (error instanceof SyntaxError && error?.status === 400 && Object.hasOwn(error, 'body')) {
    return res.status(400).json({ error: 'JSON-innehållet är ogiltigt.' });
  }
  console.error(`Oväntat serverfel för ${req.method} ${req.path}:`, error);
  Sentry.captureException(error, {
    tags: { method: req.method, route: req.path },
    user: req.session?.userId ? { id: String(req.session.userId) } : undefined
  });
  if (res.headersSent) return next(error);
  if (req.path.startsWith('/api/')) {
    return res.status(500).json({ error: 'Ett internt serverfel inträffade' });
  }
  return res.status(500).send('Ett internt serverfel inträffade');
});

app.listen(PORT, () => {
  console.log(`Legacy Portal V4 running on ${BASE_URL}`);
  console.log(`Discord callback URL: ${CALLBACK_URL}`);
  startLegacyBotHealthMonitor();
  if (giteaConfigured() && GITEA_WEBHOOK_URL) {
    ensureGiteaWebhook()
      .then((result) => {
        if (result.ok) console.log(`Gitea webhook ${result.created ? 'created' : 'verified'} for ${GITEA_OWNER}/${GITEA_REPO}`);
      })
      .catch((error) => console.warn('Gitea webhook setup failed:', error.message));
  }
});

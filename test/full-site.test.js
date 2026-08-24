import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const port = 3187;
const origin = `http://127.0.0.1:${port}`;
const secret = 'integration-test-secret-at-least-32-characters';
const databasePath = path.join(os.tmpdir(), `legacy-portal-${randomUUID()}.db`);
const evidencePath = path.join(os.tmpdir(), `legacy-portal-evidence-${randomUUID()}`);
const announcementMediaPath = path.join(os.tmpdir(), `legacy-portal-announcements-${randomUUID()}`);
const databaseBackupPath = path.join(os.tmpdir(), `legacy-portal-backups-${randomUUID()}`);
const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZQmcAAAAASUVORK5CYII=';
let server;
let discordServer;
const discordBanRequests = [];
const queueWebhookRequests = [];
const discordRoleRequests = [];
const discordDmRequests = [];
const portalEmbedRequests = [];
let twoFactorRecoveryCodes = [];

function openDatabase(filename) {
  const database = new DatabaseSync(filename);
  database.exec('PRAGMA busy_timeout = 5000');
  return database;
}

function totpCode(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const normalized = secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const character of normalized) bits += alphabet.indexOf(character).toString(2).padStart(5, '0');
  const bytes = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) {
    bytes.push(Number.parseInt(bits.slice(index, index + 8), 2));
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac('sha1', Buffer.from(bytes)).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = ((digest[offset] & 0x7f) << 24)
    | ((digest[offset + 1] & 0xff) << 16)
    | ((digest[offset + 2] & 0xff) << 8)
    | (digest[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

const discordMembers = [
  {
    nick: 'Integration Admin',
    roles: ['admin-test', 'staff-test', 'dev-test', 'whitelist-test'],
    user: { id: 'integration-user', username: 'integration', global_name: 'Integration Admin', avatar: null, bot: false }
  },
  {
    nick: 'Offline Developer',
    roles: ['dev-test'],
    user: { id: 'offline-developer', username: 'offline_dev', global_name: 'Offline Developer', avatar: null, bot: false }
  },
  {
    nick: 'Offline Staff',
    roles: ['staff-test'],
    user: { id: 'offline-staff', username: 'offline_staff', global_name: 'Offline Staff', avatar: null, bot: false }
  },
  {
    nick: 'Offline Player',
    roles: ['whitelist-test'],
    user: { id: 'offline-player', username: 'offline_player', global_name: 'Offline Player', avatar: null, bot: false }
  },
  {
    nick: 'Regular Player',
    roles: ['whitelist-test'],
    user: { id: 'regular-user', username: 'regular', global_name: 'Regular Player', avatar: null, bot: false }
  }
];

function signedSessionCookie(sid) {
  const digest = createHmac('sha256', secret)
    .update(sid)
    .digest('base64')
    .replace(/=+$/, '');
  return `connect.sid=${encodeURIComponent(`s:${sid}.${digest}`)}`;
}

async function waitForServer() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`${origin}/api/me`);
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Testservern startade inte');
}

async function request(route, cookie, options = {}) {
  const response = await fetch(`${origin}${route}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(options.headers || {})
    }
  });
  let body = null;
  try {
    body = await response.json();
  } catch {}
  return { response, body };
}

async function sensitiveConfirmation(cookie, action, targetId) {
  const needsTwoFactor = action === 'discord-ban' || action === 'ip-ban';
  const result = await request('/api/staff/action-confirmations', cookie, {
    method: 'POST',
    body: JSON.stringify({
      action,
      targetId: String(targetId),
      ...(needsTwoFactor ? { twoFactorCode: twoFactorRecoveryCodes.shift() } : {})
    })
  });
  assert.equal(result.response.status, 200);
  assert.ok(result.body.token);
  return result.body.token;
}

test.before(async () => {
  discordServer = createServer((req, res) => {
    if (req.headers['x-legacy-bot-secret'] === 'bot-api-test-secret') {
      const memberMatch = req.method === 'GET' && req.url?.match(/^\/guild\/members\/(.+)$/);
      if (memberMatch) {
        const member = discordMembers.find((entry) => entry.user.id === memberMatch[1]);
        res.writeHead(member ? 200 : 404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(member
          ? { member: { id: member.user.id, roles: member.roles } }
          : { error: 'Medlemmen hittades inte' }));
        return;
      }
      if (req.method === 'GET' && req.url === '/guild/members') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ members: discordMembers }));
        return;
      }
      if (req.method === 'POST' && req.url?.startsWith('/actions/')) {
        let body = '';
        req.on('data', (chunk) => { body += chunk; });
        req.on('end', () => {
          const payload = JSON.parse(body);
          if (req.url === '/actions/whitelist') {
            discordRoleRequests.push({
              method: payload.enabled ? 'PUT' : 'DELETE',
              url: `/guilds/test-guild/members/${payload.discordId}/roles/${payload.roleId}`
            });
          }
          if (req.url === '/actions/dm') {
            discordDmRequests.push({ type: 'channel', payload: { recipient_id: payload.discordId } });
            discordDmRequests.push({
              type: 'message',
              url: `/channels/dm-${payload.discordId}/messages`,
              payload: { content: payload.content, allowed_mentions: { parse: [] } }
            });
          }
          if (req.url === '/actions/ban') {
            discordBanRequests.push({
              url: `/guilds/test-guild/bans/${payload.discordId}`,
              reason: payload.reason,
              body: JSON.stringify({ delete_message_seconds: payload.deleteMessageSeconds })
            });
          }
          if (req.url === '/actions/portal-announcement') {
            portalEmbedRequests.push(payload);
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            ok: true,
            ...(req.url === '/actions/portal-announcement'
              ? { channelId: payload.channelId, messageId: `message-${portalEmbedRequests.length}` }
              : {})
          }));
        });
        return;
      }
    }
    if (req.method === 'POST' && req.url === '/users/@me/channels') {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        const payload = JSON.parse(body);
        discordDmRequests.push({ type: 'channel', payload });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ id: `dm-${payload.recipient_id}` }));
      });
      return;
    }
    if (req.method === 'POST' && req.url?.startsWith('/channels/dm-') && req.url.endsWith('/messages')) {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        discordDmRequests.push({ type: 'message', url: req.url, payload: JSON.parse(body) });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ id: 'dm-message' }));
      });
      return;
    }
    if (req.method === 'POST' && req.url === '/queue-webhook') {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        queueWebhookRequests.push(JSON.parse(body));
        res.writeHead(204);
        res.end();
      });
      return;
    }
    if (req.method === 'PUT' && req.url?.startsWith('/guilds/test-guild/bans/')) {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        discordBanRequests.push({
          url: req.url,
          reason: req.headers['x-audit-log-reason'],
          body
        });
        res.writeHead(204);
        res.end();
      });
      return;
    }
    if (
      ['PUT', 'DELETE'].includes(req.method || '')
      && req.url?.startsWith('/guilds/test-guild/members/')
      && req.url?.includes('/roles/')
    ) {
      discordRoleRequests.push({
        method: req.method,
        url: req.url,
        reason: req.headers['x-audit-log-reason']
      });
      res.writeHead(204);
      res.end();
      return;
    }
    if (req.url?.startsWith('/guilds/test-guild/members?')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(discordMembers));
      return;
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end('{}');
  });
  await new Promise((resolve) => discordServer.listen(3188, '127.0.0.1', resolve));

  server = spawn(process.execPath, ['server/index.js'], {
    cwd: path.resolve('.'),
    env: {
      ...process.env,
      PORT: String(port),
      BASE_URL: origin,
      CLIENT_ORIGIN: origin,
      DATABASE_PATH: databasePath,
      MODERATION_EVIDENCE_DIR: evidencePath,
      ANNOUNCEMENT_MEDIA_DIR: announcementMediaPath,
      DATABASE_BACKUP_DIR: databaseBackupPath,
      DATABASE_BACKUP_INTERVAL_HOURS: '0',
      SESSION_SECRET: secret,
      OWNER_ROLE_IDS: '',
      ADMIN_ROLE_IDS: 'admin-test',
      STAFF_ROLE_IDS: 'staff-test',
      DEV_ROLE_IDS: 'dev-test',
      WHITELIST_ROLE_ID: '',
      WHITELIST_ROLE_IDS: 'whitelist-test',
      SERVER_STATUS_URL: '',
      DISCORD_BUG_TICKET_WEBHOOK_URL: '',
      DISCORD_STAFF_TICKET_WEBHOOK_URL: '',
      QUEUE_SHARED_SECRET: 'queue-integration-secret',
      QUEUE_REQUIRE_SERVER_ONLINE: 'false',
      QUEUE_MAX_READY: '2',
      QUEUE_ALLOW_SHARED_IP: 'false',
      DISCORD_QUEUE_ALERT_WEBHOOK_URL: 'http://127.0.0.1:3188/queue-webhook',
      FIVEM_CONNECT_URL: 'fivem://connect/test',
      DISCORD_API_BASE_URL: 'http://127.0.0.1:3188',
      LEGACY_BOT_API_URL: 'http://127.0.0.1:3188',
      LEGACY_BOT_API_SECRET: 'bot-api-test-secret',
      DISCORD_BOT_TOKEN: 'test-bot-token',
      DISCORD_GUILD_ID: 'test-guild',
      FIVEM_REPORT_SHARED_SECRET: 'report-integration-secret'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  await waitForServer();
});

test.after(() => {
  server?.kill();
  discordServer?.close();
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      fs.rmSync(`${databasePath}${suffix}`, { force: true });
    } catch {}
  }
  try {
    fs.rmSync(evidencePath, { recursive: true, force: true });
  } catch {}
  try {
    fs.rmSync(announcementMediaPath, { recursive: true, force: true });
  } catch {}
  try {
    fs.rmSync(databaseBackupPath, { recursive: true, force: true });
  } catch {}
});

test('protected routes return 401 without a session', async () => {
  for (const route of [
    '/api/tickets',
    '/api/staff/stats',
    '/api/staff/reports',
    '/api/dev/live-players',
    '/api/staff/search?q=test',
    '/api/staff/appeals',
    '/api/staff/application-history',
    '/api/staff/warnings',
    '/api/staff/bans',
    '/api/staff/notes',
    '/api/dev/tickets',
    '/api/dev/sessions',
    '/api/appeals',
    '/api/admin/applications'
  ]) {
    const { response } = await request(route);
    assert.equal(response.status, 401, route);
  }
  const malformedJson = await request('/api/applications', null, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: '{broken'
  });
  assert.equal(malformedJson.response.status, 400);
  assert.equal(malformedJson.body.error, 'JSON-innehållet är ogiltigt.');
});

test('admin/staff/dev ticket and moderation flows work end-to-end', async () => {
  const database = openDatabase(databasePath);
  const userResult = database.prepare(`
    INSERT INTO users (discord_id, username, global_name, roles_json, whitelisted)
    VALUES (?, ?, ?, ?, 1)
  `).run('integration-user', 'integration', 'Integration Admin', JSON.stringify([
    'admin-test',
    'staff-test',
    'dev-test',
    'whitelist-test'
  ]));
  const userId = Number(userResult.lastInsertRowid);
  const regularUserResult = database.prepare(`
    INSERT INTO users (discord_id, username, global_name, roles_json, whitelisted)
    VALUES (?, ?, ?, ?, 1)
  `).run('regular-user', 'regular', 'Regular Player', JSON.stringify(['whitelist-test']));
  const regularUserId = Number(regularUserResult.lastInsertRowid);
  const applicationResult = database.prepare(`
    INSERT INTO applications (user_id, character_name, why_join, character_story)
    VALUES (?, ?, ?, ?)
  `).run(userId, 'Testkaraktär', 'Integrationstest', 'Testberättelse');
  const applicationId = Number(applicationResult.lastInsertRowid);
  const sid = `integration-${randomUUID()}`;
  const maxAge = 60 * 60 * 1000;
  database.prepare('INSERT INTO sessions (sid, sess, expired_at) VALUES (?, ?, ?)').run(
    sid,
    JSON.stringify({
      cookie: {
        originalMaxAge: maxAge,
        expires: new Date(Date.now() + maxAge).toISOString(),
        secure: false,
        httpOnly: true,
        path: '/',
        sameSite: 'lax'
      },
      userId
    }),
    Date.now() + maxAge
  );
  const regularSid = `regular-${randomUUID()}`;
  database.prepare('INSERT INTO sessions (sid, sess, expired_at) VALUES (?, ?, ?)').run(
    regularSid,
    JSON.stringify({
      cookie: {
        originalMaxAge: maxAge,
        expires: new Date(Date.now() + maxAge).toISOString(),
        secure: false,
        httpOnly: true,
        path: '/',
        sameSite: 'lax'
      },
      userId: regularUserId
    }),
    Date.now() + maxAge
  );
  database.close();
  const cookie = signedSessionCookie(sid);
  const regularCookie = signedSessionCookie(regularSid);

  const twoFactorSetup = await request('/api/admin/two-factor/setup', cookie, {
    method: 'POST',
    body: '{}'
  });
  assert.equal(twoFactorSetup.response.status, 200);
  const twoFactorEnabled = await request('/api/admin/two-factor/enable', cookie, {
    method: 'POST',
    body: JSON.stringify({ code: totpCode(twoFactorSetup.body.secret) })
  });
  assert.equal(twoFactorEnabled.response.status, 200);
  twoFactorRecoveryCodes = twoFactorEnabled.body.recoveryCodes;
  assert.equal(twoFactorRecoveryCodes.length, 8);

  const me = await request('/api/me', cookie);
  assert.equal(me.response.status, 200);
  assert.equal(me.response.headers.get('x-frame-options'), 'DENY');
  assert.match(me.response.headers.get('content-security-policy') || '', /script-src 'self'/);
  assert.equal(me.body.user.canAccessAdmin, true);
  assert.equal(me.body.user.canAccessDev, true);
  assert.equal(me.body.user.canManageTickets, true);
  const health = await request('/api/health');
  assert.equal(health.response.status, 200);
  assert.equal(health.body.web, true);
  assert.equal(health.body.database, true);
  assert.equal(typeof health.body.fivem.online, 'boolean');

  const regularSessionsDenied = await request('/api/dev/sessions', regularCookie);
  assert.equal(regularSessionsDenied.response.status, 403);
  const extraSid = `extra-admin-${randomUUID()}`;
  const sessionDatabase = openDatabase(databasePath);
  sessionDatabase.prepare('INSERT INTO sessions (sid, sess, expired_at) VALUES (?, ?, ?)').run(
    extraSid,
    JSON.stringify({
      cookie: {
        originalMaxAge: maxAge,
        expires: new Date(Date.now() + maxAge).toISOString(),
        secure: false,
        httpOnly: true,
        path: '/',
        sameSite: 'lax'
      },
      userId
    }),
    Date.now() + maxAge
  );
  sessionDatabase.close();
  const devSessions = await request('/api/dev/sessions', cookie);
  assert.equal(devSessions.response.status, 200);
  const extraSession = devSessions.body.sessions.find(
    (item) => item.userId === userId && item.current === false
  );
  assert.ok(extraSession?.key);
  const revokedSession = await request(`/api/dev/sessions/${extraSession.key}`, cookie, { method: 'DELETE' });
  assert.equal(revokedSession.response.status, 200);
  const revokedSessionDatabase = openDatabase(databasePath);
  assert.equal(revokedSessionDatabase.prepare('SELECT COUNT(*) AS count FROM sessions WHERE sid = ?').get(extraSid).count, 0);
  revokedSessionDatabase.close();

  const manualBackup = await request('/api/dev/backups', cookie, {
    method: 'POST',
    body: '{}'
  });
  assert.equal(manualBackup.response.status, 201);
  const restoreDrill = await request(`/api/dev/backups/${manualBackup.body.backup.id}/test-restore`, cookie, {
    method: 'POST',
    body: '{}'
  });
  assert.equal(restoreDrill.response.status, 200);
  assert.equal(restoreDrill.body.ok, true);
  assert.ok(restoreDrill.body.tableCount > 0);

  const rejectedReport = await request('/api/internal/reports', null, {
    method: 'POST',
    headers: { 'X-Report-Secret': 'wrong-secret' },
    body: JSON.stringify({
      reporterDiscordId: 'offline-player',
      reporterName: 'Offline Player',
      playerSource: 42,
      message: 'Jag behöver hjälp ingame'
    })
  });
  assert.equal(rejectedReport.response.status, 401);

  const createdReport = await request('/api/internal/reports', null, {
    method: 'POST',
    headers: { 'X-Report-Secret': 'report-integration-secret' },
    body: JSON.stringify({
      reporterDiscordId: 'offline-player',
      reporterName: 'Offline Player',
      playerSource: 42,
      message: 'Jag behöver hjälp ingame'
    })
  });
  assert.equal(createdReport.response.status, 200);
  const reportId = Number(createdReport.body.id);
  const webReports = await request('/api/staff/reports', cookie);
  assert.equal(webReports.response.status, 200);
  assert.equal(webReports.body.reports.length, 1);

  const claimedReport = await request(`/api/staff/reports/${reportId}/claim`, cookie, { method: 'POST' });
  assert.equal(claimedReport.response.status, 200);
  const webReply = await request(`/api/staff/reports/${reportId}/reply`, cookie, {
    method: 'POST',
    body: JSON.stringify({ message: 'Jag hjälper dig från hemsidan nu.' })
  });
  assert.equal(webReply.response.status, 200);
  const ingamePoll = await request('/api/internal/reports/poll', null, {
    method: 'POST',
    headers: { 'X-Report-Secret': 'report-integration-secret' },
    body: JSON.stringify({ onlineDiscordIds: ['offline-player'] })
  });
  assert.equal(ingamePoll.response.status, 200);
  assert.equal(ingamePoll.body.messages.length, 1);
  assert.equal(ingamePoll.body.messages[0].report_id, reportId);
  const secondPoll = await request('/api/internal/reports/poll', null, {
    method: 'POST',
    headers: { 'X-Report-Secret': 'report-integration-secret' },
    body: JSON.stringify({ onlineDiscordIds: ['offline-player'] })
  });
  assert.equal(secondPoll.body.messages.length, 0);
  const reportDetail = await request(`/api/staff/reports/${reportId}`, cookie);
  assert.equal(reportDetail.body.report.status, 'claimed');
  assert.equal(reportDetail.body.messages.length, 2);
  assert.equal(reportDetail.body.messages[1].origin, 'web');
  const closedReport = await request(`/api/staff/reports/${reportId}/status`, cookie, {
    method: 'POST',
    body: JSON.stringify({ status: 'closed' })
  });
  assert.equal(closedReport.response.status, 200);

  const rejectedSnapshot = await request('/api/internal/players/snapshot', null, {
    method: 'POST',
    headers: { 'X-Report-Secret': 'wrong-secret' },
    body: JSON.stringify({ players: [] })
  });
  assert.equal(rejectedSnapshot.response.status, 401);
  const playerSnapshot = await request('/api/internal/players/snapshot', null, {
    method: 'POST',
    headers: { 'X-Report-Secret': 'report-integration-secret' },
    body: JSON.stringify({
      players: [{
        source: 42,
        name: 'Offline Player',
        discordId: 'offline-player',
        citizenId: 'CITIZEN42',
        licenseId: 'license:test-offline-player',
        license2Id: 'license2:test-offline-player',
        fivemId: 'fivem:424242',
        steamId: 'steam:11000010abcdef',
        x: 215.5,
        y: -810.2,
        z: 30.7,
        heading: 180,
        health: 175,
        ping: 32,
        job: 'police',
        jobLabel: 'Polis',
        onDuty: true
      }]
    })
  });
  assert.equal(playerSnapshot.response.status, 200);
  assert.equal(playerSnapshot.body.count, 1);
  const livePlayers = await request('/api/dev/live-players', cookie);
  assert.equal(livePlayers.response.status, 200);
  assert.equal(livePlayers.body.online, true);
  assert.equal(livePlayers.body.players.length, 1);
  assert.equal(livePlayers.body.players[0].job, 'police');
  assert.equal(livePlayers.body.players[0].x, 215.5);
  assert.equal(livePlayers.body.players[0].discordName, 'Offline Player');
  assert.equal(livePlayers.body.players[0].discordUsername, 'offline_player');
  assert.equal(livePlayers.body.players[0].discordProfileUrl, 'https://discord.com/users/offline-player');
  assert.ok(livePlayers.body.players[0].discordAvatarUrl);

  const queueJoin = await request('/api/queue/join', cookie, { method: 'POST' });
  assert.equal(queueJoin.response.status, 200);
  assert.equal(queueJoin.body.queue.status, 'ready');
  assert.equal(queueJoin.body.queue.connectUrl, 'fivem://connect/test');
  assert.ok(queueJoin.body.queue.inactivityExpiresAt);
  const duplicateDiscordJoin = await request('/api/queue/join', cookie, { method: 'POST' });
  assert.equal(duplicateDiscordJoin.response.status, 200);
  assert.equal(duplicateDiscordJoin.body.queue.joinedAt, queueJoin.body.queue.joinedAt);
  const queueCountDatabase = openDatabase(databasePath);
  const discordQueueCount = queueCountDatabase.prepare(`
    SELECT COUNT(*) AS count FROM server_queue WHERE user_id = ?
  `).get(userId);
  queueCountDatabase.close();
  assert.equal(Number(discordQueueCount.count), 1);
  const heartbeat = await request('/api/queue/heartbeat', cookie, { method: 'POST' });
  assert.equal(heartbeat.response.status, 200);
  assert.equal(heartbeat.body.queue.status, 'ready');
  assert.ok(heartbeat.body.queue.inactivityExpiresAt);
  const duplicateNetworkQueue = await request('/api/queue/join', regularCookie, { method: 'POST' });
  assert.equal(duplicateNetworkQueue.response.status, 409);
  assert.match(duplicateNetworkQueue.body.error, /nätverk/i);
  for (
    let attempt = 0;
    attempt < 20 && !queueWebhookRequests.some((payload) => payload.embeds?.[0]?.title?.includes('blockerades'));
    attempt += 1
  ) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.ok(queueWebhookRequests.some((payload) => payload.embeds?.[0]?.title?.includes('blockerades')));

  const rejectedCrossSiteMutation = await request('/api/queue/leave', cookie, {
    method: 'POST',
    headers: { Origin: 'https://evil.example' },
    body: JSON.stringify({})
  });
  assert.equal(rejectedCrossSiteMutation.response.status, 403);

  const rejectedQueueVerification = await request('/api/internal/queue/verify', null, {
    method: 'POST',
    headers: { 'X-Queue-Secret': 'wrong-secret' },
    body: JSON.stringify({ discordId: 'integration-user' })
  });
  assert.equal(rejectedQueueVerification.response.status, 401);

  const directJoin = await request('/api/internal/queue/verify', null, {
    method: 'POST',
    headers: { 'X-Queue-Secret': 'queue-integration-secret' },
    body: JSON.stringify({ discordId: 'not-in-queue' })
  });
  assert.equal(directJoin.response.status, 200);
  assert.equal(directJoin.body.allowed, false);

  const queueVerification = await request('/api/internal/queue/verify', null, {
    method: 'POST',
    headers: { 'X-Queue-Secret': 'queue-integration-secret' },
    body: JSON.stringify({ discordId: 'integration-user' })
  });
  assert.equal(queueVerification.response.status, 200);
  assert.equal(queueVerification.body.allowed, true);
  const admittedQueue = await request('/api/queue/status', cookie);
  assert.equal(admittedQueue.body.queue.status, 'admitted');

  const integrationLivePlayer = {
    source: 7,
    name: 'Integration Admin',
    discordId: 'integration-user',
    citizenId: 'ADMIN7',
    x: 100,
    y: 200,
    z: 30,
    heading: 90,
    health: 200,
    ping: 20,
    job: 'admin',
    jobLabel: 'Admin',
    onDuty: true
  };
  await request('/api/internal/players/snapshot', null, {
    method: 'POST',
    headers: { 'X-Report-Secret': 'report-integration-secret' },
    body: JSON.stringify({ players: [integrationLivePlayer] })
  });
  const playingQueue = await request('/api/queue/status', cookie);
  assert.equal(playingQueue.body.queue.status, 'playing');

  await request('/api/internal/players/snapshot', null, {
    method: 'POST',
    headers: { 'X-Report-Secret': 'report-integration-secret' },
    body: JSON.stringify({ players: [] })
  });
  const reconnectingQueue = await request('/api/queue/status', cookie);
  assert.equal(reconnectingQueue.body.queue.status, 'reconnecting');
  assert.ok(reconnectingQueue.body.queue.reconnectExpiresAt);

  const reconnectVerification = await request('/api/internal/queue/verify', null, {
    method: 'POST',
    headers: { 'X-Queue-Secret': 'queue-integration-secret' },
    body: JSON.stringify({ discordId: 'integration-user' })
  });
  assert.equal(reconnectVerification.body.allowed, true);
  assert.equal(reconnectVerification.body.reconnect, true);

  await request('/api/internal/players/snapshot', null, {
    method: 'POST',
    headers: { 'X-Report-Secret': 'report-integration-secret' },
    body: JSON.stringify({ players: [integrationLivePlayer] })
  });
  await request('/api/internal/players/snapshot', null, {
    method: 'POST',
    headers: { 'X-Report-Secret': 'report-integration-secret' },
    body: JSON.stringify({ players: [] })
  });
  const queueDatabase = openDatabase(databasePath);
  queueDatabase.prepare(`
    UPDATE server_queue
    SET reconnect_expires_at = datetime('now', '-1 second')
    WHERE user_id = ?
  `).run(userId);
  queueDatabase.close();
  const expiredReconnect = await request('/api/internal/queue/verify', null, {
    method: 'POST',
    headers: { 'X-Queue-Secret': 'queue-integration-secret' },
    body: JSON.stringify({ discordId: 'integration-user' })
  });
  assert.equal(expiredReconnect.body.allowed, false);
  const expiredQueueStatus = await request('/api/queue/status', cookie);
  assert.equal(expiredQueueStatus.body.queue.status, 'idle');
  assert.equal(expiredQueueStatus.body.queue.inactivitySeconds, 120);

  const priorityDatabase = openDatabase(databasePath);
  const secondRegular = priorityDatabase.prepare(`
    INSERT INTO users (discord_id, username, global_name, roles_json, whitelisted)
    VALUES ('queue-regular-two', 'queue_regular_two', 'Queue Regular Two', '["whitelist-test"]', 1)
  `).run();
  priorityDatabase.prepare(`
    INSERT INTO server_queue (user_id, status, joined_at, last_seen_at)
    VALUES (?, 'waiting', datetime('now', '-3 minutes'), CURRENT_TIMESTAMP)
  `).run(regularUserId);
  priorityDatabase.prepare(`
    INSERT INTO server_queue (user_id, status, joined_at, last_seen_at)
    VALUES (?, 'waiting', datetime('now', '-2 minutes'), CURRENT_TIMESTAMP)
  `).run(Number(secondRegular.lastInsertRowid));
  priorityDatabase.prepare(`
    INSERT INTO server_queue (user_id, status, joined_at, last_seen_at)
    VALUES (?, 'waiting', datetime('now', '-1 minute'), CURRENT_TIMESTAMP)
  `).run(userId);
  priorityDatabase.close();
  const priorityQueue = await request('/api/staff/queue', cookie);
  const priorityAdmin = priorityQueue.body.entries.find((entry) => Number(entry.user_id) === userId);
  const prioritySecondRegular = priorityQueue.body.entries.find(
    (entry) => Number(entry.user_id) === Number(secondRegular.lastInsertRowid)
  );
  assert.equal(priorityAdmin.status, 'ready');
  assert.equal(prioritySecondRegular.status, 'waiting');
  const priorityCleanup = openDatabase(databasePath);
  priorityCleanup.prepare('DELETE FROM server_queue').run();
  priorityCleanup.close();

  const queueLeaveJoin = await request('/api/queue/join', cookie, { method: 'POST' });
  assert.equal(queueLeaveJoin.body.queue.status, 'ready');
  const queueBeaconLeave = await request('/api/queue/leave', cookie, {
    method: 'POST',
    body: JSON.stringify({})
  });
  assert.equal(queueBeaconLeave.response.status, 200);
  const leftQueueStatus = await request('/api/queue/status', cookie);
  assert.equal(leftQueueStatus.body.queue.status, 'idle');

  await request('/api/queue/join', cookie, { method: 'POST' });
  const inactiveQueueDatabase = openDatabase(databasePath);
  inactiveQueueDatabase.prepare(`
    UPDATE server_queue
    SET last_seen_at = datetime('now', '-10 minutes')
    WHERE user_id = ?
  `).run(userId);
  inactiveQueueDatabase.close();
  await request('/api/internal/players/snapshot', null, {
    method: 'POST',
    headers: { 'X-Report-Secret': 'report-integration-secret' },
    body: JSON.stringify({ players: [] })
  });
  const inactiveQueueStatus = await request('/api/queue/status', cookie);
  assert.equal(inactiveQueueStatus.body.queue.status, 'idle');

  await request('/api/internal/players/snapshot', null, {
    method: 'POST',
    headers: { 'X-Report-Secret': 'report-integration-secret' },
    body: JSON.stringify({ players: [{
      source: 42,
      name: 'Offline Player',
      discordId: 'offline-player',
      citizenId: 'CITIZEN42',
      x: 215.5,
      y: -810.2,
      z: 30.7,
      heading: 180,
      health: 175,
      ping: 32,
      job: 'police',
      jobLabel: 'Polis',
      onDuty: true
    }] })
  });

  const staffUsers = await request('/api/staff/users', cookie);
  assert.equal(staffUsers.response.status, 200);
  assert.ok(staffUsers.body.users.some((entry) => entry.discord_id === 'offline-staff'));
  const offlineStaff = staffUsers.body.users.find((entry) => entry.discord_id === 'offline-staff');
  const offlinePlayer = staffUsers.body.users.find((entry) => entry.discord_id === 'offline-player');
  assert.ok(offlinePlayer);
  assert.equal(offlinePlayer.online, true);
  assert.equal(offlinePlayer.source, 42);
  assert.equal(offlinePlayer.job, 'police');
  const adminPlayerProfile = await request(`/api/staff/players/${userId}`, cookie);
  assert.equal(adminPlayerProfile.response.status, 200);
  assert.equal(adminPlayerProfile.body.player.displayRole, 'developer');
  const syncedReport = await request(`/api/staff/reports/${reportId}`, cookie);
  assert.equal(syncedReport.body.report.is_online, true);
  assert.equal(syncedReport.body.report.player_source, 42);

  const shortWarning = await request('/api/staff/warnings', cookie, {
    method: 'POST',
    body: JSON.stringify({ userId: Number(offlinePlayer.id), kind: 'warning', reason: 'För kort' })
  });
  assert.equal(shortWarning.response.status, 400);

  const warning = await request('/api/staff/warnings', cookie, {
    method: 'POST',
    body: JSON.stringify({
      userId: Number(offlinePlayer.id),
      kind: 'strike',
      reason: 'Tillräckligt lång anledning för integrationstest',
      evidenceImages: [tinyPng]
    })
  });
  assert.equal(warning.response.status, 200);
  const warnings = await request('/api/staff/warnings', cookie);
  assert.equal(warnings.body.warnings.length, 1);
  assert.equal(warnings.body.warnings[0].kind, 'strike');
  assert.equal(warnings.body.warnings[0].evidence.length, 1);
  const protectedEvidence = await request(warnings.body.warnings[0].evidence[0]);
  assert.equal(protectedEvidence.response.status, 401);
  const evidence = await request(warnings.body.warnings[0].evidence[0], cookie);
  assert.equal(evidence.response.status, 200);
  assert.equal(evidence.response.headers.get('content-type'), 'image/png');

  const staffSid = `staff-${randomUUID()}`;
  const staffDatabase = openDatabase(databasePath);
  staffDatabase.prepare('INSERT INTO sessions (sid, sess, expired_at) VALUES (?, ?, ?)').run(
    staffSid,
    JSON.stringify({
      cookie: {
        originalMaxAge: maxAge,
        expires: new Date(Date.now() + maxAge).toISOString(),
        secure: false,
        httpOnly: true,
        path: '/',
        sameSite: 'lax'
      },
      userId: Number(offlineStaff.id)
    }),
    Date.now() + maxAge
  );
  staffDatabase.close();
  const staffCookie = signedSessionCookie(staffSid);
  const staffWarnings = await request('/api/staff/warnings', staffCookie);
  assert.equal(staffWarnings.response.status, 200);
  assert.deepEqual(staffWarnings.body.warnings[0].evidence, []);
  assert.equal('evidence_json' in staffWarnings.body.warnings[0], false);
  const staffEvidence = await request(warnings.body.warnings[0].evidence[0], staffCookie);
  assert.equal(staffEvidence.response.status, 403);
  const staffImageUpload = await request('/api/staff/warnings', staffCookie, {
    method: 'POST',
    body: JSON.stringify({
      userId: Number(offlinePlayer.id),
      kind: 'warning',
      reason: 'Tillräckligt lång anledning från vanlig staff',
      evidenceImages: [tinyPng]
    })
  });
  assert.equal(staffImageUpload.response.status, 200);
  const staffWarningsAfterUpload = await request('/api/staff/warnings', staffCookie);
  const ownStaffWarning = staffWarningsAfterUpload.body.warnings.find(
    (entry) => entry.author_global_name === 'Offline Staff'
  );
  const otherStaffWarning = staffWarningsAfterUpload.body.warnings.find(
    (entry) => entry.author_global_name === 'Integration Admin'
  );
  assert.equal(ownStaffWarning.evidence.length, 1);
  assert.equal(otherStaffWarning.evidence.length, 0);
  const ownStaffEvidence = await request(ownStaffWarning.evidence[0], staffCookie);
  assert.equal(ownStaffEvidence.response.status, 200);
  const adminWarningsAfterStaffUpload = await request('/api/staff/warnings', cookie);
  assert.equal(adminWarningsAfterStaffUpload.body.warnings.length, 2);
  assert.ok(adminWarningsAfterStaffUpload.body.warnings.every((entry) => entry.evidence.length === 1));

  const staffTicket = await request('/api/tickets', regularCookie, {
    method: 'POST',
    body: JSON.stringify({
      category: 'question',
      title: 'Fråga som ska claimas',
      message: 'Detta är ett test av personalens claimflöde.'
    })
  });
  assert.equal(staffTicket.response.status, 200);
  const staffTicketId = Number(staffTicket.body.id);
  const regularCannotClaim = await request(`/api/staff/tickets/${staffTicketId}/claim`, regularCookie, {
    method: 'POST',
    body: '{}'
  });
  assert.equal(regularCannotClaim.response.status, 403);
  const claimedTicket = await request(`/api/staff/tickets/${staffTicketId}/claim`, staffCookie, {
    method: 'POST',
    body: '{}'
  });
  assert.equal(claimedTicket.response.status, 200);
  assert.equal(Number(claimedTicket.body.assignments[0].user_id), Number(offlineStaff.id));
  assert.equal(Number(claimedTicket.body.assignments[0].is_claimant), 1);
  const availableTicketStaff = await request('/api/staff/ticket-assignees', staffCookie);
  assert.equal(availableTicketStaff.response.status, 200);
  assert.ok(availableTicketStaff.body.users.some((entry) => Number(entry.id) === userId));
  assert.ok(availableTicketStaff.body.users.some((entry) => Number(entry.id) === Number(offlineStaff.id)));
  const duplicateClaim = await request(`/api/staff/tickets/${staffTicketId}/claim`, cookie, {
    method: 'POST',
    body: '{}'
  });
  assert.equal(duplicateClaim.response.status, 409);
  const assignedTicketStaff = await request(`/api/staff/tickets/${staffTicketId}/assignees`, staffCookie, {
    method: 'PUT',
    body: JSON.stringify({ userIds: [userId] })
  });
  assert.equal(assignedTicketStaff.response.status, 200);
  assert.equal(assignedTicketStaff.body.assignments.length, 2);
  assert.ok(assignedTicketStaff.body.assignments.some((entry) => Number(entry.user_id) === userId));
  const staffTicketList = await request('/api/tickets?scope=staff', staffCookie);
  const claimedListItem = staffTicketList.body.tickets.find((entry) => Number(entry.id) === staffTicketId);
  assert.equal(Number(claimedListItem.claimant.id), Number(offlineStaff.id));
  const closeClaimedTicket = await request(`/api/tickets/${staffTicketId}/status`, staffCookie, {
    method: 'POST',
    body: JSON.stringify({ status: 'closed' })
  });
  assert.equal(closeClaimedTicket.response.status, 200);
  const staffCannotReadClosed = await request(`/api/tickets/${staffTicketId}`, staffCookie);
  assert.equal(staffCannotReadClosed.response.status, 403);
  const regularCannotReadClosed = await request(`/api/tickets/${staffTicketId}`, regularCookie);
  assert.equal(regularCannotReadClosed.response.status, 403);
  const staffCannotOpenArchive = await request('/api/admin/tickets/closed', staffCookie);
  assert.equal(staffCannotOpenArchive.response.status, 403);
  const closedArchive = await request(`/api/admin/tickets/closed?q=${staffTicketId}`, cookie);
  assert.equal(closedArchive.response.status, 200);
  assert.equal(closedArchive.body.tickets.length, 1);
  assert.equal(Number(closedArchive.body.tickets[0].id), staffTicketId);

  const unconfirmedBan = await request('/api/staff/bans', cookie, {
    method: 'POST',
    body: JSON.stringify({ userId: Number(offlinePlayer.id), reason: 'Allvarligt regelbrott i integrationstest' })
  });
  assert.equal(unconfirmedBan.response.status, 428);

  const protectedBanToken = await sensitiveConfirmation(cookie, 'discord-ban', offlineStaff.id);
  const protectedBan = await request('/api/staff/bans', cookie, {
    method: 'POST',
    body: JSON.stringify({
      userId: Number(offlineStaff.id),
      reason: 'Denna privilegierade person ska skyddas',
      confirmationToken: protectedBanToken
    })
  });
  assert.equal(protectedBan.response.status, 403);

  const banToken = await sensitiveConfirmation(cookie, 'discord-ban', offlinePlayer.id);
  const ban = await request('/api/staff/bans', cookie, {
    method: 'POST',
    body: JSON.stringify({
      userId: Number(offlinePlayer.id),
      reason: 'Allvarligt regelbrott i integrationstest',
      evidenceImages: [tinyPng],
      confirmationToken: banToken
    })
  });
  assert.equal(ban.response.status, 200);
  assert.equal(discordBanRequests.length, 1);
  assert.ok(discordBanRequests[0].url.endsWith('/offline-player'));
  assert.ok(decodeURIComponent(discordBanRequests[0].reason).includes('Allvarligt regelbrott'));
  const bans = await request('/api/staff/bans', cookie);
  assert.equal(bans.response.status, 200);
  assert.equal(bans.body.bans.length, 1);
  assert.equal(bans.body.bans[0].target_discord_id, 'offline-player');
  assert.equal(bans.body.bans[0].author_global_name, 'Integration Admin');
  assert.equal(bans.body.bans[0].status, 'success');
  assert.equal(bans.body.bans[0].evidence.length, 1);

  const playerSid = `player-${randomUUID()}`;
  const playerDatabase = openDatabase(databasePath);
  playerDatabase.prepare('INSERT INTO sessions (sid, sess, expired_at) VALUES (?, ?, ?)').run(
    playerSid,
    JSON.stringify({
      cookie: {
        originalMaxAge: maxAge,
        expires: new Date(Date.now() + maxAge).toISOString(),
        secure: false,
        httpOnly: true,
        path: '/',
        sameSite: 'lax'
      },
      userId: Number(offlinePlayer.id)
    }),
    Date.now() + maxAge
  );
  playerDatabase.close();
  const playerCookie = signedSessionCookie(playerSid);
  const playerModeration = await request('/api/appeals', playerCookie);
  assert.equal(playerModeration.response.status, 200);
  assert.equal(playerModeration.body.warnings.length, 2);
  assert.equal(playerModeration.body.bans.length, 1);
  const appeal = await request('/api/appeals', playerCookie, {
    method: 'POST',
    body: JSON.stringify({
      kind: 'warning',
      referenceId: warnings.body.warnings[0].id,
      reason: 'Jag vill överklaga beslutet eftersom situationen missförstods.'
    })
  });
  assert.equal(appeal.response.status, 201);
  const duplicateAppeal = await request('/api/appeals', playerCookie, {
    method: 'POST',
    body: JSON.stringify({
      kind: 'warning',
      referenceId: warnings.body.warnings[0].id,
      reason: 'Jag försöker skicka samma överklagande en gång till.'
    })
  });
  assert.equal(duplicateAppeal.response.status, 409);
  const staffAppeals = await request('/api/staff/appeals', cookie);
  assert.equal(staffAppeals.body.appeals.length, 1);
  const reviewedAppeal = await request(`/api/staff/appeals/${appeal.body.id}`, cookie, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'approved', staffReply: 'Överklagandet godkänns efter ny granskning.' })
  });
  assert.equal(reviewedAppeal.response.status, 200);

  const note = await request('/api/staff/notes', cookie, {
    method: 'POST',
    body: JSON.stringify({ title: 'Testanteckning', body: 'Endast staff', pinned: true })
  });
  assert.equal(note.response.status, 200);
  const notes = await request('/api/staff/notes', cookie);
  assert.equal(notes.body.notes.length, 1);
  assert.equal(notes.body.notes[0].pinned, 1);
  const noteId = Number(note.body.id);
  const updatedNote = await request(`/api/staff/notes/${noteId}`, cookie, {
    method: 'PUT',
    body: JSON.stringify({ title: 'Uppdaterad', body: 'Uppdaterad anteckning', pinned: false })
  });
  assert.equal(updatedNote.response.status, 200);

  const ticket = await request('/api/tickets', cookie, {
    method: 'POST',
    body: JSON.stringify({ category: 'bug', title: 'Testbugg', message: 'Integrationstest' })
  });
  assert.equal(ticket.response.status, 200);
  const ticketId = Number(ticket.body.id);
  assert.ok(ticketId > 0);
  const ownTickets = await request('/api/tickets?scope=mine', cookie);
  assert.ok(ownTickets.body.tickets.some((entry) => Number(entry.id) === ticketId));
  const staffScopedTickets = await request('/api/tickets?scope=staff', cookie);
  assert.ok(staffScopedTickets.body.tickets.every((entry) => entry.category !== 'bug'));
  const devScopedTickets = await request('/api/dev/tickets', cookie);
  assert.ok(devScopedTickets.body.tickets.some((entry) => Number(entry.id) === ticketId));
  const playerSearch = await request('/api/staff/search?q=Testkarakt', cookie);
  assert.equal(playerSearch.response.status, 200);
  const webActivePlayer = playerSearch.body.players.find((entry) => entry.discord_id === 'integration-user');
  assert.ok(webActivePlayer);
  assert.ok(webActivePlayer.last_web_seen_at);
  assert.equal(webActivePlayer.web_online, 1);
  const identifierSearch = await request('/api/staff/search?q=license%3Atest-offline', cookie);
  assert.equal(identifierSearch.response.status, 200);
  const identifierPlayer = identifierSearch.body.players.find((entry) => entry.discord_id === 'offline-player');
  assert.ok(identifierPlayer);
  assert.equal(identifierPlayer.license_id, 'license:test-offline-player');
  assert.equal(identifierPlayer.license2_id, 'license2:test-offline-player');
  assert.equal(identifierPlayer.fivem_id, 'fivem:424242');
  assert.equal(identifierPlayer.steam_id, 'steam:11000010abcdef');
  assert.equal(identifierPlayer.citizen_id, 'CITIZEN42');
  assert.equal(identifierPlayer.source, 42);
  assert.ok(identifierPlayer.last_fivem_seen_at);
  const ticketSearch = await request(`/api/staff/search?q=${ticketId}`, cookie);
  assert.ok(ticketSearch.body.tickets.some((entry) => Number(entry.id) === ticketId));

  const devTickets = await request('/api/dev/tickets', cookie);
  assert.equal(devTickets.response.status, 200);
  assert.equal(devTickets.body.tickets.length, 1);

  const reply = await request(`/api/tickets/${ticketId}/messages`, cookie, {
    method: 'POST',
    body: JSON.stringify({ message: 'Testsvar' })
  });
  assert.equal(reply.response.status, 200);

  const close = await request(`/api/tickets/${ticketId}/status`, cookie, {
    method: 'POST',
    body: JSON.stringify({ status: 'closed' })
  });
  assert.equal(close.response.status, 200);

  const detail = await request(`/api/tickets/${ticketId}`, cookie);
  assert.equal(detail.body.ticket.status, 'closed');
  assert.equal(detail.body.messages.length, 2);
  assert.equal(detail.body.messages[1].is_admin, 1);

  const stats = await request('/api/staff/stats', cookie);
  assert.equal(stats.response.status, 200);
  assert.equal(stats.body.stats.total, 2);
  assert.equal(stats.body.stats.questions, 1);
  assert.equal(stats.body.stats.strikes, 1);
  assert.equal(stats.body.stats.bugsVisible, true);
  assert.equal(stats.body.stats.onlinePlayers, 1);

  const applicantDatabase = openDatabase(databasePath);
  const applicantResult = applicantDatabase.prepare(`
    INSERT INTO users (discord_id, username, global_name, roles_json, whitelisted)
    VALUES ('new-applicant', 'new_applicant', 'New Applicant', '[]', 0)
  `).run();
  const applicantUserId = Number(applicantResult.lastInsertRowid);
  const applicantSid = `applicant-${randomUUID()}`;
  applicantDatabase.prepare('INSERT INTO sessions (sid, sess, expired_at) VALUES (?, ?, ?)').run(
    applicantSid,
    JSON.stringify({
      cookie: {
        originalMaxAge: maxAge,
        expires: new Date(Date.now() + maxAge).toISOString(),
        secure: false,
        httpOnly: true,
        path: '/',
        sameSite: 'lax'
      },
      userId: applicantUserId
    }),
    Date.now() + maxAge
  );
  applicantDatabase.close();
  const applicantCookie = signedSessionCookie(applicantSid);
  const submittedApplication = await request('/api/applications', applicantCookie, {
    method: 'POST',
    body: JSON.stringify({
      characterName: 'Nya Karaktären',
      age: '24',
      experience: 'Tidigare RP',
      whyJoin: 'Jag vill skapa seriöst rollspel på servern.',
      characterStory: 'En tillräcklig bakgrund för integrationstestet.',
      rulesAnswer: 'Jag följer reglerna.'
    })
  });
  assert.equal(submittedApplication.response.status, 200);

  const applications = await request('/api/admin/applications', cookie);
  assert.equal(applications.response.status, 200);
  assert.equal(applications.body.applications.length, 2);
  const submittedReview = await request(`/api/admin/applications/${submittedApplication.body.id}/review`, cookie, {
    method: 'POST',
    body: JSON.stringify({ status: 'accepted', adminNote: 'Direkt godkänd utan muntligt steg' })
  });
  assert.equal(submittedReview.response.status, 200);
  assert.equal(submittedReview.body.dmSent, true);
  assert.ok(discordRoleRequests.some((entry) => (
    entry.method === 'PUT'
    && entry.url === '/guilds/test-guild/members/new-applicant/roles/whitelist-test'
  )));
  assert.ok(discordDmRequests.some((entry) => (
    entry.type === 'channel' && entry.payload.recipient_id === 'new-applicant'
  )));
  assert.ok(discordDmRequests.some((entry) => (
    entry.type === 'message'
    && entry.url === '/channels/dm-new-applicant/messages'
    && entry.payload.content.includes('godkänd')
    && entry.payload.allowed_mentions.parse.length === 0
  )));
  const acceptedApplicant = await request('/api/me', applicantCookie);
  assert.equal(acceptedApplicant.body.user.canAccessWhitelist, true);
  const acceptedDatabase = openDatabase(databasePath);
  const acceptedUser = acceptedDatabase.prepare(`
    SELECT whitelisted, roles_json FROM users WHERE id = ?
  `).get(applicantUserId);
  acceptedDatabase.close();
  assert.equal(acceptedUser.whitelisted, 1);
  assert.ok(JSON.parse(acceptedUser.roles_json).includes('whitelist-test'));
  const review = await request(`/api/admin/applications/${applicationId}/review`, cookie, {
    method: 'POST',
    body: JSON.stringify({ status: 'denied', adminNote: 'Nekad i test' })
  });
  assert.equal(review.response.status, 200);
  assert.equal(review.body.dmSent, true);
  assert.ok(discordDmRequests.some((entry) => (
    entry.type === 'message'
    && entry.url === '/channels/dm-integration-user/messages'
    && entry.payload.content.includes('nekad')
  )));
  const immutableReview = await request(`/api/admin/applications/${applicationId}/review`, cookie, {
    method: 'POST',
    body: JSON.stringify({ status: 'accepted', adminNote: 'Detta ska inte gå' })
  });
  assert.equal(immutableReview.response.status, 409);
  const pendingApplications = await request('/api/admin/applications', cookie);
  assert.equal(pendingApplications.body.applications.length, 0);
  const applicationHistory = await request('/api/staff/application-history', staffCookie);
  assert.equal(applicationHistory.response.status, 200);
  assert.equal(applicationHistory.body.applications.length, 2);
  assert.ok(applicationHistory.body.applications.every((entry) => entry.reviewer_global_name === 'Integration Admin'));
  const searchedApplicationHistory = await request('/api/staff/application-history?q=new-applicant', staffCookie);
  assert.equal(searchedApplicationHistory.body.applications.length, 1);
  assert.equal(searchedApplicationHistory.body.applications[0].character_name, 'Nya Karaktären');

  const taskFromTicket = await request(`/api/dev/tasks/from-ticket/${ticketId}`, cookie, {
    method: 'POST',
    body: JSON.stringify({ assignee_ids: [userId], priority: 'high' })
  });
  assert.equal(taskFromTicket.response.status, 201);
  assert.equal(Number(taskFromTicket.body.task.source_ticket_id), ticketId);
  assert.equal(Number(taskFromTicket.body.task.assignees[0].id), userId);
  assert.match(taskFromTicket.body.task.title, /Testbugg/);
  assert.ok(discordDmRequests.some((entry) => (
    entry.type === 'message'
    && entry.url === '/channels/dm-integration-user/messages'
    && entry.payload.content.includes('Testbugg')
  )));
  const duplicateTaskFromTicket = await request(`/api/dev/tasks/from-ticket/${ticketId}`, cookie, {
    method: 'POST',
    body: '{}'
  });
  assert.equal(duplicateTaskFromTicket.response.status, 409);
  const linkedTicket = await request(`/api/tickets/${ticketId}`, cookie);
  assert.equal(Number(linkedTicket.body.linkedTask.id), Number(taskFromTicket.body.task.id));

  const task = await request('/api/dev/tasks', cookie, {
    method: 'POST',
    body: JSON.stringify({ title: 'Integration todo', description: 'Test', priority: 'high', assignee_ids: [userId] })
  });
  assert.equal(task.response.status, 200);
  const taskId = Number(task.body.id);
  const devUsers = await request('/api/dev/users', cookie);
  assert.equal(devUsers.response.status, 200);
  assert.equal(devUsers.body.users.length, 2);
  const offlineDeveloper = devUsers.body.users.find((entry) => entry.discord_id === 'offline-developer');
  assert.ok(offlineDeveloper);
  const invalidAssignee = await request(`/api/dev/tasks/${taskId}`, cookie, {
    method: 'PATCH',
    body: JSON.stringify({ assignee_ids: [regularUserId] })
  });
  assert.equal(invalidAssignee.response.status, 400);
  const move = await request(`/api/dev/tasks/${taskId}/move`, cookie, {
    method: 'POST',
    body: JSON.stringify({ status: 'testing' })
  });
  assert.equal(move.response.status, 200);
  const editTask = await request(`/api/dev/tasks/${taskId}`, cookie, {
    method: 'PATCH',
    body: JSON.stringify({
      progress_text: 'Testad',
      priority: 'urgent',
      assignee_ids: [userId, Number(offlineDeveloper.id)]
    })
  });
  assert.equal(editTask.response.status, 200);
  assert.equal(editTask.body.task.priority, 'urgent');
  assert.equal(editTask.body.task.assignees.length, 2);
  assert.equal(Number(editTask.body.task.assignees[0].id), userId);
  assert.ok(editTask.body.task.assignees.some((entry) => entry.discord_id === 'offline-developer'));
  assert.ok(discordDmRequests.some((entry) => (
    entry.type === 'message'
    && entry.url === '/channels/dm-offline-developer/messages'
    && entry.payload.content.includes('Integration todo')
  )));
  const taskComment = await request(`/api/dev/tasks/${taskId}/comments`, cookie, {
    method: 'POST',
    body: JSON.stringify({ body: 'Intern teknisk kommentar för integrationstest.' })
  });
  assert.equal(taskComment.response.status, 201);
  const taskComments = await request(`/api/dev/tasks/${taskId}/comments`, cookie);
  assert.equal(taskComments.response.status, 200);
  assert.equal(taskComments.body.comments.length, 1);
  assert.equal(taskComments.body.comments[0].global_name, 'Integration Admin');
  const tasks = await request('/api/dev/tasks', cookie);
  assert.equal(tasks.body.tasks.length, 2);
  assert.equal(Number(tasks.body.tasks.find((entry) => Number(entry.id) === taskId).comments_count), 1);

  const changelog = await request('/api/dev/changelog', cookie, {
    method: 'POST',
    body: JSON.stringify({ version: 'test', title: 'Integration', body: 'Test', is_public: true })
  });
  assert.equal(changelog.response.status, 200);
  const changelogId = Number(changelog.body.id);
  const updateChangelog = await request(`/api/dev/changelog/${changelogId}`, cookie, {
    method: 'PUT',
    body: JSON.stringify({ version: 'test.1', title: 'Uppdaterad', body: 'Testad', is_public: false })
  });
  assert.equal(updateChangelog.response.status, 200);
  const changelogs = await request('/api/dev/changelog', cookie);
  assert.equal(changelogs.body.entries.length, 1);

  const devNote = await request('/api/dev/notes', cookie, {
    method: 'POST',
    body: JSON.stringify({ title: 'Devtest', body: 'Intern', pinned: true })
  });
  assert.equal(devNote.response.status, 200);
  const devNoteId = Number(devNote.body.id);
  const updateDevNote = await request(`/api/dev/notes/${devNoteId}`, cookie, {
    method: 'PUT',
    body: JSON.stringify({ title: 'Devtest 2', body: 'Uppdaterad', pinned: false })
  });
  assert.equal(updateDevNote.response.status, 200);
  const devNotes = await request('/api/dev/notes', cookie);
  assert.equal(devNotes.body.notes.length, 1);

  const updatePage = await request('/api/admin/pages/integration', cookie, {
    method: 'PUT',
    body: JSON.stringify({
      title: 'Testsida',
      content: '<p onclick=\"alert(1)\">Fungerar</p><script>alert(1)</script><a href=\"javascript:alert(1)\">Länk</a>'
    })
  });
  assert.equal(updatePage.response.status, 200);
  const publicPage = await request('/api/pages/integration');
  assert.equal(publicPage.response.status, 200);
  assert.equal(publicPage.body.page.title, 'Testsida');
  assert.match(publicPage.body.page.content, /<p>Fungerar<\/p>/);
  assert.doesNotMatch(publicPage.body.page.content, /script|onclick|javascript:/i);

  const announcement = await request('/api/admin/announcements', cookie, {
    method: 'POST',
    body: JSON.stringify({ kind: 'update', title: 'Testnyhet', body: 'Integrationstest', image: tinyPng, isPublished: true })
  });
  assert.equal(announcement.response.status, 200);
  assert.equal(announcement.body.discord.sent, true);
  assert.equal(portalEmbedRequests.length, 1);
  assert.equal(portalEmbedRequests[0].kind, 'update');
  assert.equal(portalEmbedRequests[0].channelId, '1318952518310694942');
  assert.equal(portalEmbedRequests[0].title, 'Testnyhet');
  assert.match(portalEmbedRequests[0].image.dataBase64, /^[A-Za-z0-9+/=]+$/);
  const discordAnnouncement = await request('/api/admin/announcements', cookie, {
    method: 'POST',
    body: JSON.stringify({
      kind: 'announcement',
      title: 'Viktigt meddelande',
      body: 'Announcement-integrationstest',
      isPublished: true
    })
  });
  assert.equal(discordAnnouncement.response.status, 200);
  const discordAnnouncementId = Number(discordAnnouncement.body.id);
  assert.equal(discordAnnouncement.body.discord.sent, true);
  assert.equal(portalEmbedRequests.length, 2);
  assert.equal(portalEmbedRequests[1].kind, 'announcement');
  assert.equal(portalEmbedRequests[1].channelId, '1318951853693603860');
  const announcementId = Number(announcement.body.id);
  const createdAnnouncements = await request('/api/admin/announcements', cookie);
  const createdAnnouncement = createdAnnouncements.body.announcements.find((entry) => entry.id === announcementId);
  assert.match(createdAnnouncement.image_url, /^\/api\/announcement-media\/[a-f0-9]{40}\.png$/);
  const announcementImageUrl = createdAnnouncement.image_url;
  const announcementImage = await request(announcementImageUrl);
  assert.equal(announcementImage.response.status, 200);
  assert.match(announcementImage.response.headers.get('content-type') || '', /^image\/png/);
  const homeWithAnnouncement = await request('/api/home');
  assert.equal(Object.hasOwn(homeWithAnnouncement.body, 'github'), false);
  assert.equal(
    homeWithAnnouncement.body.announcements.find((entry) => entry.id === announcementId)?.image_url,
    announcementImageUrl
  );
  const publicAnnouncements = await request('/api/announcements');
  assert.equal(publicAnnouncements.response.status, 200);
  assert.equal(
    publicAnnouncements.body.announcements.find((entry) => entry.id === announcementId)?.image_url,
    announcementImageUrl
  );
  const updateAnnouncement = await request(`/api/admin/announcements/${announcementId}`, cookie, {
    method: 'PUT',
    body: JSON.stringify({ title: 'Uppdaterad nyhet', body: 'Testad', isPublished: true })
  });
  assert.equal(updateAnnouncement.response.status, 200);
  const announcements = await request('/api/admin/announcements', cookie);
  assert.equal(
    announcements.body.announcements.find((entry) => entry.id === announcementId)?.image_url,
    announcementImageUrl
  );

  const enableMaintenance = await request('/api/maintenance', cookie, {
    method: 'PUT',
    body: JSON.stringify({ enabled: true })
  });
  assert.equal(enableMaintenance.response.status, 200);
  assert.equal(enableMaintenance.body.enabled, true);
  const maintenanceMe = await request('/api/me', playerCookie);
  assert.equal(maintenanceMe.body.maintenance, true);
  const blockedDuringMaintenance = await request('/api/appeals', playerCookie);
  assert.equal(blockedDuringMaintenance.response.status, 503);
  const maintenanceQueueGate = await request('/api/internal/queue/verify', null, {
    method: 'POST',
    headers: { 'X-Queue-Secret': 'queue-integration-secret' },
    body: JSON.stringify({ discordId: 'offline-player' })
  });
  assert.equal(maintenanceQueueGate.body.allowed, false);
  assert.equal(maintenanceQueueGate.body.maintenance, true);
  const devAllowedDuringMaintenance = await request('/api/dev/tasks', cookie);
  assert.equal(devAllowedDuringMaintenance.response.status, 200);
  const disableMaintenance = await request('/api/maintenance', cookie, {
    method: 'PUT',
    body: JSON.stringify({ enabled: false })
  });
  assert.equal(disableMaintenance.body.enabled, false);

  for (const [route, method, confirmationAction, targetId] of [
    [`/api/staff/warnings/${warning.body.id}`, 'DELETE', 'delete-warning', warning.body.id],
    [`/api/staff/notes/${noteId}`, 'DELETE', 'delete-staff-note', noteId],
    [`/api/dev/tasks/${taskId}`, 'DELETE'],
    [`/api/dev/changelog/${changelogId}`, 'DELETE'],
    [`/api/dev/notes/${devNoteId}`, 'DELETE'],
    [`/api/admin/announcements/${discordAnnouncementId}`, 'DELETE', 'delete-announcement', discordAnnouncementId],
    [`/api/admin/announcements/${announcementId}`, 'DELETE', 'delete-announcement', announcementId]
  ]) {
    const confirmationToken = confirmationAction
      ? await sensitiveConfirmation(cookie, confirmationAction, targetId)
      : null;
    const removed = await request(route, cookie, {
      method,
      ...(confirmationToken ? { body: JSON.stringify({ confirmationToken }) } : {})
    });
    assert.equal(removed.response.status, 200, route);
  }
  const removedAnnouncementImage = await request(announcementImageUrl);
  assert.equal(removedAnnouncementImage.response.status, 404);
});

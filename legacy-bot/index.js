const {
  Client,
  GatewayIntentBits,
  Partials,
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  REST,
  Routes,
  PermissionsBitField,
  ChannelType,
  ButtonBuilder,
  ButtonStyle,
  ActivityType,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require('discord.js');
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '..', '.env') });
dotenv.config({ path: path.join(__dirname, '.env') });

const env = (key, fallback = '') => (process.env[key] || fallback).trim();

const token = env('DISCORD_BOT_TOKEN', env('DISCORD_TOKEN'));
const guildId = env('DISCORD_GUILD_ID', env('GUILD_ID'));
let staffRoleId = env('STAFF_ROLE_ID', env('STAFF_ROLE_IDS').split(',')[0] || '');
let developerRoleId = env('DEVELOPER_ROLE_ID', env('DEV_ROLE_IDS').split(',')[0] || '');
let ticketChannelId = env('TICKET_CHANNEL_ID');
let ticketCategoryId = env('TICKET_CATEGORY_ID');
let transcriptLogChannelId = env('TRANSCRIPT_LOG_CHANNEL_ID');
let emergencyTicketsEnabled = false;
let logChannelId = env('LOG_CHANNEL_ID');
let welcomeChannelId = env('WELCOME_CHANNEL_ID');
let healthAlertChannelId = env('HEALTH_ALERT_CHANNEL_ID', logChannelId);
let statusChannelId = env('STATUS_CHANNEL_ID');
let lobbyChannelId = env('LOBBY_CHANNEL_ID');
let tempCategoryChannelId = env('TEMP_CATEGORY_CHANNEL_ID');
let tempVoicePanelChannelId = env('TEMP_VOICE_PANEL_CHANNEL_ID');
let streamerRoleId = env('STREAMER_ROLE_ID');
let streamAnnouncementChannelId = env('STREAM_ANNOUNCEMENT_CHANNEL_ID');
let portalUpdateChannelId = env('PORTAL_UPDATE_CHANNEL_ID', '1318952518310694942');
let portalAnnouncementChannelId = env('PORTAL_ANNOUNCEMENT_CHANNEL_ID', '1318951853693603860');
let systemAlertChannelId = env('SYSTEM_ALERT_CHANNEL_ID', '1523451842170847393');
let systemAlertDeveloperRoleId = env('SYSTEM_ALERT_DEVELOPER_ROLE_ID', '1264697741049597972');
let devInstallerApprovalUserId = env('DEV_INSTALLER_APPROVAL_USER_ID', '689071933098426389');
const portalInternalBaseUrl = env('PORTAL_INTERNAL_BASE_URL', 'http://127.0.0.1:3000');
let allowedRoles = env('ALLOWED_ROLES')
  .split(',')
  .map((role) => role.trim())
  .filter(Boolean);
let extraProtectedModerationRoleIds = [];

const ntfyAlertCooldowns = new Map();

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

function ntfyAlertEndpoint() {
  const explicitUrl = env('NTFY_ALERT_URL', env('NTFY_TOPIC_URL'));
  if (explicitUrl) return explicitUrl;
  const topic = readSecretValue(process.env.NTFY_ALERT_TOPIC || process.env.NTFY_TOPIC, process.env.NTFY_ALERT_TOPIC_FILE || process.env.NTFY_TOPIC_FILE);
  if (!topic) return '';
  const server = env('NTFY_SERVER', env('NTFY_ALERT_SERVER', 'https://ntfy.sh')).replace(/\/+$/, '');
  return `${server}/${encodeURIComponent(topic)}`;
}

function ntfyAlertHeaders(title, options = {}) {
  const headers = {
    'Content-Type': 'text/plain; charset=utf-8',
    Title: String(options.title || `Legacy: ${title || 'Kritisk händelse'}`).slice(0, 120),
    Priority: env('NTFY_ALERT_PRIORITY', 'urgent'),
    Tags: env('NTFY_ALERT_TAGS', 'rotating_light,warning')
  };
  const token = readSecretValue(process.env.NTFY_TOKEN || process.env.NTFY_ALERT_TOKEN, process.env.NTFY_TOKEN_FILE || process.env.NTFY_ALERT_TOKEN_FILE);
  if (token) {
    headers.Authorization = token.toLowerCase().startsWith('bearer ') ? token : `Bearer ${token}`;
  } else if (process.env.NTFY_USERNAME && process.env.NTFY_PASSWORD) {
    headers.Authorization = `Basic ${Buffer.from(`${process.env.NTFY_USERNAME}:${process.env.NTFY_PASSWORD}`).toString('base64')}`;
  }
  const clickUrl = env('NTFY_ALERT_CLICK_URL', env('PUBLIC_BASE_URL'));
  if (clickUrl) headers.Click = clickUrl;
  return headers;
}

async function sendNtfyCriticalAlert(title, description, options = {}) {
  const endpoint = ntfyAlertEndpoint();
  if (!endpoint) return { sent: false, reason: 'NTFY_ALERT_TOPIC eller NTFY_ALERT_URL saknas' };
  const cooldownKey = String(options.cooldownKey || title || 'critical').trim().toLowerCase();
  const cooldownMs = Math.max(60_000, Number(env('NTFY_ALERT_COOLDOWN_MS', String(10 * 60_000))));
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

const required = [
  ['DISCORD_BOT_TOKEN (eller DISCORD_TOKEN)', token],
  ['DISCORD_GUILD_ID (eller GUILD_ID)', guildId],
];

const missing = required.filter(([, value]) => !value).map(([key]) => key);
if (missing.length) {
  console.error(`Missing required .env values: ${missing.join(', ')}`);
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildInvites,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildPresences,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.GuildMember],
});

const invites = new Map();
const announcedStreams = new Set();
const recentJoins = [];
const recentBans = [];
const automodRecentMessages = new Map();
let lastRaidAlertAt = 0;
let lastSystemAlertAt = 0;
let portalBotConfig = {};
let portalBotConfigUpdatedAt = '';
let portalStatusDataCache = { expiresAt: 0, value: null };
let presenceRotationIndex = 0;
let presenceRefreshTimer = null;

function splitCsv(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function configValue(section, key, fallback) {
  const value = portalBotConfig?.[section]?.[key];
  return value === undefined || value === null || value === '' ? fallback : value;
}

function configBool(section, key, fallback = false) {
  const value = portalBotConfig?.[section]?.[key];
  return value === undefined || value === null ? fallback : Boolean(value);
}

function configNumber(section, key, fallback, min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER) {
  const parsed = Number.parseInt(portalBotConfig?.[section]?.[key] ?? fallback, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

const PRESET_BAD_WORDS = Object.freeze([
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

function protectedModerationRoleSet() {
  return new Set([
    ...env('OWNER_ROLE_IDS').split(','),
    ...env('ADMIN_ROLE_IDS').split(','),
    ...env('STAFF_ROLE_IDS').split(','),
    ...env('DEV_ROLE_IDS').split(','),
    ...env('DEVELOPER_ROLE_IDS').split(','),
    staffRoleId,
    developerRoleId,
    ...extraProtectedModerationRoleIds
  ].map((value) => value.trim()).filter(Boolean));
}

function whitelistRoleIdSet() {
  return new Set([
    env('WHITELIST_ROLE_ID'),
    ...env('WHITELIST_ROLE_IDS').split(',').map((value) => value.trim()),
    ...splitCsv(portalBotConfig?.roles?.whitelistRoleIdsCsv)
  ].filter(Boolean));
}

function commandEnabled(key, fallback = true) {
  return configBool('commands', key, fallback);
}

function applyPortalBotConfig(config = {}) {
  portalBotConfig = config && typeof config === 'object' ? config : {};
  logChannelId = configValue('channels', 'logChannelId', configValue('moderation', 'logChannelId', logChannelId));
  welcomeChannelId = configValue('channels', 'welcomeChannelId', configValue('welcome', 'channelId', welcomeChannelId));
  healthAlertChannelId = configValue('channels', 'healthAlertChannelId', healthAlertChannelId || logChannelId);
  statusChannelId = configValue('channels', 'statusChannelId', statusChannelId);
  ticketChannelId = configValue('channels', 'ticketChannelId', ticketChannelId);
  ticketCategoryId = configValue('channels', 'ticketCategoryId', ticketCategoryId);
  transcriptLogChannelId = configValue('channels', 'transcriptLogChannelId', transcriptLogChannelId);
  portalUpdateChannelId = configValue('channels', 'portalUpdateChannelId', portalUpdateChannelId);
  portalAnnouncementChannelId = configValue('channels', 'portalAnnouncementChannelId', portalAnnouncementChannelId);
  systemAlertChannelId = configValue('channels', 'systemAlertChannelId', systemAlertChannelId);
  streamAnnouncementChannelId = configValue('channels', 'streamAnnouncementChannelId', streamAnnouncementChannelId);
  tempCategoryChannelId = configValue('tempvoices', 'categoryId', tempCategoryChannelId);
  lobbyChannelId = configValue('tempvoices', 'lobbyChannelId', lobbyChannelId);
  staffRoleId = configValue('roles', 'staffRoleId', staffRoleId);
  developerRoleId = configValue('roles', 'developerRoleId', developerRoleId);
  streamerRoleId = configValue('roles', 'streamerRoleId', streamerRoleId);
  systemAlertDeveloperRoleId = configValue('roles', 'systemAlertDeveloperRoleId', systemAlertDeveloperRoleId);
  devInstallerApprovalUserId = configValue('roles', 'devInstallerApprovalUserId', devInstallerApprovalUserId);
  allowedRoles = [
    ...splitCsv(env('ALLOWED_ROLES')),
    ...splitCsv(portalBotConfig?.roles?.allowedRoleIdsCsv),
    staffRoleId,
    developerRoleId
  ].filter(Boolean);
  extraProtectedModerationRoleIds = splitCsv(portalBotConfig?.roles?.protectedRoleIdsCsv);
  emergencyTicketsEnabled = configBool('emergencyTickets', 'enabled', emergencyTicketsEnabled);

  if (client.isReady()) {
    applyBotPresence().catch((error) => console.warn('Could not apply bot presence:', error.message));
    schedulePresenceRefresh();
  }
}

async function refreshPortalBotConfig() {
  const secret = env('LEGACY_BOT_API_SECRET', env('SESSION_SECRET'));
  if (!secret) return false;
  try {
    const response = await fetch(`${portalInternalBaseUrl.replace(/\/+$/, '')}/api/internal/discord-bot/config`, {
      headers: { 'X-Legacy-Bot-Secret': secret },
      signal: AbortSignal.timeout(8000)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `Portalen svarade ${response.status}`);
    const nextUpdatedAt = payload.updatedAt || '';
    if (nextUpdatedAt !== portalBotConfigUpdatedAt) {
      portalBotConfigUpdatedAt = nextUpdatedAt;
      applyPortalBotConfig(payload.config || {});
      console.log(`Discord bot config loaded from portal${portalBotConfigUpdatedAt ? ` (${portalBotConfigUpdatedAt})` : ''}.`);
    }
    return true;
  } catch (error) {
    console.warn('Could not load Discord bot config from portal:', error.message);
    return false;
  }
}

async function fetchPortalStatusData() {
  if (portalStatusDataCache.value && portalStatusDataCache.expiresAt > Date.now()) return portalStatusDataCache.value;
  const secret = env('LEGACY_BOT_API_SECRET', env('SESSION_SECRET'));
  if (!secret) return portalStatusDataCache.value || {};
  try {
    const response = await fetch(`${portalInternalBaseUrl.replace(/\/+$/, '')}/api/internal/discord-bot/status-data`, {
      headers: { 'X-Legacy-Bot-Secret': secret },
      signal: AbortSignal.timeout(5000)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `Portalen svarade ${response.status}`);
    portalStatusDataCache = { value: payload, expiresAt: Date.now() + 15_000 };
    return payload;
  } catch (error) {
    return portalStatusDataCache.value || {};
  }
}

function relativePresenceTime(value) {
  const timestamp = value ? new Date(value).getTime() : 0;
  if (!Number.isFinite(timestamp) || timestamp <= 0) return '';
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 60) return 'nyss';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min sen`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} tim sen`;
  return `${Math.floor(hours / 24)} d sen`;
}

function renderPresenceTemplate(templateKey, data) {
  const fivem = data?.fivem || {};
  const tickets = data?.tickets || {};
  const latestPush = data?.gitea?.latestPush || {};
  const pushText = latestPush?.ok
    ? `${latestPush.message || 'Push'}${latestPush.pushedAt ? ` · ${relativePresenceTime(latestPush.pushedAt)}` : ''}`
    : 'Ingen push hittad';
  const replacements = {
    players: String(Number(fivem.players || 0)),
    maxPlayers: String(Number(fivem.maxPlayers || 0)),
    staffTickets: String(Number(tickets.staffOpen || 0)),
    giteaLastPush: pushText
  };
  const templates = {
    custom: String(configValue('status', 'presenceText', 'Legacy Roleplay')),
    players: '{players}/{maxPlayers} spelare online',
    staffTickets: '{staffTickets} öppna stafftickets',
    giteaLastPush: 'Senaste push: {giteaLastPush}'
  };
  let text = templates[templateKey] || templates.custom;
  for (const [key, value] of Object.entries(replacements)) {
    text = text.replaceAll(`{${key}}`, value);
  }
  return text.replace(/\s+/g, ' ').trim().slice(0, 120) || 'Legacy Roleplay';
}

function schedulePresenceRefresh() {
  if (presenceRefreshTimer) clearTimeout(presenceRefreshTimer);
  const seconds = configNumber('status', 'rotationSeconds', 30, 15, 300);
  presenceRefreshTimer = setTimeout(() => {
    applyBotPresence().catch((error) => console.warn('Could not apply bot presence:', error.message));
    schedulePresenceRefresh();
  }, seconds * 1000);
  presenceRefreshTimer.unref();
}

async function applyBotPresence() {
  if (!client.user) return;
  if (!configBool('status', 'enabled', true)) {
    client.user.setPresence({ activities: [], status: 'online' });
    return;
  }
  const typeMap = {
    playing: ActivityType.Playing,
    watching: ActivityType.Watching,
    listening: ActivityType.Listening,
    competing: ActivityType.Competing
  };
  const type = typeMap[String(configValue('status', 'presenceType', 'watching')).toLowerCase()] || ActivityType.Watching;
  const selectedTemplates = splitCsv(configValue('status', 'presenceTemplatesCsv', 'custom'))
    .filter((key) => ['custom', 'players', 'staffTickets', 'giteaLastPush'].includes(key));
  const templates = selectedTemplates.length ? selectedTemplates : ['custom'];
  const templateKey = configBool('status', 'rotatePresence', false)
    ? templates[presenceRotationIndex++ % templates.length]
    : templates[0];
  const data = templateKey === 'custom' && !String(configValue('status', 'presenceText', '')).includes('{')
    ? {}
    : await fetchPortalStatusData();
  const name = renderPresenceTemplate(templateKey, data);
  client.user.setPresence({ activities: [{ name, type }], status: 'online' });
}

async function detectRaid(kind, memberOrBan) {
  if (!configBool('health', 'enabled', true)) return;
  const now = Date.now();
  const windowMs = configNumber('health', 'antiRaidWindowSeconds', Math.max(10, Number(env('ANTI_RAID_WINDOW_SECONDS', '60'))), 10, 3600) * 1000;
  const list = kind === 'join' ? recentJoins : recentBans;
  list.push({
    at: now,
    id: memberOrBan.id,
    young: kind === 'join' && now - memberOrBan.user.createdTimestamp < 7 * 24 * 60 * 60 * 1000
  });
  while (list[0]?.at < now - windowMs) list.shift();
  const limit = kind === 'join'
    ? configNumber('health', 'antiRaidJoinLimit', Math.max(2, Number(env('ANTI_RAID_JOIN_LIMIT', '8'))), 2, 200)
    : configNumber('health', 'antiRaidBanLimit', Math.max(2, Number(env('ANTI_RAID_BAN_LIMIT', '5'))), 2, 200);
  const youngCount = recentJoins.filter((entry) => entry.at >= now - windowMs && entry.young).length;
  if (list.length < limit && youngCount < Math.max(3, Math.ceil(limit / 2))) return;
  if (now - lastRaidAlertAt < 30_000) return;
  lastRaidAlertAt = now;
  const channel = await fetchChannel(healthAlertChannelId || logChannelId);
  if (!channel) return;
  await channel.send({
    content: '@here',
    embeds: [new EmbedBuilder()
      .setTitle('⚠️ Möjlig raid upptäckt')
      .setDescription(kind === 'join'
        ? `${list.length} joins på ${Math.round(windowMs / 1000)} sekunder. ${youngCount} konton är yngre än 7 dagar.`
        : `${list.length} bans på ${Math.round(windowMs / 1000)} sekunder.`)
      .setColor(0xff3b30)
      .setTimestamp()],
    allowedMentions: { parse: ['everyone'] }
  });
}

const commands = [
  {
    name: 'ban',
    description: 'Stäng av en användare',
    options: [
      { name: 'user', type: 6, description: 'Användaren som ska stängas av', required: true },
      { name: 'reason', type: 3, description: 'Anledning till avstängningen', required: false },
    ],
  },
  {
    name: 'kick',
    description: 'Sparka ut en användare',
    options: [
      { name: 'user', type: 6, description: 'Användaren som ska sparkas ut', required: true },
      { name: 'reason', type: 3, description: 'Anledning till utkastningen', required: false },
    ],
  },
  {
    name: 'timeout',
    description: 'Tidsbegränsa en användare',
    options: [
      { name: 'user', type: 6, description: 'Användaren som ska tidsbegränsas', required: true },
      { name: 'duration', type: 4, description: 'Längd i sekunder', required: true },
      { name: 'reason', type: 3, description: 'Anledning till tidsbegränsningen', required: false },
    ],
  },
  {
    name: 'clear',
    description: 'Clear messages in this channel',
    options: [{ name: 'amount', type: 4, description: '1–100 meddelanden', required: true }],
  },
  { name: 'setup', description: 'Create Legacy bot channels and status messages' },
  { name: 'tempvoice_setup', description: 'Skapa TempVoice kategori, lobby och kontrollpanel automatiskt' },
  { name: 'status', description: 'Show portal, FiveM and database health' },
  { name: 'tickets_start', description: 'Start emergency Discord tickets if the website is unavailable' },
  { name: 'tickets_stop', description: 'Stop emergency Discord tickets when the website works again' },
  {
    name: 'embed',
    description: 'Send a custom embed with text and images',
    options: [
      { name: 'kanal', type: 7, description: 'Textkanalen där meddelandet ska skickas', required: true, channel_types: [0, 5] },
      { name: 'rubrik', type: 3, description: 'Meddelandets rubrik', required: true, max_length: 256 },
      { name: 'text', type: 3, description: 'Meddelandets text', required: true, max_length: 4000 },
      { name: 'bild', type: 11, description: 'Ladda upp en stor bild', required: false },
      { name: 'bild_url', type: 3, description: 'Webbadress till stor bild', required: false },
      { name: 'miniatyr', type: 11, description: 'Ladda upp en miniatyrbild', required: false },
      { name: 'farg', type: 3, description: 'Hexfärg, exempelvis #3b82f6', required: false },
      { name: 'footer', type: 3, description: 'Sidfotstext', required: false, max_length: 2048 },
      { name: 'header', type: 3, description: 'Liten rubrik eller avsändare', required: false, max_length: 256 },
      { name: 'header_icon', type: 11, description: 'Ladda upp en rubrikikon', required: false }
    ]
  },
  { name: 'invites', description: 'Show the top inviters in the server' },
  {
    name: 'discordid',
    description: 'Visa ditt eller en annan användares Discord-ID',
    options: [
      { name: 'user', type: 6, description: 'Användare att hämta Discord-ID för', required: false }
    ]
  },
  { name: 'ping', description: 'Check bot latency' },
];

function hasPermission(member) {
  if (!member) return false;
  if (member.permissions?.has(PermissionsBitField.Flags.Administrator)) return true;
  return allowedRoles.some((roleId) => member.roles.cache.has(roleId));
}

function canClaimTicket(member) {
  if (!member) return false;
  if (hasPermission(member)) return true;
  if ([staffRoleId, developerRoleId].filter(Boolean).some((roleId) => member.roles.cache.has(roleId))) return true;
  return hasMenuPermission(member, 'tickets');
}

function hasRoleFromCsv(member, value) {
  if (!member) return false;
  return splitCsv(value).some((roleId) => member.roles.cache.has(roleId));
}

function hasMenuPermission(member, menu, fallback = false) {
  if (!member) return Boolean(fallback);
  if (configBool('menus', 'allowAdministrators', true) && member.permissions?.has(PermissionsBitField.Flags.Administrator)) return true;
  const fieldByMenu = {
    tempvoice: 'tempvoiceManagerRoleIdsCsv',
    tickets: 'ticketManagerRoleIdsCsv',
    setup: 'setupRoleIdsCsv',
    moderation: 'moderationRoleIdsCsv',
    embed: 'embedRoleIdsCsv'
  };
  const field = fieldByMenu[menu];
  if (field && hasRoleFromCsv(member, portalBotConfig?.menus?.[field])) return true;
  return Boolean(fallback);
}

function normalizeAutomodText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

function parseAutomodWordList(value) {
  return String(value || '')
    .split(/[\n,;]+/)
    .map((item) => normalizeAutomodText(item))
    .filter((item) => item.length >= 2);
}

function automodWordList() {
  const configuredPresetWords = portalBotConfig?.automod?.presetBadWordsCsv;
  const presetWords = configuredPresetWords === undefined || configuredPresetWords === null
    ? PRESET_BAD_WORDS
    : parseAutomodWordList(configuredPresetWords);
  const preset = configBool('automod', 'presetBadWordsFilter', true) ? presetWords : [];
  return [...new Set([
    ...preset.map((item) => normalizeAutomodText(item)),
    ...parseAutomodWordList(configValue('automod', 'badWordsList', ''))
  ].filter((item) => item.length >= 2))];
}

function automodBanWordList() {
  return [...new Set(parseAutomodWordList(configValue('automod', 'badWordsBanList', '')))];
}

function matchesAutomodWords(content, words, mode = 'word') {
  if (!words.length) return false;
  const normalized = normalizeAutomodText(content);
  if (!normalized) return false;
  if (mode === 'contains') return words.some((word) => normalized.includes(word));
  const tokens = new Set(normalized.split(/[^a-z0-9åäö]+/i).filter(Boolean));
  return words.some((word) => {
    if (word.includes(' ')) return normalized.includes(word);
    return tokens.has(word);
  });
}

function hasBadWord(content) {
  if (!configBool('automod', 'badWordsFilter', false)) return false;
  const words = automodWordList();
  const mode = String(configValue('automod', 'badWordsMatchMode', 'word')).toLowerCase();
  return matchesAutomodWords(content, words, mode);
}

function hasAutomodBanWord(content) {
  if (!configBool('automod', 'badWordsBanFilter', false)) return false;
  return matchesAutomodWords(content, automodBanWordList(), 'word');
}

function levenshteinDistance(a, b) {
  if (a === b) return 0;
  if (!a) return b.length;
  if (!b) return a.length;
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  const current = new Array(b.length + 1);
  for (let i = 1; i <= a.length; i += 1) {
    current[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    for (let j = 0; j <= b.length; j += 1) previous[j] = current[j];
  }
  return previous[b.length];
}

function similarityPercent(a, b) {
  if (a === b) return 100;
  const maxLength = Math.max(a.length, b.length);
  if (!maxLength) return 100;
  if (maxLength < 4) return a === b ? 100 : 0;
  const distance = levenshteinDistance(a, b);
  return Math.max(0, Math.round((1 - distance / maxLength) * 100));
}

function repeatedTextTriggered(message, content) {
  if (!configBool('automod', 'repeatTextFilter', true)) return false;
  const normalized = normalizeAutomodText(content);
  if (normalized.length < 3) return false;
  const now = Date.now();
  const windowMs = configNumber('automod', 'repeatTextWindowSeconds', 30, 5, 300) * 1000;
  const limit = configNumber('automod', 'repeatTextLimit', 3, 2, 20);
  const threshold = configNumber('automod', 'repeatTextSimilarity', 90, 60, 100);
  const key = `${message.guild.id}:${message.author.id}`;
  const previous = (automodRecentMessages.get(key) || []).filter((entry) => now - entry.at <= windowMs);
  const similarCount = previous.filter((entry) => similarityPercent(normalized, entry.text) >= threshold).length + 1;
  previous.push({ text: normalized, at: now });
  automodRecentMessages.set(key, previous.slice(-30));
  if (automodRecentMessages.size > 5000) {
    for (const [cacheKey, entries] of automodRecentMessages.entries()) {
      const fresh = entries.filter((entry) => now - entry.at <= windowMs);
      if (fresh.length) automodRecentMessages.set(cacheKey, fresh);
      else automodRecentMessages.delete(cacheKey);
    }
  }
  return similarCount >= limit;
}

function countMessageEmojis(content) {
  const custom = String(content || '').match(/<a?:[a-z0-9_]+:\d+>/gi)?.length || 0;
  const unicode = String(content || '').match(/\p{Extended_Pictographic}/gu)?.length || 0;
  return custom + unicode;
}

function automodIgnored(message) {
  const ignoredChannels = new Set(splitCsv(configValue('automod', 'ignoredChannelIdsCsv', '')));
  if (ignoredChannels.has(message.channel.id) || (message.channel.parentId && ignoredChannels.has(message.channel.parentId))) return true;
  return hasRoleFromCsv(message.member, configValue('automod', 'ignoredRoleIdsCsv', ''));
}

async function fetchChannel(id) {
  if (!id) return null;
  try {
    return await client.channels.fetch(id);
  } catch {
    return null;
  }
}

async function logAction(title, fields, color = 0x00ae86) {
  const channel = await fetchChannel(logChannelId);
  if (!channel) return;
  const embed = new EmbedBuilder().setTitle(title).addFields(fields).setColor(color).setTimestamp();
  await channel.send({ embeds: [embed] }).catch(console.error);
}

const runtimeConfigPath = path.join(__dirname, 'runtime-config.json');
try {
  const saved = JSON.parse(fs.readFileSync(runtimeConfigPath, 'utf8'));
  logChannelId = saved.logChannelId || logChannelId;
  welcomeChannelId = welcomeChannelId || saved.welcomeChannelId;
  healthAlertChannelId = saved.healthAlertChannelId || healthAlertChannelId;
  statusChannelId = saved.statusChannelId || statusChannelId;
  ticketChannelId = saved.ticketChannelId || ticketChannelId;
  ticketCategoryId = saved.ticketCategoryId || ticketCategoryId;
  transcriptLogChannelId = saved.transcriptLogChannelId || transcriptLogChannelId;
  lobbyChannelId = saved.lobbyChannelId || lobbyChannelId;
  tempCategoryChannelId = saved.tempCategoryChannelId || tempCategoryChannelId;
  tempVoicePanelChannelId = saved.tempVoicePanelChannelId || tempVoicePanelChannelId;
  emergencyTicketsEnabled = Boolean(saved.emergencyTicketsEnabled);
} catch {}

function saveRuntimeConfig() {
  fs.writeFileSync(runtimeConfigPath, JSON.stringify({
    logChannelId,
    welcomeChannelId,
    healthAlertChannelId,
    statusChannelId,
    ticketChannelId,
    ticketCategoryId,
    transcriptLogChannelId,
    lobbyChannelId,
    tempCategoryChannelId,
    tempVoicePanelChannelId,
    emergencyTicketsEnabled
  }, null, 2));
}

async function ensureTextChannel(guild, name, parent) {
  const existing = guild.channels.cache.find(
    (channel) => channel.type === ChannelType.GuildText && channel.name === name
  );
  return existing || guild.channels.create({ name, type: ChannelType.GuildText, parent });
}


async function ensureCategory(guild, name) {
  let category = guild.channels.cache.find(
    (channel) => channel.type === ChannelType.GuildCategory && channel.name === name
  );
  if (!category) category = await guild.channels.create({ name, type: ChannelType.GuildCategory });
  return category;
}

async function ensureVoiceChannel(guild, name, parent, options = {}) {
  const existing = guild.channels.cache.find(
    (channel) => channel.type === ChannelType.GuildVoice && channel.name === name && channel.parentId === parent
  );
  if (existing) return existing;
  return guild.channels.create({ name, type: ChannelType.GuildVoice, parent, ...options });
}

const tempVoiceStatePath = path.join(__dirname, 'tempvoice-state.json');

function readTempVoiceState() {
  try {
    return JSON.parse(fs.readFileSync(tempVoiceStatePath, 'utf8'));
  } catch {
    return { channels: {} };
  }
}

function writeTempVoiceState(state) {
  fs.writeFileSync(tempVoiceStatePath, JSON.stringify(state, null, 2));
}

function getTempVoiceRecord(channelId) {
  return readTempVoiceState().channels[channelId] || null;
}

function setTempVoiceRecord(channelId, record) {
  const state = readTempVoiceState();
  state.channels[channelId] = { ...(state.channels[channelId] || {}), ...record, updatedAt: Date.now() };
  writeTempVoiceState(state);
}

function deleteTempVoiceRecord(channelId) {
  const state = readTempVoiceState();
  delete state.channels[channelId];
  writeTempVoiceState(state);
}

function extractDiscordId(value) {
  return String(value || '').match(/\d{17,20}/)?.[0] || '';
}

function buildTempVoicePanel() {
  const embed = new EmbedBuilder()
    .setTitle('🎙️ Legacy TempVoice')
    .setDescription([
      '**Så funkar det:**',
      `1. Gå in i **➕ Skapa röstkanal**.`,
      '2. Botten skapar ett privat röst-rum åt dig.',
      '3. Använd knapparna här för att styra rummet medan du sitter i det.',
      '',
      '**Kontroller:** lås, lås upp, dölj, visa, byt namn, sätt limit, tillåt/blockera/kicka användare, claim och radera.'
    ].join('\n'))
    .setColor(0x7197c4)
    .setFooter({ text: 'Legacy Roleplay • TempVoice Control Panel' })
    .setTimestamp();

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('tempvoice_lock').setLabel('Lås').setEmoji('🔒').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('tempvoice_unlock').setLabel('Lås upp').setEmoji('🔓').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('tempvoice_hide').setLabel('Dölj').setEmoji('👻').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('tempvoice_show').setLabel('Visa').setEmoji('👁️').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('tempvoice_claim').setLabel('Claim').setEmoji('👑').setStyle(ButtonStyle.Primary)
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('tempvoice_rename').setLabel('Byt namn').setEmoji('✏️').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('tempvoice_limit').setLabel('Limit').setEmoji('👥').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('tempvoice_permit').setLabel('Tillåt').setEmoji('✅').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('tempvoice_reject').setLabel('Blockera').setEmoji('🚫').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('tempvoice_kick').setLabel('Kasta ut').setEmoji('🦶').setStyle(ButtonStyle.Danger)
  );

  const row3 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('tempvoice_delete').setLabel('Radera kanal').setEmoji('🗑️').setStyle(ButtonStyle.Danger)
  );

  return { embeds: [embed], components: [row1, row2, row3] };
}

async function sendTempVoicePanel(channel) {
  if (!channel?.isTextBased()) return;
  const messages = await channel.messages.fetch({ limit: 25 }).catch(() => null);
  const oldPanels = messages?.filter(
    (message) => message.author.id === client.user.id && message.embeds[0]?.title === '🎙️ Legacy TempVoice'
  );
  if (oldPanels) {
    for (const message of oldPanels.values()) await message.delete().catch(() => null);
  }
  await channel.send(buildTempVoicePanel());
}

async function setupTempVoiceSystem(guild) {
  const category = tempCategoryChannelId
    ? await fetchChannel(tempCategoryChannelId).then((channel) => channel || ensureCategory(guild, 'LEGACY TEMPVOICE'))
    : await ensureCategory(guild, 'LEGACY TEMPVOICE');
  const panel = await ensureTextChannel(guild, 'tempvoice-panel', category.id);
  const lobby = lobbyChannelId
    ? await fetchChannel(lobbyChannelId).then((channel) => channel || ensureVoiceChannel(guild, '➕ Skapa röstkanal', category.id, {
      permissionOverwrites: [
        { id: guild.roles.everyone.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.Connect] }
      ]
    }))
    : await ensureVoiceChannel(guild, '➕ Skapa röstkanal', category.id, {
    permissionOverwrites: [
      { id: guild.roles.everyone.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.Connect] }
    ]
  });

  tempCategoryChannelId = category.id;
  tempVoicePanelChannelId = panel.id;
  lobbyChannelId = lobby.id;
  saveRuntimeConfig();
  await sendTempVoicePanel(panel);
  return { category, panel, lobby };
}

function tempVoiceChannelFor(member) {
  const channel = member?.voice?.channel;
  if (!channel) return null;
  if (channel.type !== ChannelType.GuildVoice) return null;
  if (!tempCategoryChannelId || channel.parentId !== tempCategoryChannelId) return null;
  if (channel.id === lobbyChannelId) return null;
  return channel;
}

async function getTempVoiceOwnerMember(guild, channel) {
  const record = getTempVoiceRecord(channel.id);
  if (!record?.ownerId) return null;
  return guild.members.fetch(record.ownerId).catch(() => null);
}

function canManageTempVoice(member, channel) {
  if (!member || !channel) return false;
  if (hasPermission(member)) return true;
  if (hasMenuPermission(member, 'tempvoice')) return true;
  const record = getTempVoiceRecord(channel.id);
  if (record?.ownerId === member.id) return true;
  return channel.permissionOverwrites.cache.get(member.id)?.allow.has(PermissionsBitField.Flags.ManageChannels) || false;
}

async function requireManagedTempVoice(interaction) {
  const member = interaction.member;
  const channel = tempVoiceChannelFor(member);
  if (!channel) {
    await interaction.reply({ content: 'Du måste sitta i din TempVoice-kanal för att använda panelen.', ephemeral: true });
    return null;
  }
  if (!canManageTempVoice(member, channel)) {
    await interaction.reply({ content: 'Du äger inte denna TempVoice-kanal. Använd Claim om ägaren har lämnat.', ephemeral: true });
    return null;
  }
  return channel;
}

async function showTempVoiceUserModal(interaction, customId, title, label, placeholder) {
  const modal = new ModalBuilder().setCustomId(customId).setTitle(title);
  const input = new TextInputBuilder()
    .setCustomId('user')
    .setLabel(label)
    .setPlaceholder(placeholder)
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(100);
  modal.addComponents(new ActionRowBuilder().addComponents(input));
  return interaction.showModal(modal);
}

async function handleTempVoiceButton(interaction) {
  const id = interaction.customId;

  if (id === 'tempvoice_rename') {
    if (!configBool('tempvoices', 'allowUserRename', true)) {
      return interaction.reply({ content: 'Namnbyte är avstängt i botconfig.', ephemeral: true });
    }
    const channel = tempVoiceChannelFor(interaction.member);
    if (!channel || !canManageTempVoice(interaction.member, channel)) {
      return interaction.reply({ content: 'Du måste äga en TempVoice-kanal för att byta namn.', ephemeral: true });
    }
    const modal = new ModalBuilder().setCustomId('tempvoice_modal_rename').setTitle('Byt namn på TempVoice');
    const input = new TextInputBuilder()
      .setCustomId('name')
      .setLabel('Nytt kanalnamn')
      .setPlaceholder('Exempel: Melvins rum')
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setMinLength(2)
      .setMaxLength(32);
    modal.addComponents(new ActionRowBuilder().addComponents(input));
    return interaction.showModal(modal);
  }

  if (id === 'tempvoice_limit') {
    if (!configBool('tempvoices', 'allowUserLimitEdit', true)) {
      return interaction.reply({ content: 'Limit-ändring är avstängd i botconfig.', ephemeral: true });
    }
    const channel = tempVoiceChannelFor(interaction.member);
    if (!channel || !canManageTempVoice(interaction.member, channel)) {
      return interaction.reply({ content: 'Du måste äga en TempVoice-kanal för att sätta limit.', ephemeral: true });
    }
    const modal = new ModalBuilder().setCustomId('tempvoice_modal_limit').setTitle('Sätt användargräns');
    const input = new TextInputBuilder()
      .setCustomId('limit')
      .setLabel('Antal platser, 0 = ingen gräns')
      .setPlaceholder('Exempel: 5')
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setMaxLength(2);
    modal.addComponents(new ActionRowBuilder().addComponents(input));
    return interaction.showModal(modal);
  }

  if (id === 'tempvoice_permit') {
    const channel = await requireManagedTempVoice(interaction);
    if (!channel) return;
    return showTempVoiceUserModal(interaction, 'tempvoice_modal_permit', 'Tillåt användare', 'User ID eller mention', '@användare eller 123456789');
  }

  if (id === 'tempvoice_reject') {
    const channel = await requireManagedTempVoice(interaction);
    if (!channel) return;
    return showTempVoiceUserModal(interaction, 'tempvoice_modal_reject', 'Blockera användare', 'User ID eller mention', '@användare eller 123456789');
  }

  if (id === 'tempvoice_kick') {
    const channel = await requireManagedTempVoice(interaction);
    if (!channel) return;
    return showTempVoiceUserModal(interaction, 'tempvoice_modal_kick', 'Kasta ut användare', 'User ID eller mention', '@användare eller 123456789');
  }

  const channel = id === 'tempvoice_claim' ? tempVoiceChannelFor(interaction.member) : await requireManagedTempVoice(interaction);
  if (!channel) return;

  if (id === 'tempvoice_lock') {
    await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { Connect: false });
    setTempVoiceRecord(channel.id, { locked: true });
    return interaction.reply({ content: `🔒 ${channel} är låst.`, ephemeral: true });
  }

  if (id === 'tempvoice_unlock') {
    await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { Connect: true, ViewChannel: true });
    setTempVoiceRecord(channel.id, { locked: false, hidden: false });
    return interaction.reply({ content: `🔓 ${channel} är upplåst.`, ephemeral: true });
  }

  if (id === 'tempvoice_hide') {
    await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { ViewChannel: false });
    setTempVoiceRecord(channel.id, { hidden: true });
    return interaction.reply({ content: `👻 ${channel} är dold.`, ephemeral: true });
  }

  if (id === 'tempvoice_show') {
    await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { ViewChannel: true });
    setTempVoiceRecord(channel.id, { hidden: false });
    return interaction.reply({ content: `👁️ ${channel} visas igen.`, ephemeral: true });
  }

  if (id === 'tempvoice_claim') {
    const currentOwner = await getTempVoiceOwnerMember(interaction.guild, channel);
    if (currentOwner && channel.members.has(currentOwner.id) && !hasPermission(interaction.member)) {
      return interaction.reply({ content: `Ägaren ${currentOwner} är fortfarande i kanalen.`, ephemeral: true });
    }
    await channel.permissionOverwrites.edit(interaction.member.id, {
      ManageChannels: true,
      MuteMembers: true,
      DeafenMembers: true,
      MoveMembers: true,
      Connect: true,
      ViewChannel: true,
      Speak: true,
      Stream: true,
      UseVAD: true
    });
    setTempVoiceRecord(channel.id, { ownerId: interaction.member.id });
    return interaction.reply({ content: `👑 Du äger nu ${channel}.`, ephemeral: true });
  }

  if (id === 'tempvoice_delete') {
    deleteTempVoiceRecord(channel.id);
    await interaction.reply({ content: `🗑️ Raderar ${channel.name}.`, ephemeral: true });
    return channel.delete().catch(console.error);
  }
}

async function handleTempVoiceModal(interaction) {
  const channel = await requireManagedTempVoice(interaction);
  if (!channel) return;

  if (interaction.customId === 'tempvoice_modal_rename') {
    const name = interaction.fields.getTextInputValue('name').trim().replace(/[\n\r]/g, ' ').slice(0, 32);
    await channel.setName(name);
    setTempVoiceRecord(channel.id, { name });
    return interaction.reply({ content: `✏️ Kanalnamnet är nu **${name}**.`, ephemeral: true });
  }

  if (interaction.customId === 'tempvoice_modal_limit') {
    const raw = interaction.fields.getTextInputValue('limit').trim();
    const limit = Number(raw);
    if (!Number.isInteger(limit) || limit < 0 || limit > 99) {
      return interaction.reply({ content: 'Limit måste vara ett heltal mellan 0 och 99.', ephemeral: true });
    }
    await channel.setUserLimit(limit);
    setTempVoiceRecord(channel.id, { userLimit: limit });
    return interaction.reply({ content: limit === 0 ? '👥 Användargränsen är borttagen.' : `👥 Användargränsen är satt till **${limit}**.`, ephemeral: true });
  }

  const userId = extractDiscordId(interaction.fields.getTextInputValue('user'));
  if (!userId) return interaction.reply({ content: 'Jag hittade inget giltigt Discord-ID eller mention.', ephemeral: true });
  const member = await interaction.guild.members.fetch(userId).catch(() => null);
  if (!member) return interaction.reply({ content: 'Jag hittade inte den användaren i servern.', ephemeral: true });

  if (interaction.customId === 'tempvoice_modal_permit') {
    await channel.permissionOverwrites.edit(member.id, { ViewChannel: true, Connect: true, Speak: true });
    return interaction.reply({ content: `✅ ${member} får nu gå in i ${channel}.`, ephemeral: true });
  }

  if (interaction.customId === 'tempvoice_modal_reject') {
    await channel.permissionOverwrites.edit(member.id, { ViewChannel: false, Connect: false });
    if (member.voice.channelId === channel.id) await member.voice.setChannel(null).catch(() => null);
    return interaction.reply({ content: `🚫 ${member} är blockerad från ${channel}.`, ephemeral: true });
  }

  if (interaction.customId === 'tempvoice_modal_kick') {
    if (member.voice.channelId !== channel.id) {
      return interaction.reply({ content: `${member} sitter inte i din kanal.`, ephemeral: true });
    }
    await member.voice.setChannel(null);
    return interaction.reply({ content: `🦶 ${member} kastades ut från ${channel}.`, ephemeral: true });
  }
}

async function setupLegacyChannels(guild) {
  let category = guild.channels.cache.find(
    (channel) => channel.type === ChannelType.GuildCategory && channel.name === 'LEGACY BOT'
  );
  if (!category) category = await guild.channels.create({ name: 'LEGACY BOT', type: ChannelType.GuildCategory });
  const configuredWelcome = await fetchChannel(welcomeChannelId);
  const [alerts, logs, status, welcome] = await Promise.all([
    ensureTextChannel(guild, 'legacy-alerts', category.id),
    ensureTextChannel(guild, 'legacy-logs', category.id),
    ensureTextChannel(guild, 'legacy-status', category.id),
    configuredWelcome || ensureTextChannel(guild, 'legacy-welcome', category.id)
  ]);
  healthAlertChannelId = alerts.id;
  logChannelId = logs.id;
  statusChannelId = status.id;
  welcomeChannelId = welcome.id;
  saveRuntimeConfig();
  await status.send({
    embeds: [new EmbedBuilder()
      .setTitle('Legacy driftstatus')
      .setDescription('Botten övervakar webbportalen, FiveM och databasen automatiskt.')
      .setColor(0x3b82f6)
      .setTimestamp()]
  });
  await alerts.send('✅ Legacy säkerhetslarm är aktiverade. Health checks, rollfel och anti-raid skickas hit.');
  const tempVoice = await setupTempVoiceSystem(guild);
  return { alerts, logs, status, welcome, tempVoice };
}

async function startEmergencyTickets(guild) {
  let category = guild.channels.cache.find(
    (channel) => channel.type === ChannelType.GuildCategory && channel.name === configValue('emergencyTickets', 'categoryName', 'LEGACY RESERVTICKETS')
  );
  if (!category) {
    category = await guild.channels.create({
      name: configValue('emergencyTickets', 'categoryName', 'LEGACY RESERVTICKETS'),
      type: ChannelType.GuildCategory
    });
  }
  const panel = await ensureTextChannel(guild, configValue('emergencyTickets', 'panelChannelName', 'starta-reservticket'), category.id);
  const transcripts = await ensureTextChannel(guild, configValue('emergencyTickets', 'transcriptsChannelName', 'reservticket-transcripts'), category.id);
  ticketCategoryId = category.id;
  ticketChannelId = panel.id;
  transcriptLogChannelId = transcripts.id;
  emergencyTicketsEnabled = true;
  saveRuntimeConfig();
  await sendTicketMenu();
  return { category, panel, transcripts };
}

async function stopEmergencyTickets() {
  emergencyTicketsEnabled = false;
  saveRuntimeConfig();
  const channel = await fetchChannel(ticketChannelId);
  if (!channel) return;
  const messages = await channel.messages.fetch({ limit: 100 }).catch(() => null);
  const menus = messages?.filter(
    (message) => message.author.id === client.user.id && message.embeds[0]?.title === configValue('emergencyTickets', 'panelTitle', 'Ticket System')
  );
  if (menus) {
    for (const message of menus.values()) await message.delete().catch(() => null);
  }
}

function botPermissionWarnings(guild) {
  const me = guild.members.me;
  if (!me) return ['Botmedlemmen kunde inte hämtas.'];
  const warnings = [];
  const requiredPermissions = [
    ['View Channels', PermissionsBitField.Flags.ViewChannel],
    ['Send Messages', PermissionsBitField.Flags.SendMessages],
    ['Embed Links', PermissionsBitField.Flags.EmbedLinks],
    ['Attach Files', PermissionsBitField.Flags.AttachFiles],
    ['Mention Everyone', PermissionsBitField.Flags.MentionEveryone],
    ['Manage Roles', PermissionsBitField.Flags.ManageRoles],
    ['Manage Channels', PermissionsBitField.Flags.ManageChannels],
    ['Ban Members', PermissionsBitField.Flags.BanMembers],
    ['Kick Members', PermissionsBitField.Flags.KickMembers],
    ['Moderate Members', PermissionsBitField.Flags.ModerateMembers],
    ['Move Members', PermissionsBitField.Flags.MoveMembers],
    ['View Audit Log', PermissionsBitField.Flags.ViewAuditLog]
  ];
  for (const [name, permission] of requiredPermissions) {
    if (!me.permissions.has(permission)) warnings.push(`Saknar behörigheten **${name}**.`);
  }
  const managedRoleIds = [
    env('WHITELIST_ROLE_ID'),
    ...env('WHITELIST_ROLE_IDS').split(',').map((value) => value.trim()),
    staffRoleId,
    developerRoleId
  ].filter(Boolean);
  for (const roleId of managedRoleIds) {
    const role = guild.roles.cache.get(roleId);
    if (role && me.roles.highest.comparePositionTo(role) <= 0) {
      warnings.push(`Botrollen ligger inte över rollen **${role.name}**.`);
    }
  }
  return [...new Set(warnings)];
}

let latestHealth = null;
let previousHealthKey = '';
const portalDownWebhookState = {
  incidentOpen: false,
  lastSentAt: 0
};

function portalDownWebhookUrl() {
  return env(
    'DISCORD_PORTAL_DOWN_WEBHOOK_URL',
    env('DISCORD_SYSTEM_ALERT_WEBHOOK_URL', env('DISCORD_BOT_DOWN_WEBHOOK_URL'))
  );
}

async function sendPortalDownWebhookAlert({ critical = true, title, description }) {
  const webhookUrl = portalDownWebhookUrl();
  if (!webhookUrl) return { sent: false, reason: 'DISCORD_PORTAL_DOWN_WEBHOOK_URL saknas' };
  const now = Date.now();
  if (critical && now - portalDownWebhookState.lastSentAt < 10 * 60_000) {
    return { sent: false, suppressed: true };
  }
  if (critical) portalDownWebhookState.lastSentAt = now;

  if (critical) {
    void sendNtfyCriticalAlert(title, description, { cooldownKey: `bot-watchdog:${String(title || '').toLowerCase()}` })
      .catch((error) => console.warn('Could not send ntfy portal down alert:', error.message));
  }

  const payload = {
    username: 'Legacy Bot Watchdog',
    content: critical ? '@everyone' : '',
    allowed_mentions: critical ? { parse: ['everyone'] } : { parse: [] },
    embeds: [{
      author: { name: critical ? 'KRITISK SYSTEMALERT' : 'SYSTEMVARNING' },
      title: String(title || '').slice(0, 256),
      description: String(description || '').slice(0, 3500),
      color: critical ? 0xff2d2d : 0x22c55e,
      footer: { text: 'Skickat direkt från Discord-boten via webhook' },
      timestamp: new Date().toISOString()
    }]
  };

  const copies = critical ? 3 : 1;
  for (let index = 0; index < copies; index += 1) {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Discord webhook failed (${response.status})${detail ? `: ${detail.slice(0, 500)}` : ''}`);
    }
  }
  return { sent: true };
}

async function updatePortalDownWebhookIncident(portalProblems, errorMessage = '') {
  if (portalProblems.length) {
    if (portalDownWebhookState.incidentOpen) return;
    portalDownWebhookState.incidentOpen = true;
    await sendPortalDownWebhookAlert({
      critical: true,
      title: 'Legacy-hemsidan är nere',
      description: [
        'Discord-boten kan inte verifiera att hemsidan fungerar.',
        ...portalProblems.map((problem) => `• ${problem}`),
        errorMessage ? `Fel: ${String(errorMessage).slice(0, 1000)}` : '',
        `Tid: ${new Date().toISOString()}`,
        '',
        'Det här larmet skickas direkt av boten via webhook.'
      ].filter(Boolean).join('\n')
    }).catch((error) => console.warn('Could not send portal down webhook alert:', error.message));
    return;
  }

  if (!portalDownWebhookState.incidentOpen) return;
  portalDownWebhookState.incidentOpen = false;
  if (!configBool('health', 'alertOnRecovery', true)) return;
  await sendPortalDownWebhookAlert({
    critical: false,
    title: 'Legacy-hemsidan är online igen',
    description: [
      'Discord-boten når hemsidans healthcheck igen.',
      `Tid: ${new Date().toISOString()}`
    ].join('\n')
  }).catch((error) => console.warn('Could not send portal recovery webhook alert:', error.message));
}

async function checkLegacyHealth() {
  if (!configBool('health', 'enabled', true)) return;
  const url = configValue('health', 'portalHealthUrl', env('PORTAL_HEALTH_URL', 'http://127.0.0.1:3000/api/health'));
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const health = await response.json();
    latestHealth = health;
    const problems = [
      !response.ok || !health.web ? 'Webbportalen svarar inte korrekt' : '',
      !health.database ? 'Databasen är nere' : '',
      !health.fivem?.online ? 'FiveM-servern är offline' : ''
    ].filter(Boolean);
    const portalProblems = [
      !response.ok || !health.web ? 'Webbportalen svarar inte korrekt' : '',
      !health.database ? 'Databasen är nere' : ''
    ].filter(Boolean);
    const key = problems.join('|') || 'healthy';
    if (key !== previousHealthKey) {
      previousHealthKey = key;
      const channel = await fetchChannel(healthAlertChannelId);
      if (channel) {
        if (!problems.length && !configBool('health', 'alertOnRecovery', true)) return;
        await channel.send(problems.length
          ? `🚨 **Legacy driftlarm**\n${problems.map((problem) => `• ${problem}`).join('\n')}`
          : '✅ Webbportal, databas och FiveM rapporterar online igen.');
      }
    }
    await updatePortalDownWebhookIncident(portalProblems);
  } catch (error) {
    latestHealth = { web: false, database: false, fivem: { online: false }, error: error.message };
    if (previousHealthKey !== 'portal_unreachable') {
      previousHealthKey = 'portal_unreachable';
      const channel = await fetchChannel(healthAlertChannelId);
      if (channel) await channel.send(`🚨 **Legacy driftlarm**\nWebbportalen kan inte nås: ${error.message}`);
    }
    await updatePortalDownWebhookIncident(['Webbportalen kan inte nås'], error.message);
  }
}

function ensureTranscriptsDirectory() {
  const dir = path.join(__dirname, 'transcripts');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function createTranscript(channel) {
  let allMessages = [];
  let before;

  while (allMessages.length < 500) {
    const batch = await channel.messages.fetch({ limit: 100, before }).catch(() => null);
    if (!batch || batch.size === 0) break;
    allMessages.push(...batch.values());
    before = batch.last().id;
    if (batch.size < 100) break;
  }

  allMessages.sort((a, b) => a.createdTimestamp - b.createdTimestamp);
  return allMessages
    .map((msg) => {
      const files = msg.attachments.map((a) => a.url).join(' ');
      const content = msg.content || '';
      return `${msg.createdAt.toISOString()} - ${msg.author?.tag || 'Unknown'}: ${content}${files ? ` ${files}` : ''}`;
    })
    .join('\n');
}

async function sendTicketMenu() {
  const channel = await fetchChannel(ticketChannelId);
  if (!channel || channel.type !== ChannelType.GuildText) {
    console.error('Ticket channel not found or is not a text channel.');
    return;
  }

  const messages = await channel.messages.fetch({ limit: 100 }).catch(() => null);
  const oldMenu = messages?.find(
    (msg) => msg.author.id === client.user.id && msg.embeds[0]?.title === configValue('emergencyTickets', 'panelTitle', 'Ticket System')
  );
  if (oldMenu) await oldMenu.delete().catch(() => null);

  const embed = new EmbedBuilder()
    .setTitle(configValue('emergencyTickets', 'panelTitle', 'Ticket System'))
    .setDescription(configValue('emergencyTickets', 'panelDescription', 'Välj en kategori för din ticket:'))
    .setColor(0x00ae86)
    .addFields(
      { name: 'Support', value: 'Få hjälp med problem eller frågor om servern.', inline: false },
      { name: 'Frågor till utvecklare', value: 'Ställ frågor direkt till utvecklarna.', inline: false },
      { name: 'Klagomål', value: 'Rapportera problem eller lämna klagomål.', inline: false }
    );

  const row = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('ticket_create')
      .setPlaceholder('Välj en kategori')
      .addOptions([
        { label: 'Support', description: 'Få hjälp av staff.', value: 'support' },
        { label: 'Frågor till utvecklare', description: 'Frågor till utvecklarna.', value: 'dev_questions' },
        { label: 'Klagomål', description: 'Rapportera problem.', value: 'complaint' },
      ])
  );

  await channel.send({ embeds: [embed], components: [row] });
  console.log('Ticket menu sent.');
}

async function loadInvites() {
  const guild = await client.guilds.fetch(guildId);
  const guildInvites = await guild.invites.fetch().catch((err) => {
    console.warn('Could not fetch invites. Give the bot Manage Server permission for invite tracking.');
    return null;
  });
  if (guildInvites) {
    invites.set(guild.id, new Map(guildInvites.map((invite) => [invite.code, invite.uses || 0])));
  }
}

async function cleanupTempVoice() {
  if (!tempCategoryChannelId || !lobbyChannelId) return;
  const category = await fetchChannel(tempCategoryChannelId);
  if (!category || category.type !== ChannelType.GuildCategory) return;

  for (const channel of category.children.cache.values()) {
    if (channel.type === ChannelType.GuildVoice && channel.id !== lobbyChannelId && channel.members.size === 0) {
      deleteTempVoiceRecord(channel.id);
      await channel.delete().catch(console.error);
    }
  }
}

function apiSecretMatches(value) {
  const expected = Buffer.from(env('LEGACY_BOT_API_SECRET', env('SESSION_SECRET')));
  const provided = Buffer.from(String(value || ''));
  return expected.length > 0
    && expected.length === provided.length
    && crypto.timingSafeEqual(expected, provided);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    let tooLarge = false;
    req.on('data', (chunk) => {
      if (tooLarge) return;
      body += chunk;
      if (body.length > 8 * 1024 * 1024) {
        tooLarge = true;
        reject(new Error('Request body is too large'));
      }
    });
    req.on('end', () => {
      if (tooLarge) return;
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function publicGuildChannel(channel) {
  const typeName = {
    [ChannelType.GuildText]: 'text',
    [ChannelType.GuildVoice]: 'voice',
    [ChannelType.GuildCategory]: 'category',
    [ChannelType.GuildAnnouncement]: 'announcement'
  }[channel.type] || 'other';
  return {
    id: channel.id,
    name: channel.name,
    type: typeName,
    parentId: channel.parentId || '',
    position: Number(channel.rawPosition ?? channel.position ?? 0)
  };
}

function publicGuildRole(role, guild) {
  return {
    id: role.id,
    name: role.id === guild.id ? '@everyone' : role.name,
    color: role.hexColor,
    position: Number(role.position || 0),
    managed: Boolean(role.managed),
    everyone: role.id === guild.id
  };
}

const editableChannelPermissions = {
  ViewChannel: PermissionsBitField.Flags.ViewChannel,
  SendMessages: PermissionsBitField.Flags.SendMessages,
  ReadMessageHistory: PermissionsBitField.Flags.ReadMessageHistory,
  Connect: PermissionsBitField.Flags.Connect,
  Speak: PermissionsBitField.Flags.Speak,
  Stream: PermissionsBitField.Flags.Stream,
  AttachFiles: PermissionsBitField.Flags.AttachFiles,
  EmbedLinks: PermissionsBitField.Flags.EmbedLinks,
  MentionEveryone: PermissionsBitField.Flags.MentionEveryone,
  ManageChannels: PermissionsBitField.Flags.ManageChannels,
  MoveMembers: PermissionsBitField.Flags.MoveMembers
};

function publicPermissionOverwrite(channel, targetId, permissions) {
  const overwrite = channel.permissionOverwrites.cache.get(targetId);
  return {
    targetId,
    allow: permissions.filter((permission) => overwrite?.allow.has(editableChannelPermissions[permission])),
    deny: permissions.filter((permission) => overwrite?.deny.has(editableChannelPermissions[permission]))
  };
}

async function startPortalApi() {
  const secret = env('LEGACY_BOT_API_SECRET', env('SESSION_SECRET'));
  if (!secret) {
    console.warn('Legacy bot API disabled: LEGACY_BOT_API_SECRET or SESSION_SECRET is missing.');
    return;
  }
  const host = env('LEGACY_BOT_API_HOST', '127.0.0.1');
  const port = Number(env('LEGACY_BOT_API_PORT', '3190'));
  const guild = await client.guilds.fetch(guildId);
  const requestBuckets = new Map();
  const isDiscordId = (value) => /^\d{16,22}$/.test(String(value || ''));
  const server = http.createServer(async (req, res) => {
    try {
      const remoteAddress = String(req.socket.remoteAddress || '');
      const isLoopback = remoteAddress === '127.0.0.1'
        || remoteAddress === '::1'
        || remoteAddress === '::ffff:127.0.0.1';
      if (!isLoopback && !configBool('api', 'allowRemote', env('LEGACY_BOT_API_ALLOW_REMOTE', 'false').toLowerCase() === 'true')) {
        return sendJson(res, 403, { error: 'Bot API only accepts localhost requests' });
      }
      const now = Date.now();
      let bucket = requestBuckets.get(remoteAddress);
      if (!bucket || bucket.resetAt <= now) {
        bucket = { count: 0, resetAt: now + 60_000 };
        requestBuckets.set(remoteAddress, bucket);
      }
      bucket.count += 1;
      if (bucket.count > configNumber('api', 'rateLimitPerMinute', Math.max(20, Number(env('LEGACY_BOT_API_RATE_LIMIT', '120'))), 20, 2000)) {
        return sendJson(res, 429, { error: 'Bot API rate limit exceeded' });
      }
      if (req.method === 'GET' && req.url === '/health') {
        return sendJson(res, 200, { ok: true, ready: client.isReady(), bot: client.user?.tag });
      }
      if (!apiSecretMatches(req.headers['x-legacy-bot-secret'])) {
        return sendJson(res, 401, { error: 'Invalid bot API secret' });
      }
      if (req.method === 'GET' && req.url === '/guild/members') {
        const members = await guild.members.fetch();
        return sendJson(res, 200, {
          members: members.map((member) => ({
            nick: member.nickname,
            roles: [...member.roles.cache.keys()].filter((id) => id !== guild.id),
            user: {
              id: member.user.id,
              username: member.user.username,
              global_name: member.user.globalName,
              avatar: member.user.avatar,
              bot: member.user.bot
            }
          }))
        });
      }
      if (req.method === 'GET' && req.url === '/guild/channels') {
        const channels = await guild.channels.fetch();
        return sendJson(res, 200, {
          channels: [...channels.values()]
            .filter((channel) => [
              ChannelType.GuildText,
              ChannelType.GuildVoice,
              ChannelType.GuildCategory,
              ChannelType.GuildAnnouncement
            ].includes(channel.type))
            .map(publicGuildChannel)
            .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, 'sv'))
        });
      }
      if (req.method === 'GET' && req.url === '/guild/roles') {
        await guild.roles.fetch().catch(() => null);
        return sendJson(res, 200, {
          roles: [...guild.roles.cache.values()]
            .filter((role) => role.id === guild.id || !role.managed)
            .map((role) => publicGuildRole(role, guild))
            .sort((a, b) => Number(b.everyone) - Number(a.everyone) || b.position - a.position || a.name.localeCompare(b.name, 'sv'))
        });
      }
      if (req.method === 'GET' && req.url === '/tempvoice/status') {
        const lobby = await fetchChannel(lobbyChannelId);
        const category = await fetchChannel(tempCategoryChannelId);
        const botMember = guild.members.me || await guild.members.fetchMe().catch(() => null);
        const permissionTarget = category?.type === ChannelType.GuildCategory ? category : lobby;
        const permissions = botMember && permissionTarget?.permissionsFor(botMember);
        return sendJson(res, 200, {
          enabled: configBool('tempvoices', 'enabled', true),
          lobbyChannelId,
          tempCategoryChannelId,
          lobby: lobby ? publicGuildChannel(lobby) : null,
          category: category ? publicGuildChannel(category) : null,
          permissions: {
            viewChannel: Boolean(permissions?.has(PermissionsBitField.Flags.ViewChannel)),
            connect: Boolean(permissions?.has(PermissionsBitField.Flags.Connect)),
            manageChannels: Boolean(permissions?.has(PermissionsBitField.Flags.ManageChannels)),
            moveMembers: Boolean(permissions?.has(PermissionsBitField.Flags.MoveMembers))
          },
          updatedAt: portalBotConfigUpdatedAt || null
        });
      }
      const memberMatch = req.method === 'GET' && req.url?.match(/^\/guild\/members\/(\d+)$/);
      if (memberMatch) {
        const member = await guild.members.fetch(memberMatch[1]);
        return sendJson(res, 200, { member: { id: member.id, roles: [...member.roles.cache.keys()].filter((id) => id !== guild.id) } });
      }
      const body = await readJson(req);
      if (req.method === 'POST' && req.url === '/actions/whitelist') {
        if (!isDiscordId(body.discordId)) return sendJson(res, 400, { error: 'Invalid Discord user ID' });
        const member = await guild.members.fetch(String(body.discordId));
        const roleId = String(body.roleId || '');
        if (!whitelistRoleIdSet().has(roleId)) {
          return sendJson(res, 403, { error: 'Only configured whitelist roles may be changed' });
        }
        if (body.enabled) await member.roles.add(roleId, 'Whitelist application accepted via portal');
        else await member.roles.remove(roleId, 'Whitelist application denied via portal');
        return sendJson(res, 200, { ok: true });
      }
      if (req.method === 'POST' && req.url === '/actions/dm') {
        if (!isDiscordId(body.discordId)) return sendJson(res, 400, { error: 'Invalid Discord user ID' });
        const content = String(body.content || '').trim();
        if (!content || content.length > 2000) return sendJson(res, 400, { error: 'DM must contain 1-2000 characters' });
        const user = await client.users.fetch(String(body.discordId));
        await user.send({ content, allowedMentions: { parse: [] } });
        return sendJson(res, 200, { ok: true });
      }
      if (req.method === 'POST' && req.url === '/actions/channel-message') {
        const channelId = String(body.channelId || '').trim();
        if (!isDiscordId(channelId)) return sendJson(res, 400, { error: 'Invalid Discord channel ID' });
        const content = String(body.content || '').trim();
        if (!content || content.length > 2000) return sendJson(res, 400, { error: 'Message must contain 1-2000 characters' });
        const channel = await fetchChannel(channelId);
        if (!channel?.isTextBased()) return sendJson(res, 404, { error: 'Channel was not found or is not text-based' });
        const message = await channel.send({ content, allowedMentions: { parse: [] } });
        const deleteAfterSeconds = Number(body.deleteAfterSeconds || 0);
        if (Number.isFinite(deleteAfterSeconds) && deleteAfterSeconds > 0) {
          setTimeout(() => {
            void message.delete().catch((error) => console.warn(`Could not delete test message ${message.id}:`, error.message));
          }, Math.min(deleteAfterSeconds, 3600) * 1000).unref();
        }
        return sendJson(res, 200, { ok: true, channelId: channel.id, messageId: message.id });
      }
      if (req.method === 'POST' && req.url === '/actions/create-channel') {
        const typeInput = String(body.type || 'text').trim().toLowerCase();
        const typeMap = {
          text: ChannelType.GuildText,
          voice: ChannelType.GuildVoice,
          category: ChannelType.GuildCategory
        };
        const channelType = typeMap[typeInput];
        if (channelType === undefined) return sendJson(res, 400, { error: 'Invalid channel type' });
        const name = String(body.name || '').trim().replace(/[\r\n]/g, ' ').slice(0, 90);
        if (name.length < 2) return sendJson(res, 400, { error: 'Channel name must be at least 2 characters' });
        let parent = null;
        const parentId = String(body.parentId || '').trim();
        if (parentId && channelType !== ChannelType.GuildCategory) {
          parent = await guild.channels.fetch(parentId).catch(() => null);
          if (!parent || parent.type !== ChannelType.GuildCategory) {
            return sendJson(res, 400, { error: 'Parent must be a category channel' });
          }
        }
        const channel = await guild.channels.create({
          name,
          type: channelType,
          ...(parent ? { parent: parent.id } : {})
        });
        await logAction('Discord-kanal skapad via portalen', [
          { name: 'Kanal', value: `${channel.name} (${channel.id})`, inline: true },
          { name: 'Typ', value: typeInput, inline: true }
        ], 0x75c9c2).catch(() => null);
        return sendJson(res, 200, { ok: true, channel: publicGuildChannel(channel) });
      }
      if (req.method === 'POST' && req.url === '/actions/channel-permission') {
        const channelId = String(body.channelId || '').trim();
        const targetId = String(body.targetId || '').trim();
        const targetType = String(body.targetType || 'role').toLowerCase() === 'user' ? 'user' : 'role';
        const mode = ['allow', 'deny', 'clear'].includes(String(body.mode || '').toLowerCase())
          ? String(body.mode).toLowerCase()
          : 'allow';
        const permissions = Array.isArray(body.permissions)
          ? [...new Set(body.permissions.map((permission) => String(permission || '').trim()).filter((permission) => editableChannelPermissions[permission]))]
          : [];
        if (!isDiscordId(channelId) || !isDiscordId(targetId) || !permissions.length) {
          return sendJson(res, 400, { error: 'Invalid channel, target or permissions' });
        }
        const channel = await fetchChannel(channelId);
        if (!channel || !('permissionOverwrites' in channel)) {
          return sendJson(res, 404, { error: 'Channel was not found or does not support permissions' });
        }
        if (targetType === 'role') {
          const role = await guild.roles.fetch(targetId).catch(() => null);
          if (!role && targetId !== guild.id) return sendJson(res, 404, { error: 'Role was not found' });
        } else {
          const member = await guild.members.fetch(targetId).catch(() => null);
          if (!member) return sendJson(res, 404, { error: 'Member was not found' });
        }
        const overwrite = {};
        for (const permission of permissions) {
          overwrite[permission] = mode === 'allow' ? true : mode === 'deny' ? false : null;
        }
        await channel.permissionOverwrites.edit(targetId, overwrite, {
          reason: `Legacy Portal channel permission ${mode}`
        });
        return sendJson(res, 200, {
          ok: true,
          channel: publicGuildChannel(channel),
          overwrite: publicPermissionOverwrite(channel, targetId, permissions)
        });
      }
      if (req.method === 'POST' && req.url === '/actions/system-alert') {
        const severity = body.severity === 'critical' ? 'critical' : body.severity === 'warning' ? 'warning' : '';
        if (!severity) return sendJson(res, 400, { error: 'Invalid alert severity' });
        if (severity === 'critical' && !configBool('alerts', 'criticalEnabled', true)) return sendJson(res, 403, { error: 'Critical alerts are disabled' });
        if (severity === 'warning' && !configBool('alerts', 'orangeEnabled', true)) return sendJson(res, 403, { error: 'Orange alerts are disabled' });
        const cooldownMs = configNumber('alerts', 'cooldownMinutes', 10, 1, 1440) * 60_000;
        if (Date.now() - lastSystemAlertAt < cooldownMs && !body.force) return sendJson(res, 429, { error: 'System alert cooldown is active' });
        lastSystemAlertAt = Date.now();
        const channel = await fetchChannel(systemAlertChannelId);
        if (!channel?.isTextBased()) return sendJson(res, 404, { error: 'System alert channel was not found' });
        const title = String(body.title || '').trim().slice(0, 256);
        const description = String(body.description || '').trim().slice(0, 3500);
        if (!title || !description) return sendJson(res, 400, { error: 'Alert title and description are required' });

        const critical = severity === 'critical';
        const content = critical ? '@everyone' : `<@&${systemAlertDeveloperRoleId}>`;
        const payload = {
          content,
          embeds: [new EmbedBuilder()
            .setAuthor({ name: critical ? 'KRITISK SYSTEMALERT' : 'SYSTEMVARNING' })
            .setTitle(title)
            .setDescription(description)
            .setColor(critical ? 0xff2d2d : 0xffa500)
            .setFooter({ text: 'Legacy Portal' })
            .setTimestamp()],
          allowedMentions: critical
            ? { parse: ['everyone'] }
            : { parse: [], roles: [systemAlertDeveloperRoleId] }
        };
        const copies = critical ? 3 : 1;
        const messageIds = [];
        for (let index = 0; index < copies; index += 1) {
          const message = await channel.send(payload);
          messageIds.push(message.id);
        }
        return sendJson(res, 200, { ok: true, channelId: channel.id, messageIds });
      }
      if (req.method === 'POST' && req.url === '/actions/test-message') {
        const kind = ['warning', 'critical', 'announcement', 'update'].includes(body.kind) ? body.kind : '';
        if (!kind) return sendJson(res, 400, { error: 'Invalid test message kind' });
        const isSystemAlert = kind === 'warning' || kind === 'critical';
        const channelId = isSystemAlert
          ? systemAlertChannelId
          : kind === 'announcement' ? portalAnnouncementChannelId : portalUpdateChannelId;
        const channel = await fetchChannel(channelId);
        if (!channel?.isTextBased()) return sendJson(res, 404, { error: 'Test message channel was not found' });

        const critical = kind === 'critical';
        const content = critical
          ? '@everyone'
          : kind === 'warning' ? `<@&${systemAlertDeveloperRoleId}>` : '@everyone';
        const embed = new EmbedBuilder()
          .setAuthor({ name: 'TEST · RADERAS AUTOMATISKT' })
          .setTitle({
            warning: 'Test av orange systemvarning',
            critical: 'Test av kritisk systemalert',
            announcement: 'Test av annonsering',
            update: 'Test av uppdatering'
          }[kind])
          .setDescription('Detta är ett test från Dev-panelen. Meddelandet raderas automatiskt efter 1 minut.')
          .setColor(critical ? 0xff2d2d : kind === 'warning' ? 0xffa500 : kind === 'announcement' ? 0xf3a087 : 0x75c9c2)
          .setTimestamp();
        const allowedMentions = critical || !isSystemAlert
          ? { parse: ['everyone'] }
          : { parse: [], roles: [systemAlertDeveloperRoleId] };
        const copies = critical ? 3 : 1;
        const messageIds = [];
        for (let index = 0; index < copies; index += 1) {
          const message = await channel.send({ content, embeds: [embed], allowedMentions });
          messageIds.push(message.id);
          setTimeout(() => {
            void message.delete().catch((error) => console.warn(`Could not delete test message ${message.id}:`, error.message));
          }, 60_000).unref();
        }
        return sendJson(res, 200, { ok: true, channelId: channel.id, messageIds, deleteAfterSeconds: 60 });
      }
      if (req.method === 'POST' && req.url === '/actions/dev-installer-approval') {
        const requestId = Number(body.requestId || 0);
        if (!Number.isInteger(requestId) || requestId < 1) return sendJson(res, 400, { error: 'Invalid request ID' });
        const approver = await client.users.fetch(devInstallerApprovalUserId).catch(() => null);
        if (!approver) return sendJson(res, 404, { error: 'Installer approval user was not found' });
        const requesterName = String(body.requesterName || 'Okänd utvecklare').slice(0, 100);
        const requesterDiscordId = String(body.requesterDiscordId || '');
        const portalUrl = String(body.portalUrl || '').slice(0, 300);
        const embed = new EmbedBuilder()
          .setAuthor({ name: 'Legacy Dev Installer' })
          .setTitle(`Installerförfrågan #${requestId}`)
          .setDescription([
            `Utvecklare: ${requesterDiscordId ? `<@${requesterDiscordId}>` : requesterName}`,
            '',
            'Godkänn skapar Gitea-användare, repo-token och ett personligt nedladdningspaket.',
            portalUrl ? `[Öppna i portalen](${portalUrl})` : ''
          ].filter(Boolean).join('\n'))
          .setColor(0x75c9c2)
          .setFooter({ text: 'Token skickas inte i Discord. Dev laddar ner paketet i portalen.' })
          .setTimestamp();
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`devinstaller_approve_${requestId}`).setLabel('Godkänn').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId(`devinstaller_deny_${requestId}`).setLabel('Neka').setStyle(ButtonStyle.Danger)
        );
        const message = await approver.send({
          embeds: [embed],
          components: [row],
          allowedMentions: { parse: [] }
        });
        return sendJson(res, 200, { ok: true, userId: approver.id, messageId: message.id });
      }
      if (req.method === 'POST' && req.url === '/actions/portal-announcement') {
        const kind = body.kind === 'announcement' ? 'announcement' : body.kind === 'update' ? 'update' : '';
        if (!kind) return sendJson(res, 400, { error: 'Invalid portal announcement kind' });
        const expectedChannelId = kind === 'announcement' ? portalAnnouncementChannelId : portalUpdateChannelId;
        if (!expectedChannelId || String(body.channelId || '') !== expectedChannelId) {
          return sendJson(res, 403, { error: 'Portal announcement channel is not allowed' });
        }
        const channel = await fetchChannel(expectedChannelId);
        if (!channel?.isTextBased()) {
          return sendJson(res, 404, { error: 'Portal announcement channel was not found' });
        }
        const title = String(body.title || '').trim().slice(0, 256);
        const description = String(body.description || '').trim().slice(0, 4000);
        if (!title || !description) {
          return sendJson(res, 400, { error: 'Embed title and description are required' });
        }
        const embed = new EmbedBuilder()
          .setAuthor({ name: kind === 'announcement' ? 'LEGACY ANNONSERING' : 'LEGACY UPPDATERING' })
          .setTitle(title)
          .setDescription(description)
          .setColor(kind === 'announcement' ? 0xf3a087 : 0x75c9c2)
          .setFooter({ text: `Publicerad av ${String(body.authorName || 'Legacy Staff').slice(0, 100)}` })
          .setTimestamp();
        const files = [];
        if (body.image?.dataBase64) {
          const allowedTypes = {
            'image/png': 'png',
            'image/jpeg': 'jpg',
            'image/webp': 'webp'
          };
          const extension = allowedTypes[String(body.image.contentType || '')];
          const bytes = Buffer.from(String(body.image.dataBase64), 'base64');
          if (!extension || !bytes.length || bytes.length > 4 * 1024 * 1024) {
            return sendJson(res, 400, { error: 'Invalid portal announcement image' });
          }
          const filename = `legacy-${kind}.${extension}`;
          files.push({ attachment: bytes, name: filename });
          embed.setImage(`attachment://${filename}`);
        } else if (body.image?.url) {
          let imageUrl;
          try {
            imageUrl = new URL(String(body.image.url));
          } catch {
            return sendJson(res, 400, { error: 'Invalid portal announcement image URL' });
          }
          if (imageUrl.protocol !== 'https:') {
            return sendJson(res, 400, { error: 'Portal announcement image URL must use HTTPS' });
          }
          embed.setImage(imageUrl.toString());
        }
        const message = await channel.send({
          content: '@everyone',
          embeds: [embed],
          files,
          allowedMentions: { parse: ['everyone'] }
        });
        return sendJson(res, 200, { ok: true, channelId: channel.id, messageId: message.id });
      }
      if (req.method === 'POST' && req.url === '/actions/ban') {
        if (!isDiscordId(body.discordId)) return sendJson(res, 400, { error: 'Invalid Discord user ID' });
        const target = await guild.members.fetch(String(body.discordId)).catch(() => null);
        if (target && (
          target.id === guild.ownerId
          || target.permissions.has(PermissionsBitField.Flags.Administrator)
          || target.roles.cache.some((role) => protectedModerationRoleSet().has(role.id))
        )) {
          return sendJson(res, 403, { error: 'Protected staff/admin/developer accounts cannot be banned' });
        }
        await guild.members.ban(String(body.discordId), {
          reason: String(body.reason || 'Avstängd via Legacy Portal').slice(0, 512),
          deleteMessageSeconds: Math.max(0, Math.min(604800, Number(body.deleteMessageSeconds || 0)))
        });
        return sendJson(res, 200, { ok: true });
      }
      return sendJson(res, 404, { error: 'Unknown bot API route' });
    } catch (error) {
      console.error('Legacy bot API error:', error);
      return sendJson(res, 500, { error: error.message || 'Bot action failed' });
    }
  });
  server.listen(port, host, () => {
    console.log(`Legacy bot API listening on http://${host}:${port}`);
  });
}

client.once('ready', async () => {
  console.log(`Logged in as ${client.user.tag}`);
  await refreshPortalBotConfig();
  await applyBotPresence();
  schedulePresenceRefresh();

  const rest = new REST({ version: '10' }).setToken(token);
  try {
    await rest.put(Routes.applicationGuildCommands(client.user.id, guildId), { body: commands });
    console.log('Slash commands registered.');
  } catch (error) {
    console.error('Error registering slash commands:', error);
  }

  await loadInvites();
  await cleanupTempVoice();
  if (tempVoicePanelChannelId) {
    const panel = await fetchChannel(tempVoicePanelChannelId);
    if (panel) await sendTempVoicePanel(panel).catch(console.error);
  }
  await startPortalApi();
  if (emergencyTicketsEnabled && ticketChannelId && ticketCategoryId) {
    await sendTicketMenu();
  }
  await checkLegacyHealth();
  setInterval(refreshPortalBotConfig, 30_000).unref();
  setInterval(checkLegacyHealth, configNumber('health', 'checkIntervalSeconds', Math.max(15, Number(env('HEALTH_CHECK_INTERVAL_SECONDS', '60'))), 15, 3600) * 1000).unref();
  const guild = await client.guilds.fetch(guildId);
  const permissionWarnings = botPermissionWarnings(guild);
  if (permissionWarnings.length) {
    const channel = await fetchChannel(healthAlertChannelId || logChannelId);
    if (channel) await channel.send(`⚠️ **Botens behörigheter behöver åtgärdas**\n${permissionWarnings.map((warning) => `• ${warning}`).join('\n')}`);
    console.warn(permissionWarnings.join(' '));
  }
});

client.on('inviteCreate', (invite) => {
  const guildInvites = invites.get(invite.guild.id) || new Map();
  guildInvites.set(invite.code, invite.uses || 0);
  invites.set(invite.guild.id, guildInvites);
});

client.on('inviteDelete', (invite) => {
  const guildInvites = invites.get(invite.guild.id) || new Map();
  guildInvites.delete(invite.code);
  invites.set(invite.guild.id, guildInvites);
});

client.on('guildMemberAdd', async (member) => {
  await detectRaid('join', member);
  const newInvites = await member.guild.invites.fetch().catch(() => null);
  const oldInvites = invites.get(member.guild.id) || new Map();
  const usedInvite = newInvites?.find((invite) => (oldInvites.get(invite.code) || 0) < (invite.uses || 0));

  if (newInvites) {
    invites.set(member.guild.id, new Map(newInvites.map((invite) => [invite.code, invite.uses || 0])));
  }

  if (usedInvite) {
    await logAction('Member Joined', [
      { name: 'User', value: `<@${member.id}>`, inline: true },
      { name: 'Invite', value: usedInvite.code, inline: true },
      { name: 'Inviter', value: usedInvite.inviter ? `<@${usedInvite.inviter.id}>` : 'Unknown', inline: true },
      { name: 'Uses', value: String(usedInvite.uses || 0), inline: true },
    ]);
  }

  const welcomeChannel = configBool('welcome', 'enabled', true) ? await fetchChannel(welcomeChannelId) : null;
  if (welcomeChannel) {
    const welcomeText = String(configValue('welcome', 'message', 'Välkommen {user} till Legacy Roleplay! Läs reglerna och skapa en ticket om du behöver hjälp.'))
      .replaceAll('{user}', `<@${member.id}>`)
      .replaceAll('{username}', member.user.username)
      .slice(0, 1800);
    const embed = new EmbedBuilder()
      .setTitle(`Välkommen, ${member.user.username}!`)
      .setDescription(welcomeText)
      .setThumbnail(member.user.displayAvatarURL())
      .setColor(0x00ae86)
      .setTimestamp();
    await welcomeChannel.send({ embeds: [embed] }).catch(console.error);
  }
  if (configBool('welcome', 'dmEnabled', false)) {
    const dmText = String(configValue('welcome', 'dmMessage', 'Välkommen till Legacy Roleplay, {user}! Kul att ha dig här.'))
      .replaceAll('{user}', member.user.username)
      .replaceAll('{username}', member.user.username)
      .slice(0, 1800);
    await member.send({ content: dmText, allowedMentions: { parse: [] } }).catch(() => null);
  }
});

client.on('guildBanAdd', async (ban) => {
  await detectRaid('ban', ban);
});

client.on('messageCreate', async (message) => {
  if (!configBool('automod', 'enabled', false)) return;
  if (!message.guild || !message.member || message.author?.bot) return;
  if (hasPermission(message.member)) return;
  if (automodIgnored(message)) return;
  const content = String(message.content || '');
  const reasons = [];
  const shouldBanForWord = hasAutomodBanWord(content);
  if (shouldBanForWord) reasons.push('Ban-ord');
  if (configBool('automod', 'inviteFilter', true) && /discord(?:\.gg|\.com\/invite)\//i.test(content)) reasons.push('Discord-invite');
  if (configBool('automod', 'linkFilter', false) && /https?:\/\//i.test(content)) reasons.push('Länk');
  if (hasBadWord(content)) reasons.push('Förbjudet ord');
  const letters = content.replace(/[^A-ZÅÄÖa-zåäö]/g, '');
  const upper = letters.replace(/[^A-ZÅÄÖ]/g, '').length;
  if (configBool('automod', 'capsFilter', false) && letters.length >= 12 && upper / Math.max(letters.length, 1) > 0.75) reasons.push('För mycket caps');
  const mentionLimit = configNumber('automod', 'mentionLimit', 8, 0, 50);
  if (mentionLimit > 0 && message.mentions.users.size + message.mentions.roles.size > mentionLimit) reasons.push('För många mentions');
  const emojiLimit = configNumber('automod', 'emojiLimit', 25, 0, 100);
  if (emojiLimit > 0 && countMessageEmojis(content) > emojiLimit) reasons.push('För många emojis');
  const lineLimit = configNumber('automod', 'lineLimit', 12, 0, 100);
  if (lineLimit > 0 && content.split(/\r?\n/).length > lineLimit) reasons.push('För många rader');
  const messageLengthLimit = configNumber('automod', 'messageLengthLimit', 1800, 0, 4000);
  if (messageLengthLimit > 0 && content.length > messageLengthLimit) reasons.push('För långt meddelande');
  if (repeatedTextTriggered(message, content)) reasons.push('Repetitiv text');
  if (!reasons.length) return;

  const punishment = String(configValue('automod', 'punishment', 'warn')).toLowerCase();
  let actionTaken = punishment;
  if (shouldBanForWord) {
    await message.delete().catch(() => null);
    if (message.member.bannable) {
      await message.member.ban({
        deleteMessageSeconds: 60 * 60,
        reason: `Automod ban-ord: ${reasons.join(', ')}`
      }).catch(() => null);
      actionTaken = 'ban';
    } else {
      actionTaken = 'ban misslyckades';
    }
  } else if (['delete', 'warn', 'timeout'].includes(punishment)) {
    await message.delete().catch(() => null);
  }
  if (!shouldBanForWord && punishment === 'warn') {
    await message.channel.send({ content: `${message.author}, ditt meddelande stoppades: ${reasons.join(', ')}.`, allowedMentions: { users: [message.author.id] } })
      .then((warning) => setTimeout(() => void warning.delete().catch(() => null), 12_000).unref())
      .catch(() => null);
  }
  if (!shouldBanForWord && punishment === 'timeout') {
    const timeoutMinutes = configNumber('automod', 'timeoutMinutes', 10, 1, 1440);
    await message.member.timeout(timeoutMinutes * 60_000, `Automod: ${reasons.join(', ')}`).catch(() => null);
  }
  await logAction('Automod stoppade meddelande', [
    { name: 'Användare', value: `<@${message.author.id}>`, inline: true },
    { name: 'Kanal', value: `<#${message.channel.id}>`, inline: true },
    { name: 'Åtgärd', value: actionTaken, inline: true },
    { name: 'Orsak', value: reasons.join(', '), inline: false },
    { name: 'Meddelande', value: content.slice(0, 900) || 'Tomt', inline: false }
  ], 0xffa500);
});

client.on('messageDelete', async (message) => {
  if (message.partial) {
    try { await message.fetch(); } catch { return; }
  }
  if (!message.author || message.author.bot) return;
  await logAction('Message Deleted', [
    { name: 'Author', value: `<@${message.author.id}>`, inline: true },
    { name: 'Channel', value: `<#${message.channel.id}>`, inline: true },
    { name: 'Message', value: (message.content || 'No content').slice(0, 1024), inline: false },
  ], 0xff0000);
});

client.on('messageUpdate', async (oldMessage, newMessage) => {
  if (oldMessage.partial) { try { await oldMessage.fetch(); } catch { return; } }
  if (newMessage.partial) { try { await newMessage.fetch(); } catch { return; } }
  if (!oldMessage.author || oldMessage.author.bot) return;
  if (oldMessage.content === newMessage.content) return;
  await logAction('Message Edited', [
    { name: 'Author', value: `<@${oldMessage.author.id}>`, inline: true },
    { name: 'Channel', value: `<#${oldMessage.channel.id}>`, inline: true },
    { name: 'Before', value: (oldMessage.content || 'No content').slice(0, 1024), inline: false },
    { name: 'After', value: (newMessage.content || 'No content').slice(0, 1024), inline: false },
  ], 0xffa500);
});

client.on('voiceStateUpdate', async (oldState, newState) => {
  try {
    if (!configBool('tempvoices', 'enabled', true)) return;

    if (!portalBotConfigUpdatedAt || !lobbyChannelId || !tempCategoryChannelId) {
      await refreshPortalBotConfig();
    }
    if (!lobbyChannelId || !tempCategoryChannelId) {
      console.warn('TempVoice skipped: lobbyChannelId eller tempCategoryChannelId saknas.');
      return;
    }

    if (newState.channelId === lobbyChannelId && oldState.channelId !== lobbyChannelId) {
      const member = newState.member || await newState.guild.members.fetch(newState.id).catch(() => null);
      if (!member) {
        console.warn(`TempVoice skipped: kunde inte hämta member ${newState.id}.`);
        return;
      }

      const lobbyChannel = newState.channel || await fetchChannel(lobbyChannelId);
      const configuredCategory = await fetchChannel(tempCategoryChannelId);
      const parentId = configuredCategory?.type === ChannelType.GuildCategory
        ? configuredCategory.id
        : lobbyChannel?.parentId || '';
      if (!parentId) {
        console.warn(`TempVoice skipped: kategori hittades inte. lobby=${lobbyChannelId} category=${tempCategoryChannelId}`);
        return;
      }

      const botMember = newState.guild.members.me || await newState.guild.members.fetchMe().catch(() => null);
      const permissionTarget = configuredCategory?.type === ChannelType.GuildCategory ? configuredCategory : lobbyChannel;
      const botPermissions = botMember && permissionTarget?.permissionsFor(botMember);
      const missingPermissions = [];
      if (!botPermissions?.has(PermissionsBitField.Flags.ManageChannels)) missingPermissions.push('Manage Channels');
      if (!botPermissions?.has(PermissionsBitField.Flags.MoveMembers)) missingPermissions.push('Move Members');
      if (missingPermissions.length) {
        console.warn(`TempVoice skipped: boten saknar ${missingPermissions.join(', ')} i ${permissionTarget?.name || parentId}.`);
        return;
      }

      const template = String(configValue('tempvoices', 'channelNameTemplate', '{user}s kanal') || '{user}s kanal');
      const safeName = template
        .replaceAll('{user}', member.displayName || member.user.username)
        .replaceAll('{username}', member.user.username)
        .replace(/[^\p{L}\p{N} _-]/gu, '')
        .slice(0, 32) || 'TempVoice';
      const userLimit = configNumber('tempvoices', 'userLimit', 0, 0, 99);
      const bitrate = configNumber('tempvoices', 'bitrate', 64000, 8000, 384000);

      const tempChannel = await newState.guild.channels.create({
        name: `🎙️ ${safeName}`,
        type: ChannelType.GuildVoice,
        parent: parentId,
        userLimit,
        bitrate,
        reason: `TempVoice skapad åt ${member.user.tag}`,
        permissionOverwrites: [
          { id: newState.guild.roles.everyone.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.Connect] },
          {
            id: member.id,
            allow: [
              PermissionsBitField.Flags.ViewChannel,
              PermissionsBitField.Flags.Connect,
              PermissionsBitField.Flags.Speak,
              PermissionsBitField.Flags.ManageChannels,
              PermissionsBitField.Flags.MuteMembers,
              PermissionsBitField.Flags.DeafenMembers,
              PermissionsBitField.Flags.MoveMembers,
              PermissionsBitField.Flags.Stream,
              PermissionsBitField.Flags.UseVAD,
            ],
          },
        ],
      });

      setTempVoiceRecord(tempChannel.id, {
        ownerId: member.id,
        guildId: newState.guild.id,
        createdAt: Date.now(),
        locked: false,
        hidden: false,
        userLimit
      });

      try {
        await member.voice.setChannel(tempChannel, 'TempVoice auto-move');
      } catch (moveError) {
        console.error(`TempVoice created but could not move ${member.user.tag}:`, moveError);
        if (tempChannel.members.size === 0) {
          deleteTempVoiceRecord(tempChannel.id);
          await tempChannel.delete('TempVoice move failed').catch(() => null);
        }
      }
    }

    if (oldState.channelId && oldState.channelId !== lobbyChannelId) {
      const oldChannel = oldState.channel;
      const activeCategoryId = tempCategoryChannelId || oldChannel?.parentId;
      if (configBool('tempvoices', 'autoDeleteEmpty', true) && oldChannel?.parentId === activeCategoryId && oldChannel.members.size === 0) {
        deleteTempVoiceRecord(oldChannel.id);
        await oldChannel.delete('TempVoice empty channel cleanup').catch(console.error);
      }
    }
  } catch (error) {
    console.error('TempVoice voiceStateUpdate error:', error);
  }
});

client.on('presenceUpdate', async (oldPresence, newPresence) => {
  if (!configBool('streamer', 'enabled', true)) return;
  if (!streamerRoleId || !streamAnnouncementChannelId || !newPresence?.member) return;
  if (!newPresence.member.roles.cache.has(streamerRoleId)) return;

  const oldStream = oldPresence?.activities.find((activity) => activity.type === ActivityType.Streaming);
  const newStream = newPresence.activities.find((activity) => activity.type === ActivityType.Streaming);
  const key = `${newPresence.member.id}:${newStream?.url || ''}`;

  if (!oldStream && newStream && !announcedStreams.has(key)) {
    announcedStreams.add(key);
    const channel = await fetchChannel(streamAnnouncementChannelId);
    if (!channel) return;

    const title = String(configValue('streamer', 'messageTemplate', '{user} streamar nu!'))
      .replaceAll('{user}', newPresence.member.displayName || newPresence.member.user.username)
      .replaceAll('{username}', newPresence.member.user.username)
      .slice(0, 256);
    const embed = new EmbedBuilder()
      .setTitle(title || `${newPresence.member.user.username} streamar nu!`)
      .setDescription(`[${newStream.name || 'Kolla streamen'}](${newStream.url})`)
      .setURL(newStream.url)
      .setThumbnail(newPresence.member.user.displayAvatarURL())
      .setColor(0x9146ff)
      .setTimestamp();
    await channel.send({ embeds: [embed] }).catch(console.error);
  }
});

client.on('interactionCreate', async (interaction) => {
  try {
    if (interaction.isButton() && interaction.customId.startsWith('devinstaller_')) {
      const fixedApprover = interaction.user.id === devInstallerApprovalUserId;
      const guildApprover = interaction.member
        && (interaction.member.permissions.has(PermissionsBitField.Flags.Administrator) || canClaimTicket(interaction.member));
      if (!fixedApprover && !guildApprover) {
        return interaction.reply({ content: 'Endast staff/admin kan godkänna dev-installers.', ephemeral: true });
      }
      const match = interaction.customId.match(/^devinstaller_(approve|deny)_(\d+)$/);
      if (!match) return interaction.reply({ content: 'Ogiltig installerknapp.', ephemeral: true });
      await interaction.deferReply({ ephemeral: true });
      const decision = match[1] === 'approve' ? 'approved' : 'denied';
      const requestId = match[2];
      const secret = env('LEGACY_BOT_API_SECRET', env('SESSION_SECRET'));
      const response = await fetch(`${portalInternalBaseUrl.replace(/\/+$/, '')}/api/internal/dev-installer-requests/${requestId}/review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Legacy-Bot-Secret': secret
        },
        body: JSON.stringify({
          decision,
          reviewerDiscordId: interaction.user.id,
          reviewerName: interaction.member?.displayName || interaction.user.username
        }),
        signal: AbortSignal.timeout(30_000)
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || `Portalen svarade ${response.status}`);
      const disabledRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`devinstaller_done_${requestId}`).setLabel(decision === 'approved' ? 'Godkänd' : 'Nekad').setStyle(decision === 'approved' ? ButtonStyle.Success : ButtonStyle.Danger).setDisabled(true)
      );
      await interaction.message.edit({ components: [disabledRow] }).catch(() => {});
      return interaction.editReply(decision === 'approved'
        ? `Installerförfrågan #${requestId} är godkänd. Paketet är skapat i portalen.`
        : `Installerförfrågan #${requestId} är nekad.`);
    }

    if (interaction.isButton() && interaction.customId.startsWith('tempvoice_')) {
      return handleTempVoiceButton(interaction);
    }

    if (interaction.isModalSubmit() && interaction.customId.startsWith('tempvoice_modal_')) {
      return handleTempVoiceModal(interaction);
    }

    if (interaction.isChatInputCommand()) {
      const { commandName, options } = interaction;
      const commandGuards = {
        ping: 'pingEnabled',
        discordid: 'discordIdEnabled',
        setup: 'setupEnabled',
        tempvoice_setup: 'setupEnabled',
        tickets_start: 'ticketsEnabled',
        tickets_stop: 'ticketsEnabled',
        embed: 'embedEnabled',
        status: 'statusEnabled',
        clear: 'clearEnabled',
        invites: 'invitesEnabled',
        ban: 'moderationEnabled',
        kick: 'moderationEnabled',
        timeout: 'moderationEnabled'
      };
      const guardKey = commandGuards[commandName];
      if (guardKey && !commandEnabled(guardKey, true)) {
        return interaction.reply({ content: 'Detta botkommando är avstängt i Legacy Portal.', ephemeral: true });
      }

      if (commandName === 'ping') {
        const sent = await interaction.reply({ content: 'Pinging...', fetchReply: true });
        return interaction.editReply(`Pong! ${sent.createdTimestamp - interaction.createdTimestamp}ms | API ${Math.round(client.ws.ping)}ms`);
      }

      if (commandName === 'discordid') {
        const target = options.getUser('user') || interaction.user;
        return interaction.reply({
          content: [
            `Discord-ID för ${target}:`,
            `\`${target.id}\``
          ].join('\n'),
          ephemeral: true
        });
      }

      if (commandName === 'setup') {
        if (!hasMenuPermission(interaction.member, 'setup')) {
          return interaction.reply({ content: 'Du saknar behörighet att köra /setup.', ephemeral: true });
        }
        await interaction.deferReply({ ephemeral: true });
        const channels = await setupLegacyChannels(interaction.guild);
        const warnings = botPermissionWarnings(interaction.guild);
        return interaction.editReply([
          'Legacy-boten är konfigurerad.',
          `Alerts: ${channels.alerts}`,
          `Loggar: ${channels.logs}`,
          `Status: ${channels.status}`,
          `Välkomstkanal: ${channels.welcome}`,
          `TempVoice lobby: ${channels.tempVoice.lobby}`,
          `TempVoice panel: ${channels.tempVoice.panel}`,
          warnings.length ? `\nVarningar:\n${warnings.map((warning) => `• ${warning}`).join('\n')}` : '\nAlla viktiga botbehörigheter finns.'
        ].join('\n'));
      }

      if (commandName === 'tempvoice_setup') {
        if (!hasMenuPermission(interaction.member, 'setup')) {
          return interaction.reply({ content: 'Du saknar behörighet att köra /tempvoice_setup.', ephemeral: true });
        }
        await interaction.deferReply({ ephemeral: true });
        const tempVoice = await setupTempVoiceSystem(interaction.guild);
        return interaction.editReply([
          '✅ TempVoice är skapat och klart.',
          `Kategori: ${tempVoice.category.name}`,
          `Lobby: ${tempVoice.lobby}`,
          `Kontrollpanel: ${tempVoice.panel}`,
          '',
          'Användare går in i lobbyn och får automatiskt en egen röstkanal.'
        ].join('\n'));
      }

      if (commandName === 'tickets_start' || commandName === 'tickets_stop') {
        if (!hasMenuPermission(interaction.member, 'tickets', canClaimTicket(interaction.member))) {
          return interaction.reply({ content: 'Endast staff och admin kan styra reservtickets.', ephemeral: true });
        }
        await interaction.deferReply({ ephemeral: true });
        if (commandName === 'tickets_start') {
          const channels = await startEmergencyTickets(interaction.guild);
          await logAction('Emergency tickets started', [
            { name: 'Started by', value: `<@${interaction.user.id}>`, inline: true },
            { name: 'Panel', value: `<#${channels.panel.id}>`, inline: true }
          ], 0xffa500);
          return interaction.editReply(`Reservtickets är aktiverade i ${channels.panel}. Knappar, ticketkategori och transcripts är klara.`);
        }
        await stopEmergencyTickets();
        await logAction('Emergency tickets stopped', [
          { name: 'Stopped by', value: `<@${interaction.user.id}>`, inline: true }
        ], 0x22c55e);
        return interaction.editReply('Reservtickets är avstängda. Tickets hanteras på hemsidan igen.');
      }

      if (commandName === 'embed') {
        if (!hasMenuPermission(interaction.member, 'embed', canClaimTicket(interaction.member))) {
          return interaction.reply({ content: 'Du saknar behörighet att skicka embeds.', ephemeral: true });
        }
        const channel = options.getChannel('kanal');
        if (!channel?.isTextBased()) {
          return interaction.reply({ content: 'Välj en giltig textkanal.', ephemeral: true });
        }
        const title = options.getString('rubrik').trim();
        const description = options.getString('text').replace(/\\n/g, '\n').trim();
        const uploadedImage = options.getAttachment('bild');
        const imageUrlOption = options.getString('bild_url')?.trim();
        const thumbnail = options.getAttachment('miniatyr');
        const headerIcon = options.getAttachment('header_icon');
        const isSafeImageUrl = (value) => {
          if (!value) return true;
          try {
            const url = new URL(value);
            return url.protocol === 'https:';
          } catch {
            return false;
          }
        };
        if (!isSafeImageUrl(imageUrlOption)) {
          return interaction.reply({ content: `bild_url måste vara en giltig HTTPS-adress.`, ephemeral: true });
        }
        const colorInput = options.getString('farg')?.replace('#', '').trim() || '3b82f6';
        if (!/^[a-fA-F0-9]{6}$/.test(colorInput)) {
          return interaction.reply({ content: 'Färg måste vara sex hextecken, exempelvis #3b82f6.', ephemeral: true });
        }
        const embed = new EmbedBuilder()
          .setTitle(title)
          .setDescription(description)
          .setColor(Number.parseInt(colorInput, 16))
          .setTimestamp();
        const imageUrl = uploadedImage?.url || imageUrlOption;
        if (imageUrl) embed.setImage(imageUrl);
        if (thumbnail?.url) embed.setThumbnail(thumbnail.url);
        const footer = options.getString('footer')?.trim();
        if (footer) embed.setFooter({ text: footer });
        const header = options.getString('header')?.trim();
        if (header) embed.setAuthor({
          name: header,
          ...(headerIcon?.url ? { iconURL: headerIcon.url } : {})
        });
        await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
        await logAction('Custom embed sent', [
          { name: 'Staff', value: `<@${interaction.user.id}>`, inline: true },
          { name: 'Channel', value: `<#${channel.id}>`, inline: true },
          { name: 'Title', value: title, inline: false }
        ]);
        return interaction.reply({ content: `Embed skickad i ${channel}.`, ephemeral: true });
      }

      const moderationCommands = ['ban', 'kick', 'timeout', 'clear'];
      const commandAllowed = moderationCommands.includes(commandName)
        ? hasMenuPermission(interaction.member, 'moderation', hasPermission(interaction.member))
        : hasPermission(interaction.member);
      if (!commandAllowed) {
        return interaction.reply({ content: 'Du har inte behörighet att använda detta.', ephemeral: true });
      }

      if (commandName === 'status') {
        await checkLegacyHealth();
        const health = latestHealth || {};
        const permissions = botPermissionWarnings(interaction.guild);
        const embed = new EmbedBuilder()
          .setTitle('Legacy status')
          .addFields(
            { name: 'Webb', value: health.web ? '✅ Online' : '❌ Offline', inline: true },
            { name: 'Databas', value: health.database ? '✅ Online' : '❌ Offline', inline: true },
            { name: 'FiveM', value: health.fivem?.online ? `✅ ${health.fivem.players || 0}/${health.fivem.maxPlayers || 0}` : '❌ Offline', inline: true },
            { name: 'Botbehörigheter', value: permissions.length ? permissions.join('\n').slice(0, 1024) : '✅ Godkända', inline: false }
          )
          .setColor(health.web && health.database && health.fivem?.online ? 0x22c55e : 0xef4444)
          .setTimestamp();
        return interaction.reply({ embeds: [embed], ephemeral: true });
      }

      if (commandName === 'clear') {
        const amount = options.getInteger('amount');
        if (amount < 1 || amount > 100) {
          return interaction.reply({ content: 'Välj ett nummer mellan 1 och 100.', ephemeral: true });
        }
        const fetched = await interaction.channel.messages.fetch({ limit: amount });
        await interaction.channel.bulkDelete(fetched, true);
        return interaction.reply({ content: `Rensade ${fetched.size} meddelanden.`, ephemeral: true });
      }

      if (commandName === 'invites') {
        const guildInvites = await interaction.guild.invites.fetch();
        const counts = new Map();
        guildInvites.forEach((invite) => {
          const name = invite.inviter ? invite.inviter.tag : 'Unknown';
          counts.set(name, (counts.get(name) || 0) + (invite.uses || 0));
        });
        const text = [...counts.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 10)
          .map(([name, uses], index) => `${index + 1}. ${name}: ${uses}`)
          .join('\n') || 'Inga invites hittades.';
        const embed = new EmbedBuilder().setTitle('Top Inviters').setDescription(text).setColor(0x00ae86);
        return interaction.reply({ embeds: [embed] });
      }

      const user = options.getUser('user');
      const member = user ? await interaction.guild.members.fetch(user.id).catch(() => null) : null;
      const reason = options.getString('reason') || 'No reason provided';

      if (!member) {
        return interaction.reply({ content: 'Hittade inte den användaren i servern.', ephemeral: true });
      }
      if (
        member.id === interaction.user.id
        || member.id === interaction.guild.ownerId
        || member.permissions.has(PermissionsBitField.Flags.Administrator)
        || member.roles.cache.some((role) => protectedModerationRoleSet().has(role.id))
      ) {
        return interaction.reply({
          content: 'Du kan inte moderera dig själv, serverägaren eller ett skyddat personal-/administratörskonto.',
          ephemeral: true
        });
      }

      if (commandName === 'ban') {
        await member.ban({ reason });
        await interaction.reply(`${user.tag} har blivit bannad. Reason: ${reason}`);
        return logAction('User Banned', [
          { name: 'Executor', value: `<@${interaction.user.id}>`, inline: true },
          { name: 'Target', value: `<@${user.id}>`, inline: true },
          { name: 'Reason', value: reason, inline: false },
        ], 0xff0000);
      }

      if (commandName === 'kick') {
        await member.kick(reason);
        await interaction.reply(`${user.tag} har blivit kickad. Reason: ${reason}`);
        return logAction('User Kicked', [
          { name: 'Executor', value: `<@${interaction.user.id}>`, inline: true },
          { name: 'Target', value: `<@${user.id}>`, inline: true },
          { name: 'Reason', value: reason, inline: false },
        ], 0xffa500);
      }

      if (commandName === 'timeout') {
        const seconds = options.getInteger('duration');
        if (seconds < 1 || seconds > 2419200) {
          return interaction.reply({ content: 'Timeout måste vara mellan 1 sekund och 28 dagar.', ephemeral: true });
        }
        await member.timeout(seconds * 1000, reason);
        await interaction.reply(`${user.tag} har fått timeout i ${seconds} sekunder. Reason: ${reason}`);
        return logAction('User Timed Out', [
          { name: 'Executor', value: `<@${interaction.user.id}>`, inline: true },
          { name: 'Target', value: `<@${user.id}>`, inline: true },
          { name: 'Duration', value: `${seconds} seconds`, inline: true },
          { name: 'Reason', value: reason, inline: false },
        ], 0xffa500);
      }
    }

    if (
      (interaction.isStringSelectMenu() && interaction.customId === 'ticket_create')
      || (interaction.isButton() && ['close_ticket', 'confirm_close', 'deny_close', 'claim_ticket'].includes(interaction.customId))
    ) {
      if (emergencyTicketsEnabled) {
        // Continue into the legacy ticket handlers below.
      } else {
      return interaction.reply({
        content: 'Discord-tickets är borttagna. Använd ticketsystemet på hemsidan.',
        ephemeral: true
      });
      }
    }

    if (interaction.isStringSelectMenu() && interaction.customId === 'ticket_create') {
      const selected = interaction.values[0];
      const names = {
        support: 'support',
        dev_questions: 'utvecklare',
        complaint: 'klagomal',
      };
      const safeName = names[selected] || 'ticket';

      const ticketChannel = await interaction.guild.channels.create({
        name: `${safeName}-${interaction.user.username}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 90),
        type: ChannelType.GuildText,
        parent: ticketCategoryId,
        permissionOverwrites: [
          { id: interaction.guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] },
          {
            id: interaction.user.id,
            allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ReadMessageHistory],
          },
          {
            id: staffRoleId,
            allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ReadMessageHistory],
          },
        ],
      });

      const embed = new EmbedBuilder()
        .setTitle('Ticket Created')
        .setDescription('Staff kommer hjälpa dig snart.')
        .addFields(
          { name: 'Ticket Owner', value: `<@${interaction.user.id}>`, inline: true },
          { name: 'Claimed by', value: 'Not claimed yet', inline: true }
        )
        .setColor(0x00ae86)
        .setTimestamp();

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('close_ticket').setLabel('Close Ticket').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('claim_ticket').setLabel('Claim Ticket').setStyle(ButtonStyle.Primary)
      );

      await ticketChannel.send({ content: `<@${interaction.user.id}> <@&${staffRoleId}>`, embeds: [embed], components: [row] });
      return interaction.reply({ content: `Din ticket är skapad: ${ticketChannel}`, ephemeral: true });
    }

    if (interaction.isButton()) {
      const channel = interaction.channel;

      if (interaction.customId === 'close_ticket') {
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('confirm_close').setLabel('Confirm').setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId('deny_close').setLabel('Deny').setStyle(ButtonStyle.Secondary)
        );
        return interaction.reply({ content: 'Är du säker på att du vill stänga ticketen?', components: [row], ephemeral: true });
      }

      if (interaction.customId === 'deny_close') {
        return interaction.update({ content: 'Stängning avbruten.', components: [] });
      }

      if (interaction.customId === 'confirm_close') {
        await interaction.deferUpdate();
        const transcript = await createTranscript(channel);
        const transcriptChannel = await fetchChannel(transcriptLogChannelId);
        if (transcriptChannel) {
          const dir = ensureTranscriptsDirectory();
          const filePath = path.join(dir, `${channel.id}.txt`);
          fs.writeFileSync(filePath, transcript || 'No messages found.');
          await transcriptChannel.send({ content: `Transcript for ${channel.name}`, files: [filePath] });
          fs.unlinkSync(filePath);
        }
        return channel.delete().catch(console.error);
      }

      if (interaction.customId === 'claim_ticket') {
        if (!canClaimTicket(interaction.member)) {
          return interaction.reply({ content: 'Du har inte behörighet att claima denna ticket.', ephemeral: true });
        }

        const message = interaction.message;
        const embed = message.embeds[0];
        if (!embed) return interaction.reply({ content: 'Kunde inte hitta ticket-embed.', ephemeral: true });

        const claimedEmbed = EmbedBuilder.from(embed).spliceFields(1, 1, {
          name: 'Claimed by',
          value: `<@${interaction.user.id}>`,
          inline: true,
        });
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('close_ticket').setLabel('Close Ticket').setStyle(ButtonStyle.Danger)
        );
        await message.edit({ embeds: [claimedEmbed], components: [row] });
        return interaction.reply({ content: 'Du har claimat denna ticket.', ephemeral: true });
      }
    }
  } catch (error) {
    console.error('Interaction error:', error);
    const detail = String(error.message || error).slice(0, 1500);
    const payload = { content: `Något gick fel.${detail ? `\n\`${detail}\`` : ' Kolla bot-console/loggarna.'}`, ephemeral: true };
    if (interaction.deferred || interaction.replied) return interaction.followUp(payload).catch(() => null);
    return interaction.reply(payload).catch(() => null);
  }
});

client.login(token);

import { DatabaseSync } from 'node:sqlite';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const defaultDatabasePath = path.join(__dirname, '..', 'data', 'legacy-v4.db');
export const databasePath = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : defaultDatabasePath;
const dataDir = path.dirname(databasePath);
fs.mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(databasePath);
try {
  fs.chmodSync(databasePath, 0o600);
} catch {}
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA busy_timeout = 5000');

// Compatibility helper: better-sqlite3 has db.transaction(), but node:sqlite does not.
// This keeps the rest of the server code working on Node 24 without native build tools.
db.transaction = function transaction(fn) {
  return (...args) => {
    db.exec('BEGIN');
    try {
      const result = fn(...args);
      db.exec('COMMIT');
      return result;
    } catch (error) {
      try {
        db.exec('ROLLBACK');
      } catch {}
      throw error;
    }
  };
};

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  discord_id TEXT UNIQUE NOT NULL,
  username TEXT,
  global_name TEXT,
  avatar TEXT,
  roles_json TEXT DEFAULT '[]',
  whitelisted INTEGER DEFAULT 0,
  is_admin INTEGER DEFAULT 0,
  is_developer INTEGER DEFAULT 0,
  last_web_seen_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  character_name TEXT,
  age TEXT,
  experience TEXT,
  why_join TEXT,
  character_story TEXT,
  rules_answer TEXT,
  status TEXT DEFAULT 'pending',
  admin_note TEXT,
  reviewed_by INTEGER,
  reviewed_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT DEFAULT 'open',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS ticket_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  message TEXT NOT NULL,
  is_admin INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (ticket_id) REFERENCES tickets(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS ticket_staff_assignments (
  ticket_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  is_claimant INTEGER NOT NULL DEFAULT 0,
  assigned_by INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (ticket_id, user_id),
  FOREIGN KEY (ticket_id) REFERENCES tickets(id),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (assigned_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS dev_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  progress_text TEXT DEFAULT '',
  script_name TEXT DEFAULT '',
  script_path TEXT DEFAULT '',
  status TEXT DEFAULT 'todo',
  priority TEXT DEFAULT 'normal',
  created_by INTEGER,
  assigned_to INTEGER,
  source_ticket_id INTEGER,
  gitea_issue_id INTEGER,
  gitea_issue_number INTEGER,
  gitea_issue_url TEXT DEFAULT '',
  gitea_issue_state TEXT DEFAULT '',
  gitea_pr_number INTEGER,
  gitea_pr_url TEXT DEFAULT '',
  gitea_pr_state TEXT DEFAULT '',
  gitea_actions_status TEXT DEFAULT '',
  gitea_last_event_at TEXT,
  sort_order INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id),
  FOREIGN KEY (assigned_to) REFERENCES users(id),
  FOREIGN KEY (source_ticket_id) REFERENCES tickets(id)
);

CREATE TABLE IF NOT EXISTS dev_task_assignees (
  task_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (task_id, user_id),
  FOREIGN KEY (task_id) REFERENCES dev_tasks(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS dev_task_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (task_id) REFERENCES dev_tasks(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS gitea_webhook_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT UNIQUE,
  event_type TEXT NOT NULL,
  action TEXT DEFAULT '',
  task_id INTEGER,
  delivery_json TEXT DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (task_id) REFERENCES dev_tasks(id)
);

CREATE TABLE IF NOT EXISTS dev_installer_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  requested_by_discord_id TEXT DEFAULT '',
  requested_by_name TEXT DEFAULT '',
  reviewed_by_discord_id TEXT DEFAULT '',
  reviewed_by_name TEXT DEFAULT '',
  reviewed_at TEXT,
  gitea_username TEXT DEFAULT '',
  gitea_token_name TEXT DEFAULT '',
  package_filename TEXT DEFAULT '',
  package_password_encrypted TEXT DEFAULT '',
  package_build_version TEXT DEFAULT '',
  install_token_encrypted TEXT DEFAULT '',
  fingerprint_json TEXT DEFAULT '',
  first_seen_at TEXT,
  last_seen_at TEXT,
  revoked_at TEXT,
  revoked_by INTEGER,
  revoked_reason TEXT DEFAULT '',
  superseded_at TEXT,
  error TEXT DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);



CREATE TABLE IF NOT EXISTS dev_changelogs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  version TEXT DEFAULT '',
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  is_public INTEGER DEFAULT 0,
  created_by INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS dev_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  pinned INTEGER DEFAULT 0,
  created_by INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS player_warnings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'warning',
  reason TEXT NOT NULL,
  evidence_json TEXT DEFAULT '[]',
  created_by INTEGER NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS discord_bans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_user_id INTEGER,
  target_discord_id TEXT NOT NULL,
  target_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  evidence_json TEXT DEFAULT '[]',
  banned_by INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'success',
  error_message TEXT DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (target_user_id) REFERENCES users(id),
  FOREIGN KEY (banned_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS ban_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ban_kind TEXT NOT NULL DEFAULT 'discord',
  reference_id INTEGER NOT NULL,
  target_user_id INTEGER,
  target_identifier TEXT NOT NULL,
  target_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  evidence_json TEXT DEFAULT '[]',
  created_by INTEGER,
  review_due_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  decision TEXT DEFAULT '',
  decision_note TEXT DEFAULT '',
  reviewed_by INTEGER,
  reviewed_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (ban_kind, reference_id),
  FOREIGN KEY (target_user_id) REFERENCES users(id),
  FOREIGN KEY (created_by) REFERENCES users(id),
  FOREIGN KEY (reviewed_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS staff_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  pinned INTEGER DEFAULT 0,
  created_by INTEGER NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS player_staff_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  body TEXT NOT NULL,
  created_by INTEGER NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS moderation_appeals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  reference_id INTEGER NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  staff_reply TEXT DEFAULT '',
  reviewed_by INTEGER,
  reviewed_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (reviewed_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id INTEGER,
  actor_discord_id TEXT DEFAULT '',
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT DEFAULT '',
  target_id TEXT DEFAULT '',
  summary TEXT DEFAULT '',
  metadata_json TEXT DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (actor_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS ip_bans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip_address TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_by INTEGER NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  revoked_by INTEGER,
  revoked_at TEXT,
  FOREIGN KEY (created_by) REFERENCES users(id),
  FOREIGN KEY (revoked_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS user_two_factor (
  user_id INTEGER PRIMARY KEY,
  secret_encrypted TEXT NOT NULL,
  recovery_codes_json TEXT NOT NULL DEFAULT '[]',
  last_used_step INTEGER DEFAULT -1,
  enabled_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS staff_notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  audience TEXT NOT NULL DEFAULT 'staff',
  title TEXT NOT NULL,
  body TEXT DEFAULT '',
  href TEXT DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  read_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (notification_id, user_id),
  FOREIGN KEY (notification_id) REFERENCES staff_notifications(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS database_backups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  filename TEXT UNIQUE NOT NULL,
  size_bytes INTEGER DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'automatic',
  status TEXT NOT NULL DEFAULT 'ready',
  created_by INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  restored_at TEXT,
  restored_by INTEGER,
  drill_status TEXT NOT NULL DEFAULT 'pending',
  drill_checked_at TEXT,
  drill_error TEXT,
  drill_duration_ms INTEGER,
  FOREIGN KEY (created_by) REFERENCES users(id),
  FOREIGN KEY (restored_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS portal_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_by INTEGER,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (updated_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS server_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'waiting',
  joined_at TEXT DEFAULT CURRENT_TIMESTAMP,
  ready_at TEXT,
  ready_expires_at TEXT,
  admitted_at TEXT,
  in_game_at TEXT,
  disconnected_at TEXT,
  reconnect_expires_at TEXT,
  last_seen_at TEXT DEFAULT CURRENT_TIMESTAMP,
  ip_hash TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS player_identifiers (
  discord_id TEXT PRIMARY KEY,
  citizen_id TEXT DEFAULT '',
  license_id TEXT DEFAULT '',
  license2_id TEXT DEFAULT '',
  fivem_id TEXT DEFAULT '',
  steam_id TEXT DEFAULT '',
  last_source INTEGER,
  last_seen_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS live_map_markers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT NOT NULL,
  description TEXT DEFAULT '',
  x REAL NOT NULL,
  y REAL NOT NULL,
  z REAL DEFAULT 0,
  heading REAL DEFAULT 0,
  color TEXT NOT NULL DEFAULT 'amber',
  marker_type TEXT NOT NULL DEFAULT 'custom',
  source TEXT NOT NULL DEFAULT 'portal',
  created_by INTEGER,
  created_by_name TEXT DEFAULT '',
  created_by_discord_id TEXT DEFAULT '',
  player_source INTEGER,
  expires_at TEXT,
  deleted_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS ingame_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_discord_id TEXT NOT NULL,
  reporter_name TEXT NOT NULL,
  player_source INTEGER,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  claimed_by INTEGER,
  claimed_discord_id TEXT,
  claimed_name TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  closed_at TEXT,
  FOREIGN KEY (claimed_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS ingame_report_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  report_id INTEGER NOT NULL,
  author_type TEXT NOT NULL,
  author_discord_id TEXT,
  author_name TEXT NOT NULL,
  message TEXT NOT NULL,
  origin TEXT NOT NULL DEFAULT 'ingame',
  delivered_ingame INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (report_id) REFERENCES ingame_reports(id)
);

CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT DEFAULT 'update',
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  image_url TEXT DEFAULT '',
  author_id INTEGER,
  is_published INTEGER DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (author_id) REFERENCES users(id)
);



CREATE TABLE IF NOT EXISTS legal_acceptances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  discord_id TEXT NOT NULL,
  terms_version TEXT NOT NULL,
  privacy_version TEXT NOT NULL,
  accepted_terms INTEGER NOT NULL DEFAULT 0,
  acknowledged_privacy INTEGER NOT NULL DEFAULT 0,
  ip_address TEXT DEFAULT '',
  user_agent TEXT DEFAULT '',
  accepted_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS legal_preauth_acceptances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT UNIQUE NOT NULL,
  terms_version TEXT NOT NULL,
  privacy_version TEXT NOT NULL,
  accepted_terms INTEGER NOT NULL DEFAULT 1,
  acknowledged_privacy INTEGER NOT NULL DEFAULT 1,
  ip_address TEXT DEFAULT '',
  user_agent TEXT DEFAULT '',
  accepted_at TEXT DEFAULT CURRENT_TIMESTAMP,
  linked_user_id INTEGER,
  linked_discord_id TEXT,
  linked_at TEXT,
  FOREIGN KEY (linked_user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS content_pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  updated_by INTEGER,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (updated_by) REFERENCES users(id)
);
`);

db.exec(`
CREATE INDEX IF NOT EXISTS idx_legal_acceptances_user_version
  ON legal_acceptances (user_id, terms_version, privacy_version, accepted_at DESC);
CREATE INDEX IF NOT EXISTS idx_legal_preauth_version_hash
  ON legal_preauth_acceptances (terms_version, privacy_version, token_hash);
CREATE INDEX IF NOT EXISTS idx_legal_preauth_linked_user
  ON legal_preauth_acceptances (linked_user_id, linked_at DESC);
CREATE INDEX IF NOT EXISTS idx_applications_user_status_created
  ON applications (user_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_user_updated
  ON tickets (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_category_status_updated
  ON tickets (category, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket_created
  ON ticket_messages (ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ticket_staff_assignments_user
  ON ticket_staff_assignments (user_id, ticket_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ticket_single_claimant
  ON ticket_staff_assignments (ticket_id)
  WHERE is_claimant = 1;
CREATE INDEX IF NOT EXISTS idx_dev_tasks_status_order
  ON dev_tasks (status, sort_order, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_dev_task_assignees_user
  ON dev_task_assignees (user_id, task_id);
CREATE INDEX IF NOT EXISTS idx_dev_task_comments_task_created
  ON dev_task_comments (task_id, created_at);
CREATE INDEX IF NOT EXISTS idx_gitea_webhook_events_task
  ON gitea_webhook_events (task_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dev_installer_requests_user
  ON dev_installer_requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dev_installer_requests_status
  ON dev_installer_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_player_warnings_user_created
  ON player_warnings (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_discord_bans_target_created
  ON discord_bans (target_discord_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_discord_bans_author_created
  ON discord_bans (banned_by, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ban_reviews_status_due
  ON ban_reviews (status, review_due_at DESC);
CREATE INDEX IF NOT EXISTS idx_ban_reviews_target
  ON ban_reviews (target_identifier, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created
  ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created
  ON audit_logs (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ip_bans_ip_active
  ON ip_bans (ip_address, revoked_at);
CREATE INDEX IF NOT EXISTS idx_staff_notifications_created
  ON staff_notifications (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_database_backups_created
  ON database_backups (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_staff_notes_pinned_updated
  ON staff_notes (pinned DESC, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_player_staff_notes_user_created
  ON player_staff_notes (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_moderation_appeals_status_created
  ON moderation_appeals (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_moderation_appeals_user_created
  ON moderation_appeals (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_server_queue_status_joined
  ON server_queue (status, joined_at);
CREATE INDEX IF NOT EXISTS idx_server_queue_ready_expiry
  ON server_queue (status, ready_expires_at);
CREATE INDEX IF NOT EXISTS idx_ingame_reports_status_updated
  ON ingame_reports (status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_ingame_reports_reporter
  ON ingame_reports (reporter_discord_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_live_map_markers_active
  ON live_map_markers (deleted_at, expires_at, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ingame_report_messages_report
  ON ingame_report_messages (report_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ingame_report_messages_delivery
  ON ingame_report_messages (delivered_ingame, author_type, created_at);
CREATE INDEX IF NOT EXISTS idx_dev_notes_pinned_updated
  ON dev_notes (pinned DESC, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_announcements_published_created
  ON announcements (is_published, created_at DESC);
`);

db.prepare(`
  INSERT OR IGNORE INTO portal_settings (key, value) VALUES ('maintenance_mode', 'false')
`).run();


for (const migration of [
  'ALTER TABLE users ADD COLUMN is_developer INTEGER DEFAULT 0',
  'ALTER TABLE users ADD COLUMN last_web_seen_at TEXT',
  'ALTER TABLE dev_tasks ADD COLUMN priority TEXT DEFAULT \'normal\'',
  'ALTER TABLE dev_tasks ADD COLUMN progress_text TEXT DEFAULT \'\'',
  'ALTER TABLE dev_tasks ADD COLUMN script_name TEXT DEFAULT \'\'',
  'ALTER TABLE dev_tasks ADD COLUMN script_path TEXT DEFAULT \'\'',
  'ALTER TABLE dev_tasks ADD COLUMN assigned_to INTEGER',
  'ALTER TABLE dev_tasks ADD COLUMN sort_order INTEGER DEFAULT 0',
  'ALTER TABLE player_warnings ADD COLUMN evidence_json TEXT DEFAULT \'[]\'',
  'ALTER TABLE discord_bans ADD COLUMN evidence_json TEXT DEFAULT \'[]\'',
  'ALTER TABLE announcements ADD COLUMN image_url TEXT DEFAULT \'\'',
  'ALTER TABLE announcements ADD COLUMN kind TEXT DEFAULT \'update\'',
  'ALTER TABLE staff_notifications ADD COLUMN audience TEXT NOT NULL DEFAULT \'staff\'',
  'ALTER TABLE server_queue ADD COLUMN in_game_at TEXT',
  'ALTER TABLE server_queue ADD COLUMN disconnected_at TEXT',
  'ALTER TABLE server_queue ADD COLUMN reconnect_expires_at TEXT',
  'ALTER TABLE server_queue ADD COLUMN ip_hash TEXT',
  'ALTER TABLE database_backups ADD COLUMN drill_status TEXT NOT NULL DEFAULT \'pending\'',
  'ALTER TABLE database_backups ADD COLUMN drill_checked_at TEXT',
  'ALTER TABLE database_backups ADD COLUMN drill_error TEXT',
  'ALTER TABLE database_backups ADD COLUMN drill_duration_ms INTEGER',
  'ALTER TABLE dev_tasks ADD COLUMN source_ticket_id INTEGER',
  'ALTER TABLE dev_tasks ADD COLUMN gitea_issue_id INTEGER',
  'ALTER TABLE dev_tasks ADD COLUMN gitea_issue_number INTEGER',
  'ALTER TABLE dev_tasks ADD COLUMN gitea_issue_url TEXT DEFAULT \'\'',
  'ALTER TABLE dev_tasks ADD COLUMN gitea_issue_state TEXT DEFAULT \'\'',
  'ALTER TABLE dev_tasks ADD COLUMN gitea_pr_number INTEGER',
  'ALTER TABLE dev_tasks ADD COLUMN gitea_pr_url TEXT DEFAULT \'\'',
  'ALTER TABLE dev_tasks ADD COLUMN gitea_pr_state TEXT DEFAULT \'\'',
  'ALTER TABLE dev_tasks ADD COLUMN gitea_actions_status TEXT DEFAULT \'\'',
  'ALTER TABLE dev_tasks ADD COLUMN gitea_last_event_at TEXT',
  'ALTER TABLE dev_installer_requests ADD COLUMN gitea_token_name TEXT DEFAULT \'\'',
  'ALTER TABLE dev_installer_requests ADD COLUMN package_password_encrypted TEXT DEFAULT \'\'',
  'ALTER TABLE dev_installer_requests ADD COLUMN package_build_version TEXT DEFAULT \'\'',
  'ALTER TABLE dev_installer_requests ADD COLUMN install_token_encrypted TEXT DEFAULT \'\'',
  'ALTER TABLE dev_installer_requests ADD COLUMN fingerprint_json TEXT DEFAULT \'\'',
  'ALTER TABLE dev_installer_requests ADD COLUMN first_seen_at TEXT',
  'ALTER TABLE dev_installer_requests ADD COLUMN last_seen_at TEXT',
  'ALTER TABLE dev_installer_requests ADD COLUMN revoked_at TEXT',
  'ALTER TABLE dev_installer_requests ADD COLUMN revoked_by INTEGER',
  'ALTER TABLE dev_installer_requests ADD COLUMN revoked_reason TEXT DEFAULT \'\'',
  'ALTER TABLE dev_installer_requests ADD COLUMN superseded_at TEXT'
]) {
  try {
    db.prepare(migration).run();
  } catch (error) {
    if (!String(error.message || '').includes('duplicate column name')) {
      console.warn('Database migration warning:', error.message);
    }
  }
}

db.exec(`
CREATE INDEX IF NOT EXISTS idx_server_queue_reconnect_expiry
  ON server_queue (status, reconnect_expires_at);
CREATE INDEX IF NOT EXISTS idx_server_queue_ip_status
  ON server_queue (ip_hash, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_dev_tasks_source_ticket
  ON dev_tasks (source_ticket_id)
  WHERE source_ticket_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_dev_tasks_gitea_issue
  ON dev_tasks (gitea_issue_number);
CREATE INDEX IF NOT EXISTS idx_dev_tasks_gitea_pr
  ON dev_tasks (gitea_pr_number);
CREATE INDEX IF NOT EXISTS idx_dev_tasks_script
  ON dev_tasks (script_name, status, updated_at DESC);
`);

// Backfill old single-assignee todos into the new multi-assignee table.
db.prepare(`
  INSERT OR IGNORE INTO dev_task_assignees (task_id, user_id)
  SELECT id, assigned_to
  FROM dev_tasks
  WHERE assigned_to IS NOT NULL
`).run();

const defaultPages = [
  ['regler', 'Regler', '<h2>Regler</h2><p>Admin kan ändra denna sida i adminpanelen.</p>'],
  ['lagbok', 'Lagbok', '<h2>Lagbok</h2><p>Admin kan ändra denna sida i adminpanelen.</p>'],
  ['kortkommandon', 'Kortkommandon', '<h2>Kortkommandon</h2><p>Admin kan ändra denna sida i adminpanelen.</p>']
];

const insertPage = db.prepare('INSERT OR IGNORE INTO content_pages (slug, title, content) VALUES (?, ?, ?)');
for (const page of defaultPages) insertPage.run(...page);

const countAnnouncements = db.prepare('SELECT COUNT(*) as count FROM announcements').get().count;
if (countAnnouncements === 0) {
  db.prepare('INSERT INTO announcements (title, body) VALUES (?, ?)').run(
    'Välkommen till Legacy',
    'Portalen är uppdaterad till V4 med React, Tailwind, ansökningar, tickets och adminpanel.'
  );
}

function envIds(name) {
  return String(process.env[name] || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

const HEAD_OF_DEVELOPMENT_ROLE_IDS = ['1286375145908473896'];

function hasAnyRole(roles = [], ids = []) {
  return ids.some((id) => roles.includes(id));
}

function getRoleFlags(user, roles = []) {
  if (!user) {
    return {
      displayRole: 'applicant',
      isOwner: false,
      isHeadOfDevelopment: false,
      isDeveloper: false,
      isAdmin: false,
      isStaff: false,
      whitelisted: false,
      canAccessDev: false,
      canAccessAdmin: false,
      canManageTickets: false,
      canAccessWhitelist: false
    };
  }

  const isHeadOfDevelopment = hasAnyRole(roles, HEAD_OF_DEVELOPMENT_ROLE_IDS);
  const isOwner = isHeadOfDevelopment || hasAnyRole(roles, envIds('OWNER_ROLE_IDS')) || envIds('OWNER_DISCORD_IDS').includes(user.discord_id);
  const hasDeveloperRole = hasAnyRole(roles, envIds('DEV_ROLE_IDS')) || hasAnyRole(roles, envIds('DEVELOPER_ROLE_IDS')) || envIds('DEV_DISCORD_IDS').includes(user.discord_id) || envIds('DEVELOPER_DISCORD_IDS').includes(user.discord_id);
  const hasAdminRole = hasAnyRole(roles, envIds('ADMIN_ROLE_IDS')) || envIds('ADMIN_DISCORD_IDS').includes(user.discord_id);
  const hasStaffRole = hasAnyRole(roles, envIds('STAFF_ROLE_IDS')) || envIds('STAFF_DISCORD_IDS').includes(user.discord_id);
  const hasWhitelistRole = hasAnyRole(roles, [...envIds('WHITELIST_ROLE_ID'), ...envIds('WHITELIST_ROLE_IDS')]);

  // Display role priority: Head of Development > Ägare > Utvecklare > Admin > Staff > Whitelist > Sökande.
  const isDeveloper = isOwner || hasDeveloperRole || Boolean(user.is_developer);
  const isAdmin = isOwner || hasAdminRole || Boolean(user.is_admin);
  const isStaff = hasStaffRole;
  const whitelisted = Boolean(user.whitelisted) || hasWhitelistRole;

  let displayRole = 'applicant';
  if (isHeadOfDevelopment) displayRole = 'headDevelopment';
  else if (isOwner) displayRole = 'owner';
  else if (isDeveloper) displayRole = 'developer';
  else if (isAdmin) displayRole = 'admin';
  else if (isStaff) displayRole = 'staff';
  else if (whitelisted) displayRole = 'whitelisted';

  const canAccessDev = isOwner || isDeveloper;
  // Devs see everything. Staff does not get full admin tools.
  const canAccessAdmin = isOwner || isDeveloper || isAdmin;
  const canManageTickets = canAccessAdmin || isStaff;
  const canAccessWhitelist = whitelisted || canAccessAdmin || canManageTickets;

  return {
    displayRole,
    isOwner,
    isHeadOfDevelopment,
    isDeveloper,
    isAdmin,
    isStaff,
    whitelisted,
    canAccessDev,
    canAccessAdmin,
    canManageTickets,
    canAccessWhitelist
  };
}

export function getPublicUser(user) {
  if (!user) return null;
  const roles = safeJson(user.roles_json, []);
  const flags = getRoleFlags(user, roles);

  return {
    id: user.id,
    discordId: user.discord_id,
    username: user.username,
    globalName: user.global_name,
    avatar: user.avatar,
    avatarUrl: user.avatar
      ? `https://cdn.discordapp.com/avatars/${user.discord_id}/${user.avatar}.png?size=128`
      : `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(user.global_name || user.username || 'Legacy')}`,
    roles,
    ...flags
  };
}

export function safeJson(value, fallback) {
  try {
    return JSON.parse(value || '');
  } catch {
    return fallback;
  }
}

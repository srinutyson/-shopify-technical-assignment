
import Database from 'better-sqlite3';

import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { env } from '../config/env.js';

const databasePath = resolve(env.DATABASE_PATH);

mkdirSync(dirname(databasePath), { recursive: true });

const database = new Database(databasePath);

database.pragma('journal_mode = WAL');
database.pragma('busy_timeout = 5000');

database.exec(`
  CREATE TABLE IF NOT EXISTS webhook_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    event_id TEXT NOT NULL UNIQUE,
    webhook_id TEXT NOT NULL UNIQUE,

    shop_domain TEXT NOT NULL,
    topic TEXT NOT NULL,

    resource_id TEXT,

    payload_json TEXT NOT NULL,

    triggered_at TEXT,
    received_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_webhook_events_resource
    ON webhook_events(resource_id);

  CREATE INDEX IF NOT EXISTS idx_webhook_events_received
    ON webhook_events(received_at);
`);

const insertEvent = database.prepare(`
  INSERT OR IGNORE INTO webhook_events (
    event_id,
    webhook_id,
    shop_domain,
    topic,
    resource_id,
    payload_json,
    triggered_at,
    received_at
  )
  VALUES (
    @eventId,
    @webhookId,
    @shopDomain,
    @topic,
    @resourceId,
    @payloadJson,
    @triggeredAt,
    @receivedAt
  )
`);

export function recordWebhookEvent(event) {
  const result = insertEvent.run({
    ...event,
    payloadJson: JSON.stringify(event.payload)
  });

  return {
    duplicate: result.changes === 0,
    recorded: result.changes === 1
  };
}

export function getWebhookEventCount() {
  const result = database
    .prepare('SELECT COUNT(*) AS count FROM webhook_events')
    .get();

  return result.count;
}

export function closeWebhookDatabase() {
  if (database.open) {
    database.close();
  }
}

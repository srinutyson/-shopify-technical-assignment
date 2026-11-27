import Database from 'better-sqlite3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(currentDir, '..', 'data');
const databasePath = path.join(dataDir, 'master-logs.sqlite');

const fs = await import('node:fs/promises');
await fs.mkdir(dataDir, { recursive: true });

export const db = new Database(databasePath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS stores (
    shop_domain TEXT PRIMARY KEY,
    store_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'connected',
    connected_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id TEXT PRIMARY KEY,
    shop_domain TEXT NOT NULL,
    webhook_id TEXT NOT NULL UNIQUE,
    event_id TEXT,
    topic TEXT NOT NULL,
    category TEXT NOT NULL,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT,
    resource_name TEXT,
    description TEXT NOT NULL,
    actor_name TEXT NOT NULL DEFAULT 'Unknown',
    actor_type TEXT NOT NULL DEFAULT 'Unknown',
    source TEXT NOT NULL,
    occurred_at TEXT NOT NULL,
    received_at TEXT NOT NULL,
    api_version TEXT,
    before_json TEXT,
    after_json TEXT,
    payload_json TEXT NOT NULL,
    FOREIGN KEY (shop_domain) REFERENCES stores(shop_domain)
  );

  CREATE INDEX IF NOT EXISTS idx_activity_shop_time
    ON activity_logs(shop_domain, occurred_at DESC);
  CREATE INDEX IF NOT EXISTS idx_activity_category_action
    ON activity_logs(category, action);
  CREATE INDEX IF NOT EXISTS idx_activity_actor_type
    ON activity_logs(actor_type);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_activity_event_topic
    ON activity_logs(event_id, topic)
    WHERE event_id IS NOT NULL;
`);

export function registerStore({ shopDomain, storeName }) {
  const normalizedDomain = String(shopDomain).trim().toLowerCase();
  db.prepare(`
    INSERT INTO stores (shop_domain, store_name, status, connected_at)
    VALUES (?, ?, 'connected', ?)
    ON CONFLICT(shop_domain) DO UPDATE SET
      store_name = excluded.store_name,
      status = 'connected'
  `).run(normalizedDomain, storeName || normalizedDomain, new Date().toISOString());
}

export function listStores() {
  return db.prepare(`
    SELECT shop_domain AS shopDomain, store_name AS storeName,
           status, connected_at AS connectedAt
    FROM stores ORDER BY store_name COLLATE NOCASE
  `).all();
}

export function saveActivity(activity) {
  const result = db.prepare(`
    INSERT OR IGNORE INTO activity_logs (
      id, shop_domain, webhook_id, event_id, topic, category, action,
      resource_type, resource_id, resource_name, description,
      actor_name, actor_type, source, occurred_at, received_at,
      api_version, before_json, after_json, payload_json
    ) VALUES (
      @id, @shopDomain, @webhookId, @eventId, @topic, @category, @action,
      @resourceType, @resourceId, @resourceName, @description,
      @actorName, @actorType, @source, @occurredAt, @receivedAt,
      @apiVersion, @beforeJson, @afterJson, @payloadJson
    )
  `).run(activity);

  return { inserted: result.changes === 1 };
}

const ACTIVITY_SELECT = `
  SELECT a.id, a.shop_domain AS shopDomain, s.store_name AS storeName,
         a.webhook_id AS webhookId, a.event_id AS eventId, a.topic,
         a.category, a.action, a.resource_type AS resourceType,
         a.resource_id AS resourceId, a.resource_name AS resourceName,
         a.description, a.actor_name AS actorName, a.actor_type AS actorType,
         a.source, a.occurred_at AS occurredAt, a.received_at AS receivedAt,
         a.api_version AS apiVersion, a.before_json AS beforeJson,
         a.after_json AS afterJson, a.payload_json AS payloadJson
  FROM activity_logs a
  JOIN stores s ON s.shop_domain = a.shop_domain
`;

function buildActivityFilter({ store, category, action, actorType, search, from, to }) {
  const where = [];
  const values = {};

  if (store) { where.push('a.shop_domain = @store'); values.store = store; }
  if (category) { where.push('a.category = @category'); values.category = category; }
  if (action) { where.push('a.action = @action'); values.action = action; }
  if (actorType) { where.push('a.actor_type = @actorType'); values.actorType = actorType; }
  if (from) { where.push('a.occurred_at >= @from'); values.from = from; }
  if (to) { where.push('a.occurred_at <= @to'); values.to = to; }
  if (search) {
    where.push('(a.resource_name LIKE @search OR a.resource_id LIKE @search OR a.description LIKE @search)');
    values.search = `%${search}%`;
  }

  return {
    clause: where.length ? `WHERE ${where.join(' AND ')}` : '',
    values
  };
}

export function listActivities({ store, category, action, actorType, search, from, to, page, limit }) {
  const { clause, values } = buildActivityFilter({ store, category, action, actorType, search, from, to });
  const total = db.prepare(`SELECT COUNT(*) AS count FROM activity_logs a ${clause}`).get(values).count;
  const items = db.prepare(`${ACTIVITY_SELECT} ${clause}
    ORDER BY a.occurred_at DESC, a.received_at DESC
    LIMIT @limit OFFSET @offset`)
    .all({ ...values, limit, offset: (page - 1) * limit });

  return { items: items.map(parseActivity), total, page, limit };
}

export function getActivitySummary(filters = {}) {
  const { clause, values } = buildActivityFilter(filters);
  const activityCounts = db.prepare(`
    SELECT
      COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN a.actor_type = 'Unknown' THEN 1 ELSE 0 END), 0) AS unknownActors
    FROM activity_logs a ${clause}
  `).get(values);
  const connectedStores = db.prepare(`
    SELECT COUNT(*) AS count FROM stores WHERE status = 'connected'
  `).get().count;

  return {
    totalActivities: activityCounts.total,
    unknownActors: activityCounts.unknownActors,
    connectedStores
  };
}

export function getActivityById(id) {
  const item = db.prepare(`${ACTIVITY_SELECT} WHERE a.id = ?`).get(id);
  return item ? parseActivity(item) : null;
}

function parseActivity(item) {
  return {
    ...item,
    before: item.beforeJson ? JSON.parse(item.beforeJson) : null,
    after: item.afterJson ? JSON.parse(item.afterJson) : null,
    payload: JSON.parse(item.payloadJson)
  };
}

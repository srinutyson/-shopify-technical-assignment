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

-- ============================================================
-- GlobalTrade Hub - E-commerce Expansion
-- Payments, Messaging, Store Connections, Listings, Sourcing
-- ============================================================

-- ---- Payments ----
-- Extra payment-tracking columns on orders
ALTER TABLE orders ADD COLUMN payment_provider TEXT; -- stripe | demo | bank_transfer
ALTER TABLE orders ADD COLUMN payment_ref TEXT;       -- Stripe checkout session id / payment intent id
ALTER TABLE orders ADD COLUMN paid_at DATETIME;

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  buyer_id INTEGER NOT NULL,
  amount REAL NOT NULL,
  currency TEXT DEFAULT 'USD',
  provider TEXT NOT NULL DEFAULT 'demo', -- stripe | demo
  provider_ref TEXT,                      -- Stripe session/payment intent id
  status TEXT NOT NULL DEFAULT 'pending', -- pending | succeeded | failed | refunded
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES orders(id),
  FOREIGN KEY (buyer_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_buyer ON payments(buyer_id);

-- ---- Messaging (buyer <-> supplier conversations) ----
CREATE TABLE IF NOT EXISTS conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  buyer_id INTEGER NOT NULL,       -- the buyer/dropshipper user
  seller_user_id INTEGER NOT NULL, -- the manufacturer/wholesaler user
  supplier_id INTEGER,             -- suppliers.id for convenience
  product_id INTEGER,              -- optional product context
  subject TEXT,
  last_message TEXT,
  last_message_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  buyer_unread INTEGER DEFAULT 0,
  seller_unread INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (buyer_id) REFERENCES users(id),
  FOREIGN KEY (seller_user_id) REFERENCES users(id),
  FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
  FOREIGN KEY (product_id) REFERENCES products(id)
);
CREATE INDEX IF NOT EXISTS idx_conversations_buyer ON conversations(buyer_id);
CREATE INDEX IF NOT EXISTS idx_conversations_seller ON conversations(seller_user_id);

CREATE TABLE IF NOT EXISTS conversation_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL,
  sender_id INTEGER NOT NULL,
  body TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (conversation_id) REFERENCES conversations(id),
  FOREIGN KEY (sender_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_conv_messages_conv ON conversation_messages(conversation_id);

-- ---- Store Connections (connect to external e-commerce platforms) ----
CREATE TABLE IF NOT EXISTS store_connections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,          -- owner (seller or dropshipper)
  platform TEXT NOT NULL,            -- shopify | woocommerce | amazon | ebay | etsy | bigcommerce
  store_name TEXT NOT NULL,
  store_url TEXT,
  api_key TEXT,
  api_secret TEXT,
  access_token TEXT,
  status TEXT DEFAULT 'connected',   -- connected | error | disconnected
  last_synced_at DATETIME,
  last_sync_result TEXT,             -- short human-readable summary of last sync
  products_synced_count INTEGER DEFAULT 0,
  meta TEXT,                         -- JSON blob for platform-specific extras
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_store_conn_user ON store_connections(user_id);

-- ---- Product Listings (push/sync mapping between our products and external stores) ----
CREATE TABLE IF NOT EXISTS product_listings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  store_connection_id INTEGER NOT NULL,
  external_id TEXT,
  external_url TEXT,
  listed_price REAL,
  sync_status TEXT DEFAULT 'pending', -- pending | synced | error | removed
  error_message TEXT,
  last_synced_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id),
  FOREIGN KEY (store_connection_id) REFERENCES store_connections(id)
);
CREATE INDEX IF NOT EXISTS idx_listings_product ON product_listings(product_id);
CREATE INDEX IF NOT EXISTS idx_listings_store ON product_listings(store_connection_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_listings_unique ON product_listings(product_id, store_connection_id);

-- ---- Sourcing List (dropshippers/buyers curate products before importing to their store) ----
CREATE TABLE IF NOT EXISTS sourced_products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  custom_title TEXT,
  custom_price REAL,
  notes TEXT,
  status TEXT DEFAULT 'saved',  -- saved | imported
  store_connection_id INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (product_id) REFERENCES products(id),
  FOREIGN KEY (store_connection_id) REFERENCES store_connections(id)
);
CREATE INDEX IF NOT EXISTS idx_sourced_user ON sourced_products(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_sourced_unique ON sourced_products(user_id, product_id);

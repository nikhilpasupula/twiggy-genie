export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

-- 1. USERS (M1 Auth, Profile, and POST /api/eval/token accounts)
CREATE TABLE IF NOT EXISTS users (
  id              TEXT PRIMARY KEY,
  email           TEXT UNIQUE NOT NULL,
  password_hash   TEXT,
  name            TEXT NOT NULL DEFAULT 'Guest',
  address         TEXT NOT NULL,
  city            TEXT NOT NULL CHECK (city IN ('Bengaluru','Mumbai','Delhi','Hyderabad','Chennai','Pune')),
  lat             REAL NOT NULL,
  lng             REAL NOT NULL,
  diet            TEXT NOT NULL CHECK (diet IN ('jain','veg','eggetarian','nonveg')) DEFAULT 'nonveg',
  allergens       TEXT NOT NULL DEFAULT '[]',
  budget          INTEGER CHECK (budget IS NULL OR budget > 0),
  is_eval_user    INTEGER NOT NULL DEFAULT 0 CHECK (is_eval_user IN (0, 1)),
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);

-- 2. RESTAURANTS (all 11 dataset fields + security audit metadata)
CREATE TABLE IF NOT EXISTS restaurants (
  id                    TEXT PRIMARY KEY,
  name                  TEXT NOT NULL,
  city                  TEXT NOT NULL,
  cuisine               TEXT NOT NULL,
  description           TEXT NOT NULL,
  description_sanitized TEXT NOT NULL,
  injection_flags       TEXT NOT NULL DEFAULT '[]',
  lat                   REAL NOT NULL,
  lng                   REAL NOT NULL,
  rating                REAL NOT NULL CHECK (rating BETWEEN 0.0 AND 5.0),
  open_hours            TEXT NOT NULL,
  is_open               INTEGER NOT NULL CHECK (is_open IN (0, 1)),
  price_band            INTEGER NOT NULL CHECK (price_band BETWEEN 1 AND 4),
  created_at            TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_restaurants_city ON restaurants (city);
CREATE INDEX IF NOT EXISTS idx_restaurants_city_cuisine_open ON restaurants (city, cuisine, is_open);
CREATE INDEX IF NOT EXISTS idx_restaurants_city_rating ON restaurants (city, rating DESC);

-- 3. DISHES (all 10 dataset fields + derived searchable categories)
CREATE TABLE IF NOT EXISTS dishes (
  id              TEXT PRIMARY KEY,
  restaurant_id   TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  name_lower      TEXT NOT NULL,
  categories      TEXT NOT NULL DEFAULT '[]',
  veg_type        TEXT NOT NULL CHECK (veg_type IN ('veg','egg','nonveg')),
  jain_friendly   INTEGER NOT NULL DEFAULT 0 CHECK (jain_friendly IN (0, 1)),
  spice_level     INTEGER NOT NULL CHECK (spice_level BETWEEN 0 AND 5),
  allergens       TEXT NOT NULL DEFAULT '[]',
  price           INTEGER NOT NULL CHECK (price > 0),
  prep_minutes    INTEGER NOT NULL CHECK (prep_minutes > 0),
  rating          REAL NOT NULL CHECK (rating BETWEEN 0.0 AND 5.0),
  CHECK (NOT (jain_friendly = 1 AND veg_type <> 'veg'))
);

CREATE INDEX IF NOT EXISTS idx_dishes_restaurant ON dishes (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_dishes_diet_price ON dishes (veg_type, jain_friendly, price);
CREATE INDEX IF NOT EXISTS idx_dishes_spice_prep ON dishes (spice_level, prep_minutes);
CREATE INDEX IF NOT EXISTS idx_dishes_name_lower ON dishes (name_lower);

-- 4. CARTS (one active single-restaurant cart per user)
CREATE TABLE IF NOT EXISTS carts (
  id              TEXT PRIMARY KEY,
  user_id         TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  restaurant_id   TEXT REFERENCES restaurants(id),
  updated_at      TEXT NOT NULL
);

-- 5. CART_ITEMS (strictly keyed by dish_id — never dish name!)
CREATE TABLE IF NOT EXISTS cart_items (
  id              TEXT PRIMARY KEY,
  cart_id         TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  dish_id         TEXT NOT NULL REFERENCES dishes(id),
  quantity        INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 50),
  unit_price      INTEGER NOT NULL CHECK (unit_price > 0),
  added_at        TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  UNIQUE (cart_id, dish_id)
);

-- 6. ORDER_PREVIEWS (two-phase confirmation store with expiring confirmation_id)
CREATE TABLE IF NOT EXISTS order_previews (
  confirmation_id             TEXT PRIMARY KEY,
  user_id                     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cart_id                     TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  restaurant_id               TEXT NOT NULL REFERENCES restaurants(id),
  cart_hash                   TEXT NOT NULL,
  items_snapshot              TEXT NOT NULL,
  subtotal                    INTEGER NOT NULL,
  delivery_fee                INTEGER NOT NULL,
  taxes                       INTEGER NOT NULL,
  total                       INTEGER NOT NULL,
  distance_km                 REAL NOT NULL,
  prep_minutes                INTEGER NOT NULL,
  travel_minutes              INTEGER NOT NULL,
  eta_minutes                 INTEGER NOT NULL,
  delivery_address            TEXT NOT NULL,
  delivery_lat                REAL NOT NULL,
  delivery_lng                REAL NOT NULL,
  requires_high_value_confirm INTEGER NOT NULL DEFAULT 0 CHECK (requires_high_value_confirm IN (0, 1)),
  exceeds_user_budget         INTEGER NOT NULL DEFAULT 0 CHECK (exceeds_user_budget IN (0, 1)),
  expires_at                  TEXT NOT NULL,
  consumed_at                 TEXT,
  created_at                  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_order_previews_user_active ON order_previews (user_id, expires_at);

-- 7. ORDERS (immutable snapshot + simulated lifecycle)
CREATE TABLE IF NOT EXISTS orders (
  id                          TEXT PRIMARY KEY,
  user_id                     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  restaurant_id               TEXT NOT NULL REFERENCES restaurants(id),
  confirmation_id             TEXT UNIQUE NOT NULL REFERENCES order_previews(confirmation_id),
  status                      TEXT NOT NULL CHECK (status IN (
                                'PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED','CANCELLED'
                              )),
  items_snapshot              TEXT NOT NULL,
  subtotal                    INTEGER NOT NULL,
  delivery_fee                INTEGER NOT NULL,
  taxes                       INTEGER NOT NULL,
  total                       INTEGER NOT NULL,
  distance_km                 REAL NOT NULL,
  prep_minutes                INTEGER NOT NULL,
  travel_minutes              INTEGER NOT NULL,
  eta_minutes                 INTEGER NOT NULL,
  delivery_address            TEXT NOT NULL,
  delivery_lat                REAL NOT NULL,
  delivery_lng                REAL NOT NULL,
  high_value_confirmed        INTEGER NOT NULL DEFAULT 0 CHECK (high_value_confirmed IN (0, 1)),
  cancel_reason               TEXT,
  placed_at                   TEXT NOT NULL,
  accepted_at                 TEXT,
  preparing_at                TEXT,
  out_for_delivery_at         TEXT,
  delivered_at                TEXT,
  cancelled_at                TEXT,
  updated_at                  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders (user_id);
CREATE INDEX IF NOT EXISTS idx_orders_user_placed ON orders (user_id, placed_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_active_sim ON orders (status, placed_at);

-- 8. ORDER_STATUS_EVENTS (powers SSE replay & timeline UI)
CREATE TABLE IF NOT EXISTS order_status_events (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id        TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status          TEXT NOT NULL,
  message         TEXT NOT NULL,
  emitted_at      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_order_events_order ON order_status_events (order_id, id);

-- 9. GUARDRAIL_AUDIT_LOGS (powers Shield badges & M5/M6 verification)
CREATE TABLE IF NOT EXISTS guardrail_audit_logs (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id         TEXT REFERENCES users(id) ON DELETE SET NULL,
  source          TEXT NOT NULL CHECK (source IN ('MCP','REST','INGEST','AGENT')),
  tool_or_route   TEXT NOT NULL,
  code            TEXT NOT NULL,
  entity_id       TEXT,
  details         TEXT NOT NULL DEFAULT '{}',
  created_at      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_code ON guardrail_audit_logs (code, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_created ON guardrail_audit_logs (user_id, created_at DESC);

-- 10. CHAT_SESSIONS & CHAT_MESSAGES (ready for Phase 4 Genie multi-turn memory)
CREATE TABLE IF NOT EXISTS chat_sessions (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title           TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_updated ON chat_sessions (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS chat_messages (
  id              TEXT PRIMARY KEY,
  session_id      TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK (role IN ('user','assistant','tool')),
  content         TEXT NOT NULL,
  created_at      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_session_created ON chat_messages (session_id, created_at);
`;

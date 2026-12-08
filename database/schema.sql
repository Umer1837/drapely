-- =====================================================================
-- Drapely database schema (SDS section 4)
-- 11 tables in third normal form. PostgreSQL 15+.
-- Junction tables: wishlist_items (users <-> products),
--                  product_sizes  (products <-> sizes)
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------------------------------------------------------------------
-- USERS: customers and administrators (BR-02: one account per email)
-- ---------------------------------------------------------------------
CREATE TABLE users (
  id            SERIAL       PRIMARY KEY,
  full_name     VARCHAR(100) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'customer'
                CHECK (role IN ('customer', 'admin')),
  failed_logins INT          NOT NULL DEFAULT 0 CHECK (failed_logins >= 0),
  locked_until  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- BRANDS: deactivated, never deleted, while they have products.
-- feed_type 'shopify' = live product feed read from the brand's own online
-- store (website_url/products.json); default_gender is used when a product
-- does not say who it is for.
-- ---------------------------------------------------------------------
CREATE TABLE brands (
  id             SERIAL       PRIMARY KEY,
  name           VARCHAR(100) NOT NULL UNIQUE,
  logo_url       VARCHAR(500),
  website_url    VARCHAR(500) NOT NULL,
  feed_type      VARCHAR(10)  NOT NULL DEFAULT 'sample'
                 CHECK (feed_type IN ('sample', 'json', 'csv', 'shopify')),
  default_gender VARCHAR(10)  CHECK (default_gender IN ('men', 'women', 'unisex')),
  is_active      BOOLEAN      NOT NULL DEFAULT TRUE
);

-- ---------------------------------------------------------------------
-- CATEGORIES: a category is specific to a gender (e.g. Jeans / women)
-- ---------------------------------------------------------------------
CREATE TABLE categories (
  id     SERIAL      PRIMARY KEY,
  name   VARCHAR(60) NOT NULL,
  gender VARCHAR(10) NOT NULL CHECK (gender IN ('men', 'women', 'unisex')),
  UNIQUE (name, gender)
);

-- ---------------------------------------------------------------------
-- PRODUCTS
-- ---------------------------------------------------------------------
CREATE TABLE products (
  id             SERIAL        PRIMARY KEY,
  brand_id       INT           NOT NULL REFERENCES brands (id) ON DELETE RESTRICT,
  category_id    INT           NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
  name           VARCHAR(200)  NOT NULL,
  description    TEXT          NOT NULL DEFAULT '',
  price          NUMERIC(12,2) NOT NULL CHECK (price >= 0),
  -- price before the brand's discount; NULL when the product is not on sale
  original_price NUMERIC(12,2) CHECK (original_price IS NULL OR original_price > price),
  currency       CHAR(3)       NOT NULL,
  colour         VARCHAR(40),
  season         VARCHAR(20),
  occasion       VARCHAR(40),
  product_url    VARCHAR(500)  NOT NULL,
  redirect_count INT           NOT NULL DEFAULT 0,
  is_active      BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ   NOT NULL DEFAULT now(),
  -- a feed re-import updates rather than duplicates a product
  UNIQUE (brand_id, product_url)
);

-- Fast filtering (NFR-01) and partial-match keyword search (FR-16)
CREATE INDEX idx_products_filter    ON products (brand_id, category_id, price);
CREATE INDEX idx_products_active    ON products (is_active);
CREATE INDEX idx_products_created   ON products (created_at DESC);
CREATE INDEX idx_products_name_trgm ON products USING gin (name gin_trgm_ops);

-- ---------------------------------------------------------------------
-- PRODUCT_IMAGES: every product has one or more images
-- ---------------------------------------------------------------------
CREATE TABLE product_images (
  id         SERIAL       PRIMARY KEY,
  product_id INT          NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  image_url  VARCHAR(500) NOT NULL,
  is_primary BOOLEAN      NOT NULL DEFAULT FALSE
);
CREATE INDEX idx_product_images_product ON product_images (product_id);

-- ---------------------------------------------------------------------
-- SIZES and PRODUCT_SIZES (junction)
-- ---------------------------------------------------------------------
CREATE TABLE sizes (
  id    SERIAL      PRIMARY KEY,
  label VARCHAR(10) NOT NULL UNIQUE
);

CREATE TABLE product_sizes (
  product_id INT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  size_id    INT NOT NULL REFERENCES sizes (id)    ON DELETE RESTRICT,
  PRIMARY KEY (product_id, size_id)
);
CREATE INDEX idx_product_sizes_size ON product_sizes (size_id);

-- ---------------------------------------------------------------------
-- SIZE_CHARTS: one chart per brand and category
-- chart_data = { "unit": "cm", "columns": [..], "rows": [{ "size": "M", "values": [..] }] }
-- ---------------------------------------------------------------------
CREATE TABLE size_charts (
  id          SERIAL PRIMARY KEY,
  brand_id    INT    NOT NULL REFERENCES brands (id)     ON DELETE CASCADE,
  category_id INT    NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
  chart_data  JSONB  NOT NULL,
  UNIQUE (brand_id, category_id)
);

-- ---------------------------------------------------------------------
-- WISHLIST_ITEMS (junction): composite key makes duplicates impossible (BR-10)
-- ---------------------------------------------------------------------
CREATE TABLE wishlist_items (
  user_id    INT         NOT NULL REFERENCES users (id)    ON DELETE CASCADE,
  product_id INT         NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  added_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

-- ---------------------------------------------------------------------
-- USER_PREFERENCES: zero or one row per user. List-shaped fields are JSONB
-- because they are always read and written as a whole (SDS 4.5).
-- ---------------------------------------------------------------------
CREATE TABLE user_preferences (
  user_id      INT           PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  gender       VARCHAR(10)   CHECK (gender IN ('men', 'women')),
  sizes        JSONB         NOT NULL DEFAULT '[]',
  brand_ids    JSONB         NOT NULL DEFAULT '[]',
  category_ids JSONB         NOT NULL DEFAULT '[]',
  max_budget   NUMERIC(12,2) CHECK (max_budget >= 0),
  seasons      JSONB         NOT NULL DEFAULT '[]'
);

-- ---------------------------------------------------------------------
-- TRYON_SESSIONS: photos are deleted after 24 hours (BR-06); the rows stay
-- for the dashboard count. Index supports the daily-limit count (BR-05).
-- ---------------------------------------------------------------------
CREATE TABLE tryon_sessions (
  id              SERIAL        PRIMARY KEY,
  user_id         INT           NOT NULL REFERENCES users (id)    ON DELETE CASCADE,
  product_id      INT           NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
  photo_path      VARCHAR(500),
  result_url      VARCHAR(1000),
  status          VARCHAR(12)   NOT NULL DEFAULT 'queued'
                  CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  provider_job_id VARCHAR(200),
  error_message   VARCHAR(500),
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
  completed_at    TIMESTAMPTZ
);
CREATE INDEX idx_tryon_user_created ON tryon_sessions (user_id, created_at);

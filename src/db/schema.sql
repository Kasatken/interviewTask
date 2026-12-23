-- Деньги хранятся в копейках, даты в формате YYYY-MM-DD.

CREATE TABLE IF NOT EXISTS products (
  id   INTEGER PRIMARY KEY,
  sku  TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS marketplaces (
  id   INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS product_mp_ids (
  marketplace_id INTEGER NOT NULL REFERENCES marketplaces(id),
  external_id    TEXT NOT NULL,
  product_id     INTEGER NOT NULL REFERENCES products(id),
  PRIMARY KEY (marketplace_id, external_id)
) STRICT;

CREATE TABLE IF NOT EXISTS purchases (
  id         INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id),
  date       TEXT NOT NULL CHECK (date IS date(date)),
  qty        INTEGER NOT NULL CHECK (qty > 0),
  unit_cost  INTEGER NOT NULL CHECK (unit_cost >= 0)
) STRICT;

CREATE TABLE IF NOT EXISTS sales (
  id             INTEGER PRIMARY KEY,
  marketplace_id INTEGER NOT NULL REFERENCES marketplaces(id),
  product_id     INTEGER NOT NULL REFERENCES products(id),
  external_id    TEXT,
  date           TEXT NOT NULL CHECK (date IS date(date)),
  qty            INTEGER NOT NULL CHECK (qty > 0),
  unit_price     INTEGER NOT NULL CHECK (unit_price >= 0),
  UNIQUE (marketplace_id, external_id)
) STRICT;

CREATE TABLE IF NOT EXISTS sale_expenses (
  sale_id INTEGER NOT NULL REFERENCES sales(id),
  type    TEXT NOT NULL CHECK (type IN ('commission', 'logistics', 'ads')),
  amount  INTEGER NOT NULL CHECK (amount >= 0),
  PRIMARY KEY (sale_id, type)
) STRICT;

CREATE TABLE IF NOT EXISTS fifo_allocations (
  sale_id     INTEGER NOT NULL REFERENCES sales(id),
  purchase_id INTEGER NOT NULL REFERENCES purchases(id),
  qty         INTEGER NOT NULL CHECK (qty > 0),
  unit_cost   INTEGER NOT NULL,
  PRIMARY KEY (sale_id, purchase_id)
) STRICT;

CREATE INDEX IF NOT EXISTS idx_purchases_product_date ON purchases(product_id, date);
CREATE INDEX IF NOT EXISTS idx_sales_product_date ON sales(product_id, date);
CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(date);
CREATE INDEX IF NOT EXISTS idx_fifo_allocations_purchase ON fifo_allocations(purchase_id);

DROP VIEW IF EXISTS sale_financials;

CREATE VIEW sale_financials AS
WITH sale_amounts AS (
  SELECT
    s.*,
    s.qty * s.unit_price AS revenue,
    (SELECT COALESCE(SUM(a.qty * a.unit_cost), 0) FROM fifo_allocations a WHERE a.sale_id = s.id) AS cogs,
    (SELECT COALESCE(SUM(e.amount), 0) FROM sale_expenses e WHERE e.sale_id = s.id AND e.type = 'commission') AS commission,
    (SELECT COALESCE(SUM(e.amount), 0) FROM sale_expenses e WHERE e.sale_id = s.id AND e.type = 'logistics') AS logistics,
    (SELECT COALESCE(SUM(e.amount), 0) FROM sale_expenses e WHERE e.sale_id = s.id AND e.type = 'ads') AS ads
  FROM sales s
)
SELECT
  id, date, product_id, marketplace_id, qty, unit_price,
  revenue, cogs, commission, logistics, ads,
  commission + logistics + ads AS expenses,
  revenue - cogs - commission - logistics - ads AS profit
FROM sale_amounts;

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
  sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  type    TEXT NOT NULL CHECK (type IN ('commission', 'logistics', 'ads')),
  amount  INTEGER NOT NULL CHECK (amount >= 0),
  PRIMARY KEY (sale_id, type)
) STRICT;

CREATE TABLE IF NOT EXISTS returns (
  id                INTEGER PRIMARY KEY,
  sale_id           INTEGER NOT NULL REFERENCES sales(id),
  external_id       TEXT,
  date              TEXT NOT NULL CHECK (date IS date(date)),
  qty               INTEGER NOT NULL CHECK (qty > 0),
  commission_refund INTEGER NOT NULL CHECK (commission_refund >= 0),
  logistics         INTEGER NOT NULL CHECK (logistics >= 0),
  UNIQUE (sale_id, external_id)
) STRICT;

-- qty > 0: товар списан с партии продажей, qty < 0: вернулся в партию по возврату.
CREATE TABLE IF NOT EXISTS fifo_allocations (
  sale_id     INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  return_id   INTEGER REFERENCES returns(id) ON DELETE CASCADE,
  purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  qty         INTEGER NOT NULL CHECK (qty <> 0),
  unit_cost   INTEGER NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS raw_operations (
  marketplace_id INTEGER NOT NULL REFERENCES marketplaces(id),
  external_id    TEXT NOT NULL,
  payload        TEXT NOT NULL,
  loaded_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (marketplace_id, external_id)
) STRICT;

CREATE INDEX IF NOT EXISTS idx_purchases_product_date ON purchases(product_id, date);
CREATE INDEX IF NOT EXISTS idx_sales_product_date ON sales(product_id, date);
CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(date);
CREATE INDEX IF NOT EXISTS idx_returns_date ON returns(date);
CREATE INDEX IF NOT EXISTS idx_fifo_allocations_sale ON fifo_allocations(sale_id, return_id);
CREATE INDEX IF NOT EXISTS idx_fifo_allocations_return ON fifo_allocations(return_id);
CREATE INDEX IF NOT EXISTS idx_fifo_allocations_purchase ON fifo_allocations(purchase_id);

DROP VIEW IF EXISTS operations;
DROP VIEW IF EXISTS operation_financials;

CREATE VIEW operations AS
SELECT 'sale' AS kind, id, date, product_id, marketplace_id FROM sales
UNION ALL
SELECT 'return', r.id, r.date, s.product_id, s.marketplace_id
FROM returns r
JOIN sales s ON s.id = r.sale_id;

CREATE VIEW operation_financials AS
WITH amounts AS (
  SELECT
    'sale' AS kind, s.id, s.id AS sale_id, NULL AS return_id,
    s.date, s.product_id, s.marketplace_id, s.qty, s.unit_price,
    (SELECT COALESCE(SUM(a.qty * a.unit_cost), 0) FROM fifo_allocations a WHERE a.sale_id = s.id AND a.return_id IS NULL) AS cogs,
    COALESCE(commission.amount, 0) AS commission,
    COALESCE(logistics.amount, 0) AS logistics,
    COALESCE(ads.amount, 0) AS ads
  FROM sales s
  LEFT JOIN sale_expenses commission ON commission.sale_id = s.id AND commission.type = 'commission'
  LEFT JOIN sale_expenses logistics ON logistics.sale_id = s.id AND logistics.type = 'logistics'
  LEFT JOIN sale_expenses ads ON ads.sale_id = s.id AND ads.type = 'ads'
  UNION ALL
  SELECT
    'return', r.id, r.sale_id, r.id,
    r.date, s.product_id, s.marketplace_id, -r.qty, s.unit_price,
    (SELECT COALESCE(SUM(a.qty * a.unit_cost), 0) FROM fifo_allocations a WHERE a.return_id = r.id),
    -r.commission_refund,
    r.logistics,
    0
  FROM returns r
  JOIN sales s ON s.id = r.sale_id
)
SELECT
  kind, id, sale_id, return_id, date, product_id, marketplace_id, qty, unit_price,
  qty * unit_price AS revenue,
  cogs, commission, logistics, ads,
  commission + logistics + ads AS expenses,
  qty * unit_price - cogs - commission - logistics - ads AS profit
FROM amounts;

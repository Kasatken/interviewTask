import type { Allocation, Lot, ReturnLine, SaleLine } from '../domain/fifo';
import type { Db } from './connection';

export interface NewPurchase {
  productId: number;
  date: string;
  qty: number;
  unitCost: number;
}

export interface NewSale {
  productId: number;
  marketplaceId: number;
  date: string;
  qty: number;
  unitPrice: number;
  expenses: { commission: number; logistics: number; ads: number };
}

export interface NewReturn {
  saleId: number;
  date: string;
  qty: number;
  commissionRefund: number;
  logistics: number;
}

export interface OperationRef {
  id: number;
  productId: number;
}

type ExternalId = string | null;

export const findPurchase = (db: Db, id: number) =>
  db.prepare<[number], OperationRef>('SELECT id, product_id AS productId FROM purchases WHERE id = ?').get(id);

export const findSale = (db: Db, id: number) =>
  db.prepare<[number], OperationRef>('SELECT id, product_id AS productId FROM sales WHERE id = ?').get(id);

export const findSaleByExternalId = (db: Db, marketplaceId: number, externalId: string) =>
  db
    .prepare<[number, string], OperationRef>(
      'SELECT id, product_id AS productId FROM sales WHERE marketplace_id = ? AND external_id = ?',
    )
    .get(marketplaceId, externalId);

export const findReturn = (db: Db, id: number) =>
  db
    .prepare<[number], OperationRef>(
      'SELECT r.id, s.product_id AS productId FROM returns r JOIN sales s ON s.id = r.sale_id WHERE r.id = ?',
    )
    .get(id);

export const returnExists = (db: Db, saleId: number, externalId: string) =>
  db.prepare('SELECT 1 FROM returns WHERE sale_id = ? AND external_id = ?').get(saleId, externalId) !== undefined;

export const saleHasReturns = (db: Db, saleId: number) =>
  db.prepare('SELECT 1 FROM returns WHERE sale_id = ?').get(saleId) !== undefined;

export function insertPurchase(db: Db, purchase: NewPurchase) {
  const { lastInsertRowid } = db
    .prepare('INSERT INTO purchases (product_id, date, qty, unit_cost) VALUES (:productId, :date, :qty, :unitCost)')
    .run(purchase);
  return Number(lastInsertRowid);
}

export function upsertSale(db: Db, { expenses, ...sale }: NewSale, externalId: ExternalId = null) {
  const { id } = db
    .prepare<[object], { id: number }>(
      `INSERT INTO sales (product_id, marketplace_id, external_id, date, qty, unit_price)
       VALUES (:productId, :marketplaceId, :externalId, :date, :qty, :unitPrice)
       ON CONFLICT (marketplace_id, external_id)
       DO UPDATE SET date = excluded.date, qty = excluded.qty, unit_price = excluded.unit_price
       RETURNING id`,
    )
    .get({ ...sale, externalId })!;

  const saveExpense = db.prepare(
    `INSERT INTO sale_expenses (sale_id, type, amount) VALUES (?, ?, ?)
     ON CONFLICT (sale_id, type) DO UPDATE SET amount = excluded.amount`,
  );
  for (const [type, amount] of Object.entries(expenses)) saveExpense.run(id, type, amount);

  return id;
}

export const upsertReturn = (db: Db, saleReturn: NewReturn, externalId: ExternalId = null) =>
  db
    .prepare<[object], { id: number }>(
      `INSERT INTO returns (sale_id, external_id, date, qty, commission_refund, logistics)
       VALUES (:saleId, :externalId, :date, :qty, :commissionRefund, :logistics)
       ON CONFLICT (sale_id, external_id)
       DO UPDATE SET date = excluded.date, qty = excluded.qty,
                     commission_refund = excluded.commission_refund, logistics = excluded.logistics
       RETURNING id`,
    )
    .get({ ...saleReturn, externalId })!.id;

export const deletePurchaseById = (db: Db, id: number) => db.prepare('DELETE FROM purchases WHERE id = ?').run(id);

export const deleteSaleById = (db: Db, id: number) => db.prepare('DELETE FROM sales WHERE id = ?').run(id);

export const deleteReturnById = (db: Db, id: number) => db.prepare('DELETE FROM returns WHERE id = ?').run(id);

export const selectRawPayload = (db: Db, marketplaceId: number, externalId: string) =>
  db
    .prepare<[number, string], { payload: string }>(
      'SELECT payload FROM raw_operations WHERE marketplace_id = ? AND external_id = ?',
    )
    .get(marketplaceId, externalId)?.payload;

export const upsertRawOperation = (db: Db, marketplaceId: number, externalId: string, payload: string) =>
  db
    .prepare(
      `INSERT INTO raw_operations (marketplace_id, external_id, payload) VALUES (?, ?, ?)
       ON CONFLICT (marketplace_id, external_id)
       DO UPDATE SET payload = excluded.payload, loaded_at = CURRENT_TIMESTAMP`,
    )
    .run(marketplaceId, externalId, payload);

export const selectLots = (db: Db, productId: number) =>
  db
    .prepare<[number], Lot>('SELECT id AS purchaseId, date, qty, unit_cost AS unitCost FROM purchases WHERE product_id = ?')
    .all(productId);

export const selectSaleLines = (db: Db, productId: number) =>
  db.prepare<[number], SaleLine>('SELECT id AS saleId, date, qty FROM sales WHERE product_id = ?').all(productId);

export const selectReturnLines = (db: Db, productId: number) =>
  db
    .prepare<[number], ReturnLine>(
      `SELECT r.id AS returnId, r.sale_id AS saleId, r.date, r.qty
       FROM returns r
       JOIN sales s ON s.id = r.sale_id
       WHERE s.product_id = ?`,
    )
    .all(productId);

export function replaceAllocations(db: Db, productId: number, allocations: Allocation[]) {
  db.prepare('DELETE FROM fifo_allocations WHERE sale_id IN (SELECT id FROM sales WHERE product_id = ?)').run(productId);

  const insert = db.prepare(
    `INSERT INTO fifo_allocations (sale_id, return_id, purchase_id, qty, unit_cost)
     VALUES (:saleId, :returnId, :purchaseId, :qty, :unitCost)`,
  );
  for (const allocation of allocations) insert.run(allocation);
}

export function deleteAllData(db: Db) {
  db.exec(`
    DELETE FROM raw_operations;
    DELETE FROM fifo_allocations;
    DELETE FROM returns;
    DELETE FROM sale_expenses;
    DELETE FROM sales;
    DELETE FROM purchases;
    DELETE FROM product_mp_ids;
    DELETE FROM marketplaces;
    DELETE FROM products;
  `);
}

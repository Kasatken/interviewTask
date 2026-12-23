import type { Allocation, Lot, SaleLine } from '../domain/fifo';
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

export interface CatalogItem {
  id: number;
  name: string;
}

export const selectProducts = (db: Db) =>
  db.prepare<[], CatalogItem>('SELECT id, name FROM products ORDER BY name').all();

export const selectMarketplaces = (db: Db) =>
  db.prepare<[], CatalogItem>('SELECT id, name FROM marketplaces ORDER BY name').all();

export const productExists = (db: Db, id: number) =>
  db.prepare('SELECT 1 FROM products WHERE id = ?').get(id) !== undefined;

export const marketplaceExists = (db: Db, id: number) =>
  db.prepare('SELECT 1 FROM marketplaces WHERE id = ?').get(id) !== undefined;

export const insertProduct = (db: Db, sku: string, name: string) =>
  Number(db.prepare('INSERT INTO products (sku, name) VALUES (?, ?)').run(sku, name).lastInsertRowid);

export const insertMarketplace = (db: Db, code: string, name: string) =>
  Number(db.prepare('INSERT INTO marketplaces (code, name) VALUES (?, ?)').run(code, name).lastInsertRowid);

export function insertPurchase(db: Db, purchase: NewPurchase) {
  const { lastInsertRowid } = db
    .prepare('INSERT INTO purchases (product_id, date, qty, unit_cost) VALUES (:productId, :date, :qty, :unitCost)')
    .run(purchase);
  return Number(lastInsertRowid);
}

export function insertSale(db: Db, { expenses, ...sale }: NewSale) {
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO sales (product_id, marketplace_id, date, qty, unit_price)
       VALUES (:productId, :marketplaceId, :date, :qty, :unitPrice)`,
    )
    .run(sale);
  const saleId = Number(lastInsertRowid);

  const insertExpense = db.prepare('INSERT INTO sale_expenses (sale_id, type, amount) VALUES (?, ?, ?)');
  for (const [type, amount] of Object.entries(expenses)) insertExpense.run(saleId, type, amount);

  return saleId;
}

export const selectLots = (db: Db, productId: number) =>
  db
    .prepare<[number], Lot>('SELECT id AS purchaseId, date, qty, unit_cost AS unitCost FROM purchases WHERE product_id = ?')
    .all(productId);

export const selectSaleLines = (db: Db, productId: number) =>
  db.prepare<[number], SaleLine>('SELECT id AS saleId, date, qty FROM sales WHERE product_id = ?').all(productId);

export function replaceAllocations(db: Db, productId: number, allocations: Allocation[]) {
  db.prepare('DELETE FROM fifo_allocations WHERE sale_id IN (SELECT id FROM sales WHERE product_id = ?)').run(productId);

  const insert = db.prepare(
    `INSERT INTO fifo_allocations (sale_id, purchase_id, qty, unit_cost)
     VALUES (:saleId, :purchaseId, :qty, :unitCost)`,
  );
  for (const allocation of allocations) insert.run(allocation);
}

export function deleteAllData(db: Db) {
  db.exec(`
    DELETE FROM fifo_allocations;
    DELETE FROM sale_expenses;
    DELETE FROM sales;
    DELETE FROM purchases;
    DELETE FROM product_mp_ids;
    DELETE FROM marketplaces;
    DELETE FROM products;
  `);
}

import type { Metrics, ProfitRow } from '../domain/summary';
import { type Db, readSql } from './connection';

export interface Period {
  from: string;
  to: string;
}

export interface OperationFilter extends Period {
  productId: number | null;
  marketplaceId: number | null;
}

export interface OperationRow extends Metrics {
  kind: 'sale' | 'return';
  id: number;
  date: string;
  product: string;
  marketplace: string;
  unitPrice: number;
  lots: string;
}

export interface PurchaseRow {
  id: number;
  date: string;
  product: string;
  qty: number;
  unitCost: number;
}

export interface StockLotRow {
  purchaseId: number;
  productId: number;
  date: string;
  qty: number;
  unitCost: number;
}

export const LIST_LIMIT = 200;

const PROFIT_REPORT = readSql('profit-report.sql');
const STOCK_REPORT = readSql('stock-report.sql');

const OPERATION_FILTER = `
  date BETWEEN :from AND :to
  AND (:productId IS NULL OR product_id = :productId)
  AND (:marketplaceId IS NULL OR marketplace_id = :marketplaceId)`;

export const selectProfitRows = (db: Db, period: Period) =>
  db.prepare<[Period], ProfitRow>(PROFIT_REPORT).all(period);

export const selectStockLots = (db: Db, asOf: string) =>
  db.prepare<[{ asOf: string }], StockLotRow>(STOCK_REPORT).all({ asOf });

export const countPurchases = (db: Db, period: Period) =>
  db.prepare<[Period], number>('SELECT COUNT(*) FROM purchases WHERE date BETWEEN :from AND :to').pluck().get(period)!;

export const selectPurchases = (db: Db, period: Period) =>
  db
    .prepare<[Period], PurchaseRow>(
      `SELECT pu.id, pu.date, p.name AS product, pu.qty, pu.unit_cost AS unitCost
       FROM purchases pu
       JOIN products p ON p.id = pu.product_id
       WHERE pu.date BETWEEN :from AND :to
       ORDER BY pu.date DESC, pu.id DESC
       LIMIT ${LIST_LIMIT}`,
    )
    .all(period);

export const countOperations = (db: Db, filter: OperationFilter) =>
  db.prepare<[OperationFilter], number>(`SELECT COUNT(*) FROM operations WHERE ${OPERATION_FILTER}`).pluck().get(filter)!;

// Сначала выбираем нужные операции, потом считаем по ним деньги. Иначе прибыль считалась бы для всей базы.
export const selectOperations = (db: Db, filter: OperationFilter) =>
  db
    .prepare<[OperationFilter], OperationRow>(
      `WITH page AS MATERIALIZED (
         SELECT kind, id FROM operations
         WHERE ${OPERATION_FILTER}
         ORDER BY date DESC, kind, id DESC
         LIMIT ${LIST_LIMIT}
       )
       SELECT f.kind, f.id, f.date, p.name AS product, m.name AS marketplace, f.qty, f.unit_price AS unitPrice,
              f.revenue, f.cogs, f.commission, f.logistics, f.ads, f.expenses, f.profit,
              (SELECT json_group_array(json_object('date', pu.date, 'qty', a.qty, 'unitCost', a.unit_cost))
               FROM fifo_allocations a
               JOIN purchases pu ON pu.id = a.purchase_id
               WHERE a.sale_id = f.sale_id AND a.return_id IS f.return_id) AS lots
       FROM operation_financials f
       JOIN products p ON p.id = f.product_id
       JOIN marketplaces m ON m.id = f.marketplace_id
       WHERE f.id IN (SELECT id FROM page) AND (f.kind, f.id) IN (SELECT kind, id FROM page)
       ORDER BY f.date DESC, f.kind, f.id DESC`,
    )
    .all(filter);

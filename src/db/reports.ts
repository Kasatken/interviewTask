import type { Metrics, ProfitRow } from '../domain/summary';
import { type Db, readSql } from './connection';

export interface Period {
  from: string;
  to: string;
}

export interface SaleFilter extends Period {
  productId: number | null;
  marketplaceId: number | null;
}

export interface SaleRow extends Metrics {
  id: number;
  date: string;
  product: string;
  marketplace: string;
  unitPrice: number;
}

export interface SaleLotRow {
  saleId: number;
  purchaseDate: string;
  qty: number;
  unitCost: number;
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

const PROFIT_REPORT = readSql('profit-report.sql');
const STOCK_REPORT = readSql('stock-report.sql');

const SALE_FILTER = `
  s.date BETWEEN :from AND :to
  AND (:productId IS NULL OR s.product_id = :productId)
  AND (:marketplaceId IS NULL OR s.marketplace_id = :marketplaceId)`;

export const selectProfitRows = (db: Db, period: Period) =>
  db.prepare<[Period], ProfitRow>(PROFIT_REPORT).all(period);

export const selectStockLots = (db: Db, asOf: string) =>
  db.prepare<[{ asOf: string }], StockLotRow>(STOCK_REPORT).all({ asOf });

export const selectPurchases = (db: Db, period: Period) =>
  db
    .prepare<[Period], PurchaseRow>(
      `SELECT pu.id, pu.date, p.name AS product, pu.qty, pu.unit_cost AS unitCost
       FROM purchases pu
       JOIN products p ON p.id = pu.product_id
       WHERE pu.date BETWEEN :from AND :to
       ORDER BY pu.date DESC, pu.id DESC`,
    )
    .all(period);

export const selectSales = (db: Db, filter: SaleFilter) =>
  db
    .prepare<[SaleFilter], SaleRow>(
      `SELECT s.id, s.date, p.name AS product, m.name AS marketplace, s.qty, s.unit_price AS unitPrice,
              s.revenue, s.cogs, s.commission, s.logistics, s.ads, s.expenses, s.profit
       FROM sale_financials s
       JOIN products p ON p.id = s.product_id
       JOIN marketplaces m ON m.id = s.marketplace_id
       WHERE ${SALE_FILTER}
       ORDER BY s.date DESC, s.id DESC`,
    )
    .all(filter);

export const selectSaleLots = (db: Db, filter: SaleFilter) =>
  db
    .prepare<[SaleFilter], SaleLotRow>(
      `SELECT a.sale_id AS saleId, pu.date AS purchaseDate, a.qty, a.unit_cost AS unitCost
       FROM fifo_allocations a
       JOIN sales s ON s.id = a.sale_id
       JOIN purchases pu ON pu.id = a.purchase_id
       WHERE ${SALE_FILTER}
       ORDER BY pu.date, pu.id`,
    )
    .all(filter);

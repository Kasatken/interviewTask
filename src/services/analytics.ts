import { selectProducts } from '../db/catalog';
import type { Db } from '../db/connection';
import {
  countOperations,
  countPurchases,
  type OperationFilter,
  type Period,
  selectOperations,
  selectProfitRows,
  selectPurchases,
  selectStockLots,
} from '../db/reports';
import { buildSummary } from '../domain/summary';

export interface OperationLot {
  date: string;
  qty: number;
  unitCost: number;
}

export const getSummary = (db: Db, period: Period) => buildSummary(selectProfitRows(db, period));

export const getPurchases = (db: Db, period: Period) => ({
  total: countPurchases(db, period),
  items: selectPurchases(db, period),
});

export const getOperations = (db: Db, filter: OperationFilter) => ({
  total: countOperations(db, filter),
  items: selectOperations(db, filter).map(({ lots, ...operation }) => ({
    ...operation,
    lots: JSON.parse(lots) as OperationLot[],
  })),
});

export function getStock(db: Db, asOf: string) {
  const lotsByProduct = Map.groupBy(selectStockLots(db, asOf), (lot) => lot.productId);

  const items = selectProducts(db).map(({ id, name }) => {
    const lots = lotsByProduct.get(id) ?? [];
    return {
      productId: id,
      product: name,
      qty: lots.reduce((sum, lot) => sum + lot.qty, 0),
      value: lots.reduce((sum, lot) => sum + lot.qty * lot.unitCost, 0),
      lots,
    };
  });

  return {
    items,
    totalQty: items.reduce((sum, item) => sum + item.qty, 0),
    totalValue: items.reduce((sum, item) => sum + item.value, 0),
  };
}

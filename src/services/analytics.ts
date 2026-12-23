import type { Db } from '../db/connection';
import { selectProducts } from '../db/operations';
import { type Period, type SaleFilter, selectProfitRows, selectSaleLots, selectSales, selectStockLots } from '../db/reports';
import { buildSummary } from '../domain/summary';

export const getSummary = (db: Db, period: Period) => buildSummary(selectProfitRows(db, period));

export function getSales(db: Db, filter: SaleFilter) {
  const lotsBySale = Map.groupBy(selectSaleLots(db, filter), (lot) => lot.saleId);
  return selectSales(db, filter).map((sale) => ({ ...sale, lots: lotsBySale.get(sale.id) ?? [] }));
}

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

  return { items, totalValue: items.reduce((sum, item) => sum + item.value, 0) };
}

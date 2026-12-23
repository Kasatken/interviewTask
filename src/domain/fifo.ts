import { InsufficientStockError } from './errors';

export interface Lot {
  purchaseId: number;
  date: string;
  qty: number;
  unitCost: number;
}

export interface SaleLine {
  saleId: number;
  date: string;
  qty: number;
}

export interface Allocation {
  saleId: number;
  purchaseId: number;
  qty: number;
  unitCost: number;
}

export function allocateFifo(lots: Lot[], sales: SaleLine[]): Allocation[] {
  const queue = lots
    .map((lot) => ({ ...lot }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.purchaseId - b.purchaseId);
  const orderedSales = sales.toSorted((a, b) => a.date.localeCompare(b.date) || a.saleId - b.saleId);

  const allocations: Allocation[] = [];
  let lotIndex = 0;

  for (const sale of orderedSales) {
    let needed = sale.qty;

    while (needed > 0) {
      const lot = queue[lotIndex];
      // Партия, поступившая позже продажи, не может её закрыть, даже если товара больше нет.
      if (!lot || lot.date > sale.date) throw new InsufficientStockError(sale.date, needed);

      const qty = Math.min(needed, lot.qty);
      allocations.push({ saleId: sale.saleId, purchaseId: lot.purchaseId, qty, unitCost: lot.unitCost });

      needed -= qty;
      lot.qty -= qty;
      if (lot.qty === 0) lotIndex++;
    }
  }

  return allocations;
}

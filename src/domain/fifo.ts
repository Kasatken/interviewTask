import { ConflictError, InsufficientStockError } from './errors';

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

export interface ReturnLine {
  returnId: number;
  saleId: number;
  date: string;
  qty: number;
}

export interface Allocation {
  saleId: number;
  returnId: number | null;
  purchaseId: number;
  qty: number;
  unitCost: number;
}

const byDate = (a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date);

export function allocateFifo(lots: Lot[], sales: SaleLine[], returns: ReturnLine[]): Allocation[] {
  const stock = lots.map((lot) => ({ ...lot })).sort((a, b) => byDate(a, b) || a.purchaseId - b.purchaseId);
  const soldParts = new Map<number, { lotIndex: number; qty: number }[]>();
  const allocations: Allocation[] = [];
  let currentLot = 0;

  function sell({ saleId, date, qty }: SaleLine) {
    const parts = [];
    let needed = qty;

    while (needed > 0) {
      const lot = stock[currentLot];
      // Партия, поступившая позже продажи, не может её закрыть, даже если товара больше нет.
      if (!lot || lot.date > date) throw new InsufficientStockError(date, needed);

      const taken = Math.min(needed, lot.qty);
      if (taken > 0) {
        allocations.push({ saleId, returnId: null, purchaseId: lot.purchaseId, qty: taken, unitCost: lot.unitCost });
        parts.push({ lotIndex: currentLot, qty: taken });
      }

      needed -= taken;
      lot.qty -= taken;
      if (lot.qty === 0) currentLot++;
    }

    soldParts.set(saleId, parts);
  }

  // Товар возвращается в те же партии в обратном порядке: сначала в ту, с которой списали последней.
  function takeBack({ returnId, saleId, qty }: ReturnLine) {
    const parts = soldParts.get(saleId) ?? [];
    let left = qty;

    while (left > 0) {
      const part = parts.at(-1);
      if (!part) throw new ConflictError('Нельзя вернуть больше, чем продано, или раньше даты продажи.');

      const lot = stock[part.lotIndex]!;
      const returned = Math.min(left, part.qty);
      allocations.push({ saleId, returnId, purchaseId: lot.purchaseId, qty: -returned, unitCost: lot.unitCost });

      left -= returned;
      lot.qty += returned;
      part.qty -= returned;
      if (part.qty === 0) parts.pop();
      currentLot = Math.min(currentLot, part.lotIndex);
    }
  }

  // Сортировка по дате устойчивая, поэтому внутри одного дня продажи идут раньше возвратов.
  const operations = [
    ...sales
      .toSorted((a, b) => a.saleId - b.saleId)
      .map((sale) => ({ date: sale.date, apply: () => sell(sale) })),
    ...returns
      .toSorted((a, b) => a.returnId - b.returnId)
      .map((saleReturn) => ({ date: saleReturn.date, apply: () => takeBack(saleReturn) })),
  ].sort(byDate);

  for (const { apply } of operations) apply();

  return allocations;
}

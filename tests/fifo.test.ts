import { describe, expect, it } from 'vitest';
import { InsufficientStockError } from '../src/domain/errors';
import { allocateFifo } from '../src/domain/fifo';

const lots = [
  { purchaseId: 2, date: '2026-12-03', qty: 3, unitCost: 1000 },
  { purchaseId: 1, date: '2026-12-01', qty: 1, unitCost: 800 },
];

describe('allocateFifo', () => {
  it('списывает сначала самые старые партии и делит продажу между ними', () => {
    const allocations = allocateFifo(lots, [
      { saleId: 2, date: '2026-12-06', qty: 1 },
      { saleId: 1, date: '2026-12-05', qty: 2 },
    ]);

    expect(allocations).toEqual([
      { saleId: 1, purchaseId: 1, qty: 1, unitCost: 800 },
      { saleId: 1, purchaseId: 2, qty: 1, unitCost: 1000 },
      { saleId: 2, purchaseId: 2, qty: 1, unitCost: 1000 },
    ]);
  });

  it('не даёт продать больше, чем есть на складе', () => {
    expect(() => allocateFifo(lots, [{ saleId: 1, date: '2026-12-05', qty: 5 }])).toThrow(InsufficientStockError);
  });

  it('не списывает товар с партии, которая приехала после продажи', () => {
    expect(() => allocateFifo(lots, [{ saleId: 1, date: '2026-12-02', qty: 2 }])).toThrow(InsufficientStockError);
  });
});

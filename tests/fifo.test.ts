import { describe, expect, it } from 'vitest';
import { ConflictError, InsufficientStockError } from '../src/domain/errors';
import { allocateFifo } from '../src/domain/fifo';

const lots = [
  { purchaseId: 2, date: '2026-12-03', qty: 3, unitCost: 1000 },
  { purchaseId: 1, date: '2026-12-01', qty: 1, unitCost: 800 },
];
const sale = { saleId: 1, date: '2026-12-05', qty: 2 };

describe('allocateFifo: продажи', () => {
  it('списывает сначала самые старые партии и делит продажу между ними', () => {
    const allocations = allocateFifo(lots, [{ saleId: 2, date: '2026-12-06', qty: 1 }, sale], []);

    expect(allocations).toEqual([
      { saleId: 1, returnId: null, purchaseId: 1, qty: 1, unitCost: 800 },
      { saleId: 1, returnId: null, purchaseId: 2, qty: 1, unitCost: 1000 },
      { saleId: 2, returnId: null, purchaseId: 2, qty: 1, unitCost: 1000 },
    ]);
  });

  it('не даёт продать больше, чем есть на складе', () => {
    expect(() => allocateFifo(lots, [{ ...sale, qty: 5 }], [])).toThrow(InsufficientStockError);
  });

  it('не списывает товар с партии, которая приехала после продажи', () => {
    expect(() => allocateFifo(lots, [{ ...sale, date: '2026-12-02' }], [])).toThrow(InsufficientStockError);
  });
});

describe('allocateFifo: возвраты', () => {
  it('возвращает товар в партии в обратном порядке', () => {
    const allocations = allocateFifo(lots, [sale], [{ returnId: 7, saleId: 1, date: '2026-12-08', qty: 2 }]);

    expect(allocations.filter(({ returnId }) => returnId === 7)).toEqual([
      { saleId: 1, returnId: 7, purchaseId: 2, qty: -1, unitCost: 1000 },
      { saleId: 1, returnId: 7, purchaseId: 1, qty: -1, unitCost: 800 },
    ]);
  });

  it('возвращённый товар можно продать снова, и он снова списывается первым', () => {
    const allocations = allocateFifo(
      lots,
      [sale, { saleId: 2, date: '2026-12-09', qty: 1 }],
      [{ returnId: 7, saleId: 1, date: '2026-12-08', qty: 2 }],
    );

    expect(allocations.at(-1)).toEqual({ saleId: 2, returnId: null, purchaseId: 1, qty: 1, unitCost: 800 });
  });

  it.each([
    ['больше, чем продано', { returnId: 7, saleId: 1, date: '2026-12-08', qty: 3 }],
    ['раньше даты продажи', { returnId: 7, saleId: 1, date: '2026-12-04', qty: 1 }],
  ])('отклоняет возврат %s', (_name, saleReturn) => {
    expect(() => allocateFifo(lots, [sale], [saleReturn])).toThrow(ConflictError);
  });
});

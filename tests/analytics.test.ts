import { beforeEach, describe, expect, it } from 'vitest';
import { selectMarketplaces, selectProducts } from '../src/db/catalog';
import { type Db, openDb } from '../src/db/connection';
import { ConflictError, InsufficientStockError } from '../src/domain/errors';
import { loadSeed } from '../src/seed';
import { getOperations, getStock, getSummary } from '../src/services/analytics';
import { addPurchase, addReturn, addSale, deletePurchase, deleteReturn, deleteSale } from '../src/services/operations';

const ALL_TIME = { from: '2026-01-01', to: '2026-12-31' };
const rub = (rubles: number) => rubles * 100;

let db: Db;
let productA: number;
let ozon: number;

beforeEach(() => {
  db = openDb(':memory:');
  loadSeed(db);
  productA = selectProducts(db).find(({ name }) => name === 'Товар А')!.id;
  ozon = selectMarketplaces(db).find(({ name }) => name === 'Ozon')!.id;
});

const newSale = (date: string, qty: number) => ({
  productId: productA,
  marketplaceId: ozon,
  date,
  qty,
  unitPrice: rub(1500),
  expenses: { commission: rub(100), logistics: 0, ads: 0 },
});

describe('отчёт на данных из задания', () => {
  it('сходится с ручным расчётом', () => {
    const { total, byProductAndMarketplace } = getSummary(db, ALL_TIME);

    expect(total).toMatchObject({ revenue: rub(6900), cogs: rub(4000), expenses: rub(1290), profit: rub(1610) });
    expect(total.margin).toBeCloseTo(0.233, 3);
    expect(byProductAndMarketplace.map(({ product, marketplace, profit }) => [product, marketplace, profit])).toEqual([
      ['Товар Б', 'Ozon', rub(760)],
      ['Товар А', 'Ozon', rub(650)],
      ['Товар А', 'Wildberries', rub(200)],
    ]);
  });

  it('итоги по товарам и по площадкам дают ту же прибыль', () => {
    const { byProduct, byMarketplace } = getSummary(db, ALL_TIME);

    expect(byProduct.map(({ product, profit }) => [product, profit])).toEqual([
      ['Товар А', rub(850)],
      ['Товар Б', rub(760)],
    ]);
    expect(byMarketplace.map(({ marketplace, profit }) => [marketplace, profit])).toEqual([
      ['Ozon', rub(1410)],
      ['Wildberries', rub(200)],
    ]);
  });

  it('фильтр по периоду отсекает и выручку, и расходы чужих продаж', () => {
    const { total } = getSummary(db, { from: '2026-12-06', to: '2026-12-06' });
    expect(total).toMatchObject({ revenue: rub(1500), expenses: rub(300), profit: rub(200) });
  });

  it('за период без продаж показывает нули и не считает маржу', () => {
    const { total, byProduct } = getSummary(db, { from: '2026-11-01', to: '2026-11-30' });
    expect(total).toMatchObject({ revenue: 0, expenses: 0, profit: 0, margin: null });
    expect(byProduct).toEqual([]);
  });

  it('считает остатки на выбранную дату', () => {
    expect(getStock(db, '2026-12-31').totalValue).toBe(rub(2800));
    expect(getStock(db, '2026-12-04').totalValue).toBe(rub(6800));
  });
});

describe('добавление операций', () => {
  it('поступление задним числом меняет себестоимость уже проведённых продаж', () => {
    addPurchase(db, { productId: productA, date: '2026-12-02', qty: 1, unitCost: rub(500) });

    const [wbSale, ozonSale] = getOperations(db, { ...ALL_TIME, productId: productA, marketplaceId: null }).items;
    expect(ozonSale).toMatchObject({ cogs: rub(1300), profit: rub(1150) });
    expect(wbSale).toMatchObject({ cogs: rub(1000), profit: rub(200) });
  });

  it('новая продажа попадает в отчёт и уменьшает остаток', () => {
    addSale(db, newSale('2026-12-10', 1));

    expect(getSummary(db, ALL_TIME).total.profit).toBe(rub(1610 + 1500 - 1000 - 100));
    expect(getStock(db, '2026-12-31').totalValue).toBe(rub(1800));
  });

  it('продажа сверх остатка отклоняется целиком и не меняет цифры', () => {
    const before = getSummary(db, ALL_TIME);

    expect(() => addSale(db, newSale('2026-12-10', 2))).toThrow(InsufficientStockError);
    expect(() => addSale(db, newSale('2026-12-04', 2))).toThrow(InsufficientStockError);
    expect(getSummary(db, ALL_TIME)).toEqual(before);
  });
});

describe('возвраты', () => {
  const newReturn = (saleId: number) => ({
    saleId,
    date: '2026-12-20',
    qty: 1,
    commissionRefund: rub(100),
    logistics: rub(50),
  });

  it('уменьшает прибыль в периоде возврата и не трогает период продажи', () => {
    const saleId = addSale(db, newSale('2026-12-10', 1));
    const beforeReturn = { from: '2026-12-01', to: '2026-12-19' };
    const before = getSummary(db, beforeReturn);

    addReturn(db, newReturn(saleId));

    expect(getSummary(db, beforeReturn)).toEqual(before);
    expect(getSummary(db, { from: '2026-12-20', to: '2026-12-20' }).total).toMatchObject({
      qty: -1,
      revenue: rub(-1500),
      cogs: rub(-1000),
      expenses: rub(-50),
      profit: rub(-450),
    });
  });

  it('возвращает товар в остатки начиная с даты возврата', () => {
    addReturn(db, newReturn(addSale(db, newSale('2026-12-10', 1))));

    expect(getStock(db, '2026-12-19').totalValue).toBe(rub(1800));
    expect(getStock(db, '2026-12-20').totalValue).toBe(rub(2800));
  });
});

describe('удаление операций', () => {
  it('возвращает показатели к состоянию до операции', () => {
    const before = getSummary(db, ALL_TIME);
    const saleId = addSale(db, newSale('2026-12-10', 1));
    const returnId = addReturn(db, { saleId, date: '2026-12-11', qty: 1, commissionRefund: 0, logistics: 0 });

    expect(() => deleteSale(db, saleId)).toThrow(ConflictError);
    deleteReturn(db, returnId);
    deleteSale(db, saleId);

    expect(getSummary(db, ALL_TIME)).toEqual(before);
  });

  it('не даёт удалить поступление, без которого не хватит товара на продажи', () => {
    const [purchaseOfOne, purchaseOfThree] = [1, 2];

    expect(() => deletePurchase(db, purchaseOfThree)).toThrow(InsufficientStockError);
    expect(getStock(db, '2026-12-31').totalValue).toBe(rub(2800));

    deletePurchase(db, purchaseOfOne);
    expect(getStock(db, '2026-12-31').totalValue).toBe(rub(1800));
  });
});

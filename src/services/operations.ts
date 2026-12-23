import type { Db } from '../db/connection';
import {
  insertPurchase,
  insertSale,
  marketplaceExists,
  type NewPurchase,
  type NewSale,
  productExists,
  replaceAllocations,
  selectLots,
  selectSaleLines,
} from '../db/operations';
import { NotFoundError } from '../domain/errors';
import { allocateFifo } from '../domain/fifo';

function recalculateFifo(db: Db, productId: number) {
  const allocations = allocateFifo(selectLots(db, productId), selectSaleLines(db, productId));
  replaceAllocations(db, productId, allocations);
}

export const addPurchase = (db: Db, purchase: NewPurchase) =>
  db.transaction(() => {
    if (!productExists(db, purchase.productId)) throw new NotFoundError('Товар не найден');

    const id = insertPurchase(db, purchase);
    recalculateFifo(db, purchase.productId);
    return id;
  })();

export const addSale = (db: Db, sale: NewSale) =>
  db.transaction(() => {
    if (!productExists(db, sale.productId)) throw new NotFoundError('Товар не найден');
    if (!marketplaceExists(db, sale.marketplaceId)) throw new NotFoundError('Площадка не найдена');

    const id = insertSale(db, sale);
    recalculateFifo(db, sale.productId);
    return id;
  })();

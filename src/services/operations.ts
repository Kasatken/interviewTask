import { findMarketplace, findProduct } from '../db/catalog';
import type { Db } from '../db/connection';
import {
  deletePurchaseById,
  deleteReturnById,
  deleteSaleById,
  findPurchase,
  findReturn,
  findSale,
  insertPurchase,
  type NewPurchase,
  type NewReturn,
  type NewSale,
  type OperationRef,
  replaceAllocations,
  saleHasReturns,
  selectLots,
  selectReturnLines,
  selectSaleLines,
  upsertReturn,
  upsertSale,
} from '../db/operations';
import { ConflictError, NotFoundError } from '../domain/errors';
import { allocateFifo } from '../domain/fifo';

export function recalculateFifo(db: Db, productId: number) {
  const allocations = allocateFifo(
    selectLots(db, productId),
    selectSaleLines(db, productId),
    selectReturnLines(db, productId),
  );
  replaceAllocations(db, productId, allocations);
}

export const addPurchase = (db: Db, purchase: NewPurchase) =>
  db.transaction(() => {
    if (!findProduct(db, purchase.productId)) throw new NotFoundError('Товар не найден');

    const id = insertPurchase(db, purchase);
    recalculateFifo(db, purchase.productId);
    return id;
  })();

export const addSale = (db: Db, sale: NewSale) =>
  db.transaction(() => {
    if (!findProduct(db, sale.productId)) throw new NotFoundError('Товар не найден');
    if (!findMarketplace(db, sale.marketplaceId)) throw new NotFoundError('Площадка не найдена');

    const id = upsertSale(db, sale);
    recalculateFifo(db, sale.productId);
    return id;
  })();

export const addReturn = (db: Db, saleReturn: NewReturn) =>
  db.transaction(() => {
    const sale = findSale(db, saleReturn.saleId);
    if (!sale) throw new NotFoundError('Продажа не найдена');

    const id = upsertReturn(db, saleReturn);
    recalculateFifo(db, sale.productId);
    return id;
  })();

const removeOperation = (db: Db, operation: OperationRef | undefined, remove: (db: Db, id: number) => unknown) => {
  if (!operation) throw new NotFoundError('Операция не найдена');
  remove(db, operation.id);
  recalculateFifo(db, operation.productId);
};

export const deletePurchase = (db: Db, id: number) =>
  db.transaction(() => removeOperation(db, findPurchase(db, id), deletePurchaseById))();

export const deleteReturn = (db: Db, id: number) =>
  db.transaction(() => removeOperation(db, findReturn(db, id), deleteReturnById))();

export const deleteSale = (db: Db, id: number) =>
  db.transaction(() => {
    if (saleHasReturns(db, id)) throw new ConflictError('По продаже есть возврат. Сначала удалите его.');
    removeOperation(db, findSale(db, id), deleteSaleById);
  })();

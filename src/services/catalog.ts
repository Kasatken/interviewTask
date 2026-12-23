import {
  findMarketplace,
  findProductByExternalId,
  findProductBySku,
  insertProduct,
  insertProductExternalId,
} from '../db/catalog';
import type { Db } from '../db/connection';
import { ConflictError, NotFoundError } from '../domain/errors';

export interface NewProduct {
  sku: string;
  name: string;
  externalIds: { marketplaceId: number; externalId: string }[];
}

export const addProduct = (db: Db, { sku, name, externalIds }: NewProduct) =>
  db.transaction(() => {
    if (findProductBySku(db, sku)) throw new ConflictError(`Артикул ${sku} уже занят`);
    const productId = insertProduct(db, sku, name);

    for (const { marketplaceId, externalId } of externalIds) {
      if (!findMarketplace(db, marketplaceId)) throw new NotFoundError('Площадка не найдена');
      const owner = findProductByExternalId(db, marketplaceId, externalId);
      if (owner) throw new ConflictError(`Id ${externalId} уже привязан к товару «${owner.name}»`);
      insertProductExternalId(db, productId, marketplaceId, externalId);
    }

    return productId;
  })();

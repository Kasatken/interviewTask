import type { Db } from './connection';

export interface CatalogItem {
  id: number;
  name: string;
}

export const selectProducts = (db: Db) =>
  db.prepare<[], CatalogItem>('SELECT id, name FROM products ORDER BY name').all();

export const selectMarketplaces = (db: Db) =>
  db.prepare<[], CatalogItem>('SELECT id, name FROM marketplaces ORDER BY name').all();

export const findProduct = (db: Db, id: number) =>
  db.prepare<[number], CatalogItem>('SELECT id, name FROM products WHERE id = ?').get(id);

export const findMarketplace = (db: Db, id: number) =>
  db.prepare<[number], CatalogItem>('SELECT id, name FROM marketplaces WHERE id = ?').get(id);

export const findMarketplaceByCode = (db: Db, code: string) =>
  db.prepare<[string], CatalogItem>('SELECT id, name FROM marketplaces WHERE code = ?').get(code);

export const findProductBySku = (db: Db, sku: string) =>
  db.prepare<[string], CatalogItem>('SELECT id, name FROM products WHERE sku = ?').get(sku);

export const findProductByExternalId = (db: Db, marketplaceId: number, externalId: string) =>
  db
    .prepare<[number, string], CatalogItem>(
      `SELECT p.id, p.name
       FROM product_mp_ids mp
       JOIN products p ON p.id = mp.product_id
       WHERE mp.marketplace_id = ? AND mp.external_id = ?`,
    )
    .get(marketplaceId, externalId);

export const insertProduct = (db: Db, sku: string, name: string) =>
  Number(db.prepare('INSERT INTO products (sku, name) VALUES (?, ?)').run(sku, name).lastInsertRowid);

export const insertMarketplace = (db: Db, code: string, name: string) =>
  Number(db.prepare('INSERT INTO marketplaces (code, name) VALUES (?, ?)').run(code, name).lastInsertRowid);

export const insertProductExternalId = (db: Db, productId: number, marketplaceId: number, externalId: string) =>
  db
    .prepare('INSERT INTO product_mp_ids (product_id, marketplace_id, external_id) VALUES (?, ?, ?)')
    .run(productId, marketplaceId, externalId);

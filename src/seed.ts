import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DB_FILE } from './config';
import { insertMarketplace } from './db/catalog';
import { type Db, openDb } from './db/connection';
import { deleteAllData, type NewSale } from './db/operations';
import { toKopecks } from './domain/money';
import { addProduct } from './services/catalog';
import { addPurchase, addSale } from './services/operations';

interface Seed {
  products: { sku: string; name: string; marketplaceIds: Record<string, string> }[];
  marketplaces: { code: string; name: string }[];
  purchases: { date: string; sku: string; qty: number; unitCost: number }[];
  sales: {
    date: string;
    marketplace: string;
    sku: string;
    qty: number;
    unitPrice: number;
    expenses: NewSale['expenses'];
  }[];
}

function requireId(ids: Map<string, number>, key: string) {
  const id = ids.get(key);
  if (id === undefined) throw new Error(`В seed.json не описан «${key}»`);
  return id;
}

export function loadSeed(db: Db) {
  const seed: Seed = JSON.parse(readFileSync(new URL('../data/seed.json', import.meta.url), 'utf8'));

  db.transaction(() => {
    deleteAllData(db);

    const marketplaces = new Map(seed.marketplaces.map(({ code, name }) => [code, insertMarketplace(db, code, name)]));
    const products = new Map(
      seed.products.map(({ sku, name, marketplaceIds }) => {
        const externalIds = Object.entries(marketplaceIds).map(([code, externalId]) => ({
          marketplaceId: requireId(marketplaces, code),
          externalId,
        }));
        return [sku, addProduct(db, { sku, name, externalIds })];
      }),
    );

    for (const { sku, unitCost, ...purchase } of seed.purchases) {
      addPurchase(db, { ...purchase, productId: requireId(products, sku), unitCost: toKopecks(unitCost) });
    }

    for (const { sku, marketplace, unitPrice, expenses, ...sale } of seed.sales) {
      addSale(db, {
        ...sale,
        productId: requireId(products, sku),
        marketplaceId: requireId(marketplaces, marketplace),
        unitPrice: toKopecks(unitPrice),
        expenses: {
          commission: toKopecks(expenses.commission),
          logistics: toKopecks(expenses.logistics),
          ads: toKopecks(expenses.ads),
        },
      });
    }
  })();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  loadSeed(openDb(DB_FILE));
  console.log('База сброшена к тестовым данным');
}

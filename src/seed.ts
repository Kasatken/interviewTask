import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DB_FILE } from './config';
import { type Db, openDb } from './db/connection';
import { deleteAllData, insertMarketplace, insertProduct, type NewSale } from './db/operations';
import { addPurchase, addSale } from './services/operations';

interface Seed {
  products: { sku: string; name: string }[];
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

const toKopecks = (rubles: number) => Math.round(rubles * 100);

function requireId(ids: Map<string, number>, key: string) {
  const id = ids.get(key);
  if (id === undefined) throw new Error(`В seed.json не описан «${key}»`);
  return id;
}

export function loadSeed(db: Db) {
  const seed: Seed = JSON.parse(readFileSync(new URL('../data/seed.json', import.meta.url), 'utf8'));

  db.transaction(() => {
    deleteAllData(db);

    const products = new Map(seed.products.map(({ sku, name }) => [sku, insertProduct(db, sku, name)]));
    const marketplaces = new Map(seed.marketplaces.map(({ code, name }) => [code, insertMarketplace(db, code, name)]));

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

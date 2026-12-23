import { insertMarketplace, insertProduct } from '../src/db/catalog';
import { openDb } from '../src/db/connection';
import { insertPurchase, upsertReturn, upsertSale } from '../src/db/operations';
import { getOperations, getStock, getSummary } from '../src/services/analytics';
import { addSale, recalculateFifo } from '../src/services/operations';

const PRODUCTS = 200;
const SALES_PER_PRODUCT = 500;
const LOTS_PER_PRODUCT = 50;
const RUNS = 5;

const db = openDb(':memory:');
const day = (index: number) => new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10);

const marketplaces = [insertMarketplace(db, 'ozon', 'Ozon'), insertMarketplace(db, 'wb', 'Wildberries')];
const newSale = (productId: number, index: number, date: string) => ({
  productId,
  marketplaceId: marketplaces[index % 2]!,
  date,
  qty: 1,
  unitPrice: 200_000,
  expenses: { commission: 20_000, logistics: 5_000, ads: 3_000 },
});

db.transaction(() => {
  for (let product = 0; product < PRODUCTS; product++) {
    const productId = insertProduct(db, `SKU-${product}`, `Товар ${product}`);
    for (let lot = 0; lot < LOTS_PER_PRODUCT; lot++) {
      insertPurchase(db, { productId, date: day(lot * 7), qty: 20, unitCost: 100_000 + lot * 100 });
    }
    for (let index = 0; index < SALES_PER_PRODUCT; index++) {
      const date = Math.floor((index * 350) / SALES_PER_PRODUCT);
      const saleId = upsertSale(db, newSale(productId, index, day(date)));
      if (index % 20 === 0) {
        upsertReturn(db, { saleId, date: day(date + 5), qty: 1, commissionRefund: 20_000, logistics: 5_000 });
      }
    }
    recalculateFifo(db, productId);
  }
})();

function measure(name: string, action: () => unknown) {
  const times = Array.from({ length: RUNS }, () => {
    const start = performance.now();
    action();
    return performance.now() - start;
  });
  const median = times.sort((a, b) => a - b)[Math.floor(RUNS / 2)]!;
  console.log(`| ${name} | ${median.toFixed(median < 10 ? 1 : 0)} мс |`);
}

const allTime = { from: day(0), to: day(400) };
const month = { from: day(100), to: day(130) };
const everything = { productId: null, marketplaceId: null };

console.log(`${PRODUCTS * SALES_PER_PRODUCT} продаж, ${PRODUCTS} товаров, медиана из ${RUNS} запусков\n`);
console.log('| Операция | Время |\n|---|---|');
measure('Отчёт за месяц', () => getSummary(db, month));
measure('Отчёт за всё время', () => getSummary(db, allTime));
measure('Остатки на дату', () => getStock(db, allTime.to));
measure('Последние операции за всё время', () => getOperations(db, { ...allTime, ...everything }));
measure('Новая продажа с пересчётом FIFO', () => addSale(db, newSale(1, 0, day(360))));

import { beforeEach, expect, it } from 'vitest';
import { readMockResponse } from '../src/connectors/connector';
import { normalizeOzon } from '../src/connectors/ozon';
import { normalizeWildberries } from '../src/connectors/wildberries';
import { type Db, openDb } from '../src/db/connection';
import { loadSeed } from '../src/seed';
import { getStock, getSummary } from '../src/services/analytics';
import { addProduct } from '../src/services/catalog';
import { importFromMarketplaces, importOperations } from '../src/services/import';
import { addPurchase } from '../src/services/operations';

const ALL_TIME = { from: '2026-01-01', to: '2026-12-31' };
const rub = (rubles: number) => rubles * 100;

let db: Db;

beforeEach(() => {
  db = openDb(':memory:');
  loadSeed(db);
});

it('загружает продажи и возвраты обеих площадок', async () => {
  const [ozon, wb] = await importFromMarketplaces(db);

  expect(ozon).toMatchObject({ marketplace: 'Ozon', added: 2, issues: [] });
  expect(wb).toMatchObject({ marketplace: 'Wildberries', added: 2 });
  expect(wb!.issues).toEqual(['Id 10000003 не привязан к товару, пропущено операций: 1.']);
  expect(getSummary(db, ALL_TIME).total.revenue).toBe(rub(6900 + 1250 + 1500 + 2 * 1200 - 1200));
  expect(getStock(db, '2026-12-31').totalValue).toBe(rub(600));
});

it('повторная загрузка не создаёт дублей', async () => {
  await importFromMarketplaces(db);
  const before = getSummary(db, ALL_TIME);

  const reports = await importFromMarketplaces(db);

  expect(reports.map(({ added, updated, unchanged }) => [added, updated, unchanged])).toEqual([
    [0, 0, 2],
    [0, 0, 2],
  ]);
  expect(getSummary(db, ALL_TIME)).toEqual(before);
});

it('обновляет операцию, если площадка изменила её задним числом', async () => {
  const response = (await readMockResponse('ozon.json')) as { result: { operations: { sale_commission: number }[] } };
  importOperations(db, 'ozon', normalizeOzon(response));
  const { profit } = getSummary(db, ALL_TIME).total;

  response.result.operations[0]!.sale_commission -= 30;
  const report = importOperations(db, 'ozon', normalizeOzon(response));

  expect(report).toMatchObject({ added: 0, updated: 1, unchanged: 1 });
  expect(getSummary(db, ALL_TIME).total.profit).toBe(profit - rub(30));
});

it('нехватка одного товара не мешает загрузить остальные', async () => {
  const response = (await readMockResponse('ozon.json')) as { result: { operations: { item: { quantity: number } }[] } };
  response.result.operations[0]!.item.quantity = 100;

  const report = importOperations(db, 'ozon', normalizeOzon(response));

  expect(report.added).toBe(1);
  expect(report.issues[0]).toContain('Товар Б: На 08.12.2026 не хватает 97 шт.');
});

it('догружает пропущенную операцию, когда товар привязали к площадке', async () => {
  await importFromMarketplaces(db);
  const wildberries = 2;
  const productId = addProduct(db, {
    sku: 'C',
    name: 'Товар В',
    externalIds: [{ marketplaceId: wildberries, externalId: '10000003' }],
  });
  addPurchase(db, { productId, date: '2026-12-10', qty: 1, unitCost: rub(400) });

  const [, wb] = await importFromMarketplaces(db);
  expect(wb).toMatchObject({ added: 1, unchanged: 2, issues: [] });
});

it('Ozon и Wildberries приводятся к одному виду', () => {
  const ozonReturn = normalizeOzon({
    result: {
      operations: [
        {
          operation_id: 1,
          operation_date: '2026-12-12 09:00:00',
          type: 'returns',
          posting_number: 'sale-1',
          item: { sku: 500001, quantity: 1, price: 1500 },
          sale_commission: 150,
          delivery_charge: -40.5,
          ads_charge: 0,
        },
      ],
    },
  });
  const wbReturn = normalizeWildberries([
    {
      rrd_id: 1,
      srid: 'sale-1',
      doc_type_name: 'Возврат',
      nm_id: 500001,
      sale_dt: '2026-12-12',
      quantity: 1,
      retail_price: 1500,
      commission_rub: 150,
      delivery_rub: 40.5,
      ads_rub: 0,
    },
  ]);

  const withoutRaw = ({ raw, ...operation }: { raw: unknown }) => operation;
  expect(ozonReturn.map(withoutRaw)).toEqual(wbReturn.map(withoutRaw));
});

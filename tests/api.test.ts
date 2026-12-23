import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { openDb } from '../src/db/connection';
import { loadSeed } from '../src/seed';

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const db = openDb(':memory:');
  loadSeed(db);
  await new Promise<void>((resolve) => {
    server = createApp(db).listen(0, '127.0.0.1', () => resolve());
  });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(() => server.close());

const post = (path: string, body: string) =>
  fetch(baseUrl + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });

const purchase = { productId: 1, date: '2026-12-10', qty: 1, unitCost: 50_000 };

it.each([
  ['несуществующая дата', '/purchases', JSON.stringify({ ...purchase, date: '2026-02-30' }), 400],
  ['отрицательное количество', '/purchases', JSON.stringify({ ...purchase, qty: -1 }), 400],
  ['дробные копейки', '/purchases', JSON.stringify({ ...purchase, unitCost: 0.5 }), 400],
  ['битый JSON', '/purchases', '{', 400],
  ['неизвестный товар', '/purchases', JSON.stringify({ ...purchase, productId: 999 }), 404],
  [
    'продажа сверх остатка',
    '/sales',
    JSON.stringify({
      productId: 1,
      marketplaceId: 1,
      date: '2026-12-10',
      qty: 100,
      unitPrice: 150_000,
      expenses: { commission: 0, logistics: 0, ads: 0 },
    }),
    409,
  ],
])('отклоняет запрос: %s', async (_name, path, body, status) => {
  const response = await post(path, body);
  expect(response.status).toBe(status);
  expect(await response.json()).toHaveProperty('error');
});

it('удаляет операцию и отвечает 404 на повторное удаление', async () => {
  const { id } = await (await post('/purchases', JSON.stringify(purchase))).json();
  const remove = () => fetch(`${baseUrl}/purchases/${id}`, { method: 'DELETE' });

  expect((await remove()).status).toBe(204);
  expect((await remove()).status).toBe(404);
});

it('не создаёт второй товар с тем же артикулом', async () => {
  const response = await post('/products', JSON.stringify({ sku: 'A', name: 'Дубль', externalIds: [] }));
  expect(response.status).toBe(409);
});

it('принимает поступление и сразу показывает его в остатках', async () => {
  expect((await post('/purchases', JSON.stringify(purchase))).status).toBe(201);

  const stock = await (await fetch(`${baseUrl}/stock`)).json();
  expect(stock.totalValue).toBe(330_000);
});

it('не принимает период, где начало позже конца', async () => {
  const response = await fetch(`${baseUrl}/summary?from=2026-12-10&to=2026-12-01`);
  expect(response.status).toBe(400);
});

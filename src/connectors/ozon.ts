import { z } from 'zod';
import { toKopecks } from '../domain/money';
import { type Connector, type ImportedOperation, readMockResponse } from './connector';

const operationSchema = z.object({
  operation_id: z.int(),
  operation_date: z.string(),
  type: z.enum(['orders', 'returns']),
  posting_number: z.string(),
  item: z.object({ sku: z.int(), quantity: z.int().positive(), price: z.number().nonnegative() }),
  sale_commission: z.number(),
  delivery_charge: z.number(),
  ads_charge: z.number(),
});

const responseSchema = z.object({ result: z.object({ operations: z.array(operationSchema) }) });

// Ozon передаёт удержания со знаком минус, а возврат комиссии со знаком плюс.
export function normalizeOzon(response: unknown): ImportedOperation[] {
  return responseSchema.parse(response).result.operations.map((raw) => {
    const common = {
      productExternalId: String(raw.item.sku),
      date: raw.operation_date.slice(0, 10),
      qty: raw.item.quantity,
      raw,
    };

    if (raw.type === 'returns') {
      return {
        ...common,
        kind: 'return',
        externalId: String(raw.operation_id),
        saleExternalId: raw.posting_number,
        commissionRefund: toKopecks(raw.sale_commission),
        logistics: toKopecks(-raw.delivery_charge),
      };
    }

    return {
      ...common,
      kind: 'sale',
      externalId: raw.posting_number,
      unitPrice: toKopecks(raw.item.price),
      expenses: {
        commission: toKopecks(-raw.sale_commission),
        logistics: toKopecks(-raw.delivery_charge),
        ads: toKopecks(-raw.ads_charge),
      },
    };
  });
}

export const ozonConnector: Connector = {
  marketplace: 'ozon',
  fetchOperations: async () => normalizeOzon(await readMockResponse('ozon.json')),
};

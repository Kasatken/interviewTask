import { z } from 'zod';
import { toKopecks } from '../domain/money';
import { type Connector, type ImportedOperation, readMockResponse } from './connector';

const responseSchema = z.array(
  z.object({
    rrd_id: z.int(),
    srid: z.string(),
    doc_type_name: z.enum(['Продажа', 'Возврат']),
    nm_id: z.int(),
    sale_dt: z.iso.date(),
    quantity: z.int().positive(),
    retail_price: z.number().nonnegative(),
    commission_rub: z.number().nonnegative(),
    delivery_rub: z.number().nonnegative(),
    ads_rub: z.number().nonnegative(),
  }),
);

export function normalizeWildberries(response: unknown): ImportedOperation[] {
  return responseSchema.parse(response).map((raw) => {
    const common = { productExternalId: String(raw.nm_id), date: raw.sale_dt, qty: raw.quantity, raw };

    if (raw.doc_type_name === 'Возврат') {
      return {
        ...common,
        kind: 'return',
        externalId: String(raw.rrd_id),
        saleExternalId: raw.srid,
        commissionRefund: toKopecks(raw.commission_rub),
        logistics: toKopecks(raw.delivery_rub),
      };
    }

    return {
      ...common,
      kind: 'sale',
      externalId: raw.srid,
      unitPrice: toKopecks(raw.retail_price),
      expenses: {
        commission: toKopecks(raw.commission_rub),
        logistics: toKopecks(raw.delivery_rub),
        ads: toKopecks(raw.ads_rub),
      },
    };
  });
}

export const wildberriesConnector: Connector = {
  marketplace: 'wb',
  fetchOperations: async () => normalizeWildberries(await readMockResponse('wb.json')),
};

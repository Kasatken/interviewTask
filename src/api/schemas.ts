import { z } from 'zod';

z.config(z.locales.ru());

const MAX_QTY = 1_000_000;
const MAX_MONEY = 1_000_000_000;

const id = z.int().positive();
const idFromUrl = z.coerce.number().pipe(id);
const qty = z.int().positive().max(MAX_QTY);
const money = z.int().nonnegative().max(MAX_MONEY);
const code = z.string().trim().min(1).max(64);

export const periodSchema = z
  .object({
    from: z.iso.date().default('0001-01-01'),
    to: z.iso.date().default('9999-12-31'),
  })
  .refine(({ from, to }) => from <= to, 'Начало периода позже конца');

export const operationFilterSchema = periodSchema.safeExtend({
  productId: idFromUrl.nullable().default(null),
  marketplaceId: idFromUrl.nullable().default(null),
});

export const idParamSchema = z.object({ id: idFromUrl });

export const newProductSchema = z.object({
  sku: code,
  name: z.string().trim().min(1).max(200),
  externalIds: z.array(z.object({ marketplaceId: id, externalId: code })).max(20),
});

export const newPurchaseSchema = z.object({
  productId: id,
  date: z.iso.date(),
  qty,
  unitCost: money,
});

export const newSaleSchema = z.object({
  productId: id,
  marketplaceId: id,
  date: z.iso.date(),
  qty,
  unitPrice: money,
  expenses: z.object({ commission: money, logistics: money, ads: money }),
});

export const newReturnSchema = z.object({
  saleId: id,
  date: z.iso.date(),
  qty,
  commissionRefund: money,
  logistics: money,
});

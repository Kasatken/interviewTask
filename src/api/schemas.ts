import { z } from 'zod';

z.config(z.locales.ru());

const MAX_QTY = 1_000_000;
const MAX_MONEY = 1_000_000_000;

const id = z.int().positive();
const qty = z.int().positive().max(MAX_QTY);
const money = z.int().nonnegative().max(MAX_MONEY);
const optionalId = z.coerce.number().pipe(id).nullable().default(null);

export const periodSchema = z
  .object({
    from: z.iso.date().default('0001-01-01'),
    to: z.iso.date().default('9999-12-31'),
  })
  .refine(({ from, to }) => from <= to, 'Начало периода позже конца');

export const saleFilterSchema = periodSchema.safeExtend({
  productId: optionalId,
  marketplaceId: optionalId,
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

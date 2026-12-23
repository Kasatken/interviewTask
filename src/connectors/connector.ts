import { readFile } from 'node:fs/promises';
import type { NewReturn, NewSale } from '../db/operations';

interface ImportedBase {
  externalId: string;
  productExternalId: string;
  raw: unknown;
}

export interface ImportedSale extends ImportedBase, Omit<NewSale, 'productId' | 'marketplaceId'> {
  kind: 'sale';
}

export interface ImportedReturn extends ImportedBase, Omit<NewReturn, 'saleId'> {
  kind: 'return';
  saleExternalId: string;
}

export type ImportedOperation = ImportedSale | ImportedReturn;

export interface Connector {
  marketplace: string;
  fetchOperations(): Promise<ImportedOperation[]>;
}

export async function readMockResponse(file: string): Promise<unknown> {
  return JSON.parse(await readFile(new URL(`../../data/marketplaces/${file}`, import.meta.url), 'utf8'));
}

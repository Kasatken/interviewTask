import type { Connector, ImportedOperation, ImportedReturn, ImportedSale } from '../connectors/connector';
import { ozonConnector } from '../connectors/ozon';
import { wildberriesConnector } from '../connectors/wildberries';
import { findMarketplaceByCode, findProductByExternalId } from '../db/catalog';
import type { Db } from '../db/connection';
import {
  findSaleByExternalId,
  returnExists,
  selectRawPayload,
  upsertRawOperation,
  upsertReturn,
  upsertSale,
} from '../db/operations';
import { ConflictError, NotFoundError } from '../domain/errors';
import { recalculateFifo } from './operations';

type Status = 'added' | 'updated' | 'unchanged';

export interface ImportReport extends Record<Status, number> {
  marketplace: string;
  issues: string[];
}

interface Target {
  marketplaceId: number;
  productId: number;
}

const connectors: Connector[] = [ozonConnector, wildberriesConnector];

function saveSale(db: Db, { marketplaceId, productId }: Target, sale: ImportedSale) {
  const existing = findSaleByExternalId(db, marketplaceId, sale.externalId);
  if (existing && existing.productId !== productId) {
    throw new ConflictError(`Продажа ${sale.externalId} уже записана на другой товар.`);
  }

  const { date, qty, unitPrice, expenses } = sale;
  upsertSale(db, { marketplaceId, productId, date, qty, unitPrice, expenses }, sale.externalId);
  return existing !== undefined;
}

function saveReturn(db: Db, { marketplaceId }: Target, saleReturn: ImportedReturn) {
  const sale = findSaleByExternalId(db, marketplaceId, saleReturn.saleExternalId);
  if (!sale) throw new NotFoundError(`Для возврата ${saleReturn.externalId} не найдена продажа.`);

  const existed = returnExists(db, sale.id, saleReturn.externalId);
  const { date, qty, commissionRefund, logistics } = saleReturn;
  upsertReturn(db, { saleId: sale.id, date, qty, commissionRefund, logistics }, saleReturn.externalId);
  return existed;
}

function saveOperation(db: Db, target: Target, operation: ImportedOperation): Status {
  const existed = operation.kind === 'sale' ? saveSale(db, target, operation) : saveReturn(db, target, operation);

  const payload = JSON.stringify(operation.raw);
  const changed = selectRawPayload(db, target.marketplaceId, operation.externalId) !== payload;
  if (changed) upsertRawOperation(db, target.marketplaceId, operation.externalId, payload);

  if (!existed) return 'added';
  return changed ? 'updated' : 'unchanged';
}

const saveProductOperations = (db: Db, target: Target, operations: ImportedOperation[]) =>
  db.transaction(() => {
    const { sale = [], return: returns = [] } = Object.groupBy(operations, ({ kind }) => kind);
    const statuses = [...sale, ...returns].map((operation) => saveOperation(db, target, operation));
    if (statuses.some((status) => status !== 'unchanged')) recalculateFifo(db, target.productId);
    return statuses;
  })();

// Каждый товар сохраняется отдельной транзакцией: проблема с одним не мешает загрузить остальные.
export function importOperations(db: Db, marketplaceCode: string, operations: ImportedOperation[]): ImportReport {
  const marketplace = findMarketplaceByCode(db, marketplaceCode);
  if (!marketplace) throw new NotFoundError(`Площадка ${marketplaceCode} не найдена`);

  const report: ImportReport = { marketplace: marketplace.name, added: 0, updated: 0, unchanged: 0, issues: [] };

  for (const [externalId, group] of Map.groupBy(operations, (operation) => operation.productExternalId)) {
    const product = findProductByExternalId(db, marketplace.id, externalId);
    if (!product) {
      report.issues.push(`Id ${externalId} не привязан к товару, пропущено операций: ${group.length}.`);
      continue;
    }

    try {
      const statuses = saveProductOperations(db, { marketplaceId: marketplace.id, productId: product.id }, group);
      for (const status of statuses) report[status]++;
    } catch (error) {
      if (!(error instanceof ConflictError || error instanceof NotFoundError)) throw error;
      report.issues.push(`${product.name}: ${error.message}`);
    }
  }

  return report;
}

export async function importFromMarketplaces(db: Db) {
  const reports: ImportReport[] = [];

  for (const { marketplace, fetchOperations } of connectors) {
    try {
      reports.push(importOperations(db, marketplace, await fetchOperations()));
    } catch (error) {
      console.error(error);
      reports.push({ marketplace, added: 0, updated: 0, unchanged: 0, issues: ['Не удалось загрузить данные.'] });
    }
  }

  return reports;
}

import { Router } from 'express';
import { selectMarketplaces, selectProducts } from '../db/catalog';
import type { Db } from '../db/connection';
import { getOperations, getPurchases, getStock, getSummary } from '../services/analytics';
import { addProduct } from '../services/catalog';
import { importFromMarketplaces } from '../services/import';
import { addPurchase, addReturn, addSale, deletePurchase, deleteReturn, deleteSale } from '../services/operations';
import {
  idParamSchema,
  newProductSchema,
  newPurchaseSchema,
  newReturnSchema,
  newSaleSchema,
  operationFilterSchema,
  periodSchema,
} from './schemas';

export function createApiRouter(db: Db) {
  const router = Router();

  router.get('/catalog', (_req, res) => {
    res.json({ products: selectProducts(db), marketplaces: selectMarketplaces(db) });
  });
  router.get('/summary', (req, res) => {
    res.json(getSummary(db, periodSchema.parse(req.query)));
  });
  router.get('/stock', (req, res) => {
    res.json(getStock(db, periodSchema.parse(req.query).to));
  });
  router.get('/purchases', (req, res) => {
    res.json(getPurchases(db, periodSchema.parse(req.query)));
  });
  router.get('/operations', (req, res) => {
    res.json(getOperations(db, operationFilterSchema.parse(req.query)));
  });

  router.post('/products', (req, res) => {
    res.status(201).json({ id: addProduct(db, newProductSchema.parse(req.body)) });
  });
  router.post('/purchases', (req, res) => {
    res.status(201).json({ id: addPurchase(db, newPurchaseSchema.parse(req.body)) });
  });
  router.post('/sales', (req, res) => {
    res.status(201).json({ id: addSale(db, newSaleSchema.parse(req.body)) });
  });
  router.post('/returns', (req, res) => {
    res.status(201).json({ id: addReturn(db, newReturnSchema.parse(req.body)) });
  });
  router.post('/import', async (_req, res) => {
    res.json(await importFromMarketplaces(db));
  });

  router.delete('/purchases/:id', (req, res) => {
    deletePurchase(db, idParamSchema.parse(req.params).id);
    res.sendStatus(204);
  });
  router.delete('/sales/:id', (req, res) => {
    deleteSale(db, idParamSchema.parse(req.params).id);
    res.sendStatus(204);
  });
  router.delete('/returns/:id', (req, res) => {
    deleteReturn(db, idParamSchema.parse(req.params).id);
    res.sendStatus(204);
  });

  router.use((_req, res) => {
    res.status(404).json({ error: 'Метод не найден' });
  });

  return router;
}

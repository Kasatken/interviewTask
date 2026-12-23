import { Router } from 'express';
import type { Db } from '../db/connection';
import { selectMarketplaces, selectProducts } from '../db/operations';
import { selectPurchases } from '../db/reports';
import { getSales, getStock, getSummary } from '../services/analytics';
import { addPurchase, addSale } from '../services/operations';
import { newPurchaseSchema, newSaleSchema, periodSchema, saleFilterSchema } from './schemas';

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
    res.json(selectPurchases(db, periodSchema.parse(req.query)));
  });

  router.get('/sales', (req, res) => {
    res.json(getSales(db, saleFilterSchema.parse(req.query)));
  });

  router.post('/purchases', (req, res) => {
    res.status(201).json({ id: addPurchase(db, newPurchaseSchema.parse(req.body)) });
  });

  router.post('/sales', (req, res) => {
    res.status(201).json({ id: addSale(db, newSaleSchema.parse(req.body)) });
  });

  router.use((_req, res) => {
    res.status(404).json({ error: 'Метод не найден' });
  });

  return router;
}

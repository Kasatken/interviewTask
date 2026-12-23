SELECT
  f.product_id     AS productId,
  p.name           AS product,
  f.marketplace_id AS marketplaceId,
  m.name           AS marketplace,
  SUM(f.qty)        AS qty,
  SUM(f.revenue)    AS revenue,
  SUM(f.cogs)       AS cogs,
  SUM(f.commission) AS commission,
  SUM(f.logistics)  AS logistics,
  SUM(f.ads)        AS ads,
  SUM(f.expenses)   AS expenses,
  SUM(f.profit)     AS profit
FROM operation_financials f
JOIN products p     ON p.id = f.product_id
JOIN marketplaces m ON m.id = f.marketplace_id
WHERE f.date BETWEEN :from AND :to
GROUP BY f.product_id, f.marketplace_id
ORDER BY profit DESC;

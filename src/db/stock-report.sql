WITH used AS (
  SELECT a.purchase_id, SUM(a.qty) AS qty
  FROM fifo_allocations a
  JOIN sales s ON s.id = a.sale_id
  LEFT JOIN returns r ON r.id = a.return_id
  WHERE COALESCE(r.date, s.date) <= :asOf
  GROUP BY a.purchase_id
)
SELECT
  pu.id         AS purchaseId,
  pu.product_id AS productId,
  pu.date,
  pu.unit_cost  AS unitCost,
  pu.qty - COALESCE(used.qty, 0) AS qty
FROM purchases pu
LEFT JOIN used ON used.purchase_id = pu.id
WHERE pu.date <= :asOf
  AND pu.qty > COALESCE(used.qty, 0)
ORDER BY pu.date, pu.id;

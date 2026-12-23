export interface Metrics {
  qty: number;
  revenue: number;
  cogs: number;
  commission: number;
  logistics: number;
  ads: number;
  expenses: number;
  profit: number;
}

export interface ProfitRow extends Metrics {
  productId: number;
  product: string;
  marketplaceId: number;
  marketplace: string;
}

const ZERO: Metrics = { qty: 0, revenue: 0, cogs: 0, commission: 0, logistics: 0, ads: 0, expenses: 0, profit: 0 };
const METRIC_NAMES = Object.keys(ZERO) as (keyof Metrics)[];

const withMargin = <T extends Metrics>(row: T) => ({
  ...row,
  margin: row.revenue > 0 ? row.profit / row.revenue : null,
});

function sumMetrics(rows: Metrics[]) {
  const total = { ...ZERO };
  for (const row of rows) {
    for (const name of METRIC_NAMES) total[name] += row[name];
  }
  return withMargin(total);
}

function groupRows<L>(rows: ProfitRow[], key: 'productId' | 'marketplaceId', label: (row: ProfitRow) => L) {
  return [...Map.groupBy(rows, (row) => row[key]).values()]
    .map((group) => ({ ...label(group[0]!), ...sumMetrics(group) }))
    .sort((a, b) => b.profit - a.profit);
}

export function buildSummary(rows: ProfitRow[]) {
  return {
    total: sumMetrics(rows),
    byProductAndMarketplace: rows.map(withMargin),
    byProduct: groupRows(rows, 'productId', ({ productId, product }) => ({ productId, product })),
    byMarketplace: groupRows(rows, 'marketplaceId', ({ marketplaceId, marketplace }) => ({ marketplaceId, marketplace })),
  };
}

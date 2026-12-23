import { el, table } from './dom.js';
import { date, money, percent, quantity } from './format.js';

const byId = (id) => document.getElementById(id);

const MARKETPLACE_CLASSES = { Ozon: 'ozon', Wildberries: 'wb' };

const marketplaceTag = (name) =>
  el('span', { className: `marketplace ${MARKETPLACE_CLASSES[name] ?? ''}` }, name);

const signedMoney = (value) => el('span', { className: value < 0 ? 'negative' : '' }, money(value));

const expenseShare = ({ revenue, expenses }) => (revenue > 0 ? expenses / revenue : null);

const PRODUCT = { title: 'Товар', value: (row) => row.product };
const MARKETPLACE = { title: 'Площадка', value: (row) => marketplaceTag(row.marketplace) };

const metric = (title, value) => ({ title, value, total: value, numeric: true });

const GROUP_COLUMNS = {
  byProductAndMarketplace: [PRODUCT, MARKETPLACE],
  byProduct: [PRODUCT],
  byMarketplace: [MARKETPLACE],
};

const METRIC_COLUMNS = [
  metric('Продано', (row) => quantity(row.qty)),
  metric('Выручка', (row) => money(row.revenue)),
  metric('Себестоимость', (row) => money(row.cogs)),
  metric('Расходы', (row) => money(row.expenses)),
  metric('Прибыль', (row) => signedMoney(row.profit)),
  metric('Маржа', (row) => percent(row.margin)),
];

const STOCK_COLUMNS = [
  PRODUCT,
  {
    title: 'Остаток',
    numeric: true,
    value: (item) => quantity(item.qty),
    total: (stock) => quantity(stock.totalQty),
  },
  {
    title: 'Партии',
    value: (item) =>
      el('div', {}, ...item.lots.map((lot) => el('div', {}, `${date(lot.date)}: ${lot.qty} × ${money(lot.unitCost)}`))),
  },
  {
    title: 'Стоимость',
    numeric: true,
    value: (item) => money(item.value),
    total: (stock) => money(stock.totalValue),
  },
];

const OPERATION_COLUMNS = [
  { title: 'Дата', value: (operation) => date(operation.date) },
  {
    title: 'Операция',
    value: (operation) =>
      operation.kind === 'return' ? el('span', { className: 'tag-return' }, 'Возврат') : 'Продажа',
  },
  MARKETPLACE,
  PRODUCT,
  { title: 'Кол-во', numeric: true, value: (operation) => quantity(operation.qty) },
  { title: 'Сумма', numeric: true, value: (operation) => money(operation.revenue) },
  { title: 'Прибыль', numeric: true, value: (operation) => signedMoney(operation.profit) },
];

const purchaseColumns = (onDelete) => [
  { title: 'Дата', value: (purchase) => date(purchase.date) },
  PRODUCT,
  { title: 'Кол-во', numeric: true, value: (purchase) => quantity(purchase.qty) },
  { title: 'Цена', numeric: true, value: (purchase) => money(purchase.unitCost) },
  {
    title: '',
    numeric: true,
    value: (purchase) =>
      el('button', { type: 'button', className: 'link', onclick: () => onDelete(purchase) }, 'Удалить'),
  },
];

function expenseColumns({ byProductAndMarketplace }) {
  const highest = Math.max(1, ...byProductAndMarketplace.map((row) => row.expenses));

  const amountWithBar = ({ expenses }) => {
    const bar = el('span', { className: 'data-bar' });
    bar.style.width = `${(Math.max(expenses, 0) / highest) * 100}%`;
    return el('div', {}, money(expenses), bar);
  };

  return [
    PRODUCT,
    MARKETPLACE,
    metric('Комиссия', (row) => money(row.commission)),
    metric('Логистика', (row) => money(row.logistics)),
    metric('Реклама', (row) => money(row.ads)),
    { title: 'Всего', numeric: true, value: amountWithBar, total: (total) => money(total.expenses) },
    metric('От выручки', (row) => percent(expenseShare(row))),
  ];
}

function limitedTable({ total, items }, options) {
  const nodes = [table({ rows: items, ...options })];
  if (total > items.length) {
    nodes.push(el('p', { className: 'muted' }, `Показаны последние ${items.length} из ${total}. Остальные видны за более короткий период.`));
  }
  return nodes;
}

export function renderKpis({ total }, stock, onExplain) {
  const card = (label, value, note, className = '') =>
    el(
      'button',
      { type: 'button', className: `kpi ${className}`, onclick: () => onExplain(total) },
      label,
      el('strong', {}, value),
      el('small', {}, note),
    );

  const stockCard = card('Деньги в остатках', money(stock.totalValue), `на складе ${quantity(stock.totalQty)}`);
  stockCard.onclick = () => byId('stock-title').scrollIntoView({ block: 'center', behavior: 'smooth' });

  byId('kpis').replaceChildren(
    card('Прибыль', money(total.profit), 'за выбранный период', 'accent'),
    card('Выручка', money(total.revenue), `продано ${quantity(total.qty)}`),
    card('Маржа', percent(total.margin), 'доля прибыли в выручке'),
    card('Расходы', money(total.expenses), `${percent(expenseShare(total))} от выручки`),
    stockCard,
  );
}

export function renderProfit(summary, grouping, onExplain) {
  byId('profit').replaceChildren(
    table({
      columns: [...GROUP_COLUMNS[grouping], ...METRIC_COLUMNS],
      rows: summary[grouping],
      footer: summary.total,
      onSelect: onExplain,
    }),
  );
}

export function renderExpenses(summary, onExplain) {
  const rows = summary.byProductAndMarketplace.toSorted((a, b) => b.expenses - a.expenses);
  byId('expenses').replaceChildren(
    table({ columns: expenseColumns(summary), rows, footer: summary.total, onSelect: onExplain }),
  );
}

export function renderStock(stock, { to }) {
  byId('stock-title').textContent = to ? `Остатки на ${date(to)}` : 'Остатки сейчас';
  byId('stock').replaceChildren(table({ columns: STOCK_COLUMNS, rows: stock.items, footer: stock }));
}

export const renderOperations = (operations, onExplain) =>
  byId('operations').replaceChildren(...limitedTable(operations, { columns: OPERATION_COLUMNS, onSelect: onExplain }));

export const renderPurchases = (purchases, onDelete) =>
  byId('purchases').replaceChildren(...limitedTable(purchases, { columns: purchaseColumns(onDelete) }));

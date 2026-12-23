import { get } from './api.js';
import { openBreakdown } from './breakdown.js';
import { el, table } from './dom.js';
import { initForms } from './forms.js';
import { date, money, percent, period as formatPeriod, quantity, toIsoDate } from './format.js';

const byId = (id) => document.getElementById(id);
const periodForm = byId('period');

let grouping = 'byProductAndMarketplace';
let summary;
let lastRefresh = 0;

const PRODUCT = { title: 'Товар', value: (row) => row.product };
const MARKETPLACE = { title: 'Площадка', value: (row) => row.marketplace };

const GROUP_COLUMNS = {
  byProductAndMarketplace: [PRODUCT, MARKETPLACE],
  byProduct: [PRODUCT],
  byMarketplace: [MARKETPLACE],
};

const metric = (title, value) => ({ title, value, total: value, numeric: true });

const METRIC_COLUMNS = [
  metric('Продано', (row) => quantity(row.qty)),
  metric('Выручка', (row) => money(row.revenue)),
  metric('Себестоимость', (row) => money(row.cogs)),
  metric('Расходы', (row) => money(row.expenses)),
  metric('Прибыль', (row) => el('span', { className: row.profit < 0 ? 'negative' : '' }, money(row.profit))),
  metric('Маржа', (row) => percent(row.margin)),
];

const EXPENSE_COLUMNS = [
  PRODUCT,
  MARKETPLACE,
  metric('Комиссия', (row) => money(row.commission)),
  metric('Логистика', (row) => money(row.logistics)),
  metric('Реклама', (row) => money(row.ads)),
  metric('Всего', (row) => money(row.expenses)),
  metric('От выручки', (row) => percent(row.revenue > 0 ? row.expenses / row.revenue : null)),
];

const STOCK_COLUMNS = [
  PRODUCT,
  { title: 'Остаток', numeric: true, value: (item) => quantity(item.qty) },
  {
    title: 'Партии',
    value: (item) =>
      el('div', {}, ...item.lots.map((lot) => el('div', {}, `${date(lot.date)}: ${lot.qty} × ${money(lot.unitCost)}`))),
  },
  { title: 'Стоимость', numeric: true, value: (item) => money(item.value), total: (stock) => money(stock.totalValue) },
];

const SALE_COLUMNS = [
  { title: 'Дата', value: (sale) => date(sale.date) },
  MARKETPLACE,
  PRODUCT,
  { title: 'Кол-во', numeric: true, value: (sale) => quantity(sale.qty) },
  { title: 'Цена', numeric: true, value: (sale) => money(sale.unitPrice) },
  { title: 'Прибыль', numeric: true, value: (sale) => money(sale.profit) },
];

const PURCHASE_COLUMNS = [
  { title: 'Дата', value: (purchase) => date(purchase.date) },
  PRODUCT,
  { title: 'Кол-во', numeric: true, value: (purchase) => quantity(purchase.qty) },
  { title: 'Цена закупки', numeric: true, value: (purchase) => money(purchase.unitCost) },
];

const currentPeriod = () => Object.fromEntries(new FormData(periodForm));

const showStatus = (message, isError = false) => {
  byId('status').textContent = message;
  byId('status').classList.toggle('error', isError);
};

async function explain(row) {
  const { product, marketplace, productId, marketplaceId } = row;
  const selectedPeriod = currentPeriod();
  try {
    const sales = await get('/sales', { ...selectedPeriod, productId, marketplaceId });
    const scope = [product, marketplace].filter(Boolean).join(', ') || 'Все продажи';
    openBreakdown({ heading: `${scope}: ${formatPeriod(selectedPeriod)}`, metrics: row, sales });
  } catch (error) {
    showStatus(error.message, true);
  }
}

const explainSale = (sale) =>
  openBreakdown({ heading: `Продажа от ${date(sale.date)}`, metrics: sale, sales: [sale] });

function renderKpis({ total }, stock) {
  const card = (label, value, onclick) =>
    el('button', { type: 'button', className: 'kpi', onclick }, label, el('strong', {}, value));

  byId('kpis').replaceChildren(
    card('Выручка', money(total.revenue), () => explain(total)),
    card('Прибыль', money(total.profit), () => explain(total)),
    card('Маржа', percent(total.margin), () => explain(total)),
    card('Расходы', money(total.expenses), () => explain(total)),
    card('Деньги в остатках', money(stock.totalValue), () => byId('stock-title').scrollIntoView({ block: 'center' })),
  );
}

function renderProfit() {
  for (const button of byId('grouping').children) {
    button.ariaPressed = String(button.dataset.group === grouping);
  }
  byId('profit').replaceChildren(
    table({
      columns: [...GROUP_COLUMNS[grouping], ...METRIC_COLUMNS],
      rows: summary[grouping],
      footer: summary.total,
      onSelect: explain,
    }),
  );
}

function renderExpenses({ byProductAndMarketplace, total }) {
  const rows = byProductAndMarketplace.toSorted((a, b) => b.expenses - a.expenses);
  byId('expenses').replaceChildren(table({ columns: EXPENSE_COLUMNS, rows, footer: total, onSelect: explain }));
}

function renderStock(stock, { to }) {
  byId('stock-title').textContent = to ? `Остатки на ${date(to)}` : 'Остатки сейчас';
  byId('stock').replaceChildren(table({ columns: STOCK_COLUMNS, rows: stock.items, footer: stock }));
}

async function refresh(message = '') {
  const refreshId = ++lastRefresh;
  const period = currentPeriod();
  try {
    const [newSummary, stock, sales, purchases] = await Promise.all(
      ['/summary', '/stock', '/sales', '/purchases'].map((path) => get(path, period)),
    );
    // Пока грузился этот период, пользователь мог выбрать другой: устаревший ответ не показываем.
    if (refreshId !== lastRefresh) return;

    summary = newSummary;
    renderKpis(summary, stock);
    renderProfit();
    renderExpenses(summary);
    renderStock(stock, period);
    byId('sales').replaceChildren(table({ columns: SALE_COLUMNS, rows: sales, onSelect: explainSale }));
    byId('purchases').replaceChildren(table({ columns: PURCHASE_COLUMNS, rows: purchases }));
    showStatus(message);
  } catch (error) {
    if (refreshId === lastRefresh) showStatus(error.message, true);
  }
}

function presetPeriod(preset) {
  if (preset === 'all') return { from: '', to: '' };

  const today = new Date();
  const from =
    preset === 'week'
      ? new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6)
      : new Date(today.getFullYear(), today.getMonth(), 1);
  return { from: toIsoDate(from), to: toIsoDate(today) };
}

periodForm.addEventListener('change', () => refresh());

periodForm.addEventListener('click', ({ target }) => {
  if (!target.dataset.preset) return;
  const { from, to } = presetPeriod(target.dataset.preset);
  periodForm.elements.from.value = from;
  periodForm.elements.to.value = to;
  refresh();
});

byId('grouping').addEventListener('click', ({ target }) => {
  if (!target.dataset.group || !summary) return;
  grouping = target.dataset.group;
  renderProfit();
});

for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}

await refresh();
try {
  initForms(await get('/catalog'), () => refresh('Операция добавлена, показатели пересчитаны'));
} catch (error) {
  showStatus(error.message, true);
}

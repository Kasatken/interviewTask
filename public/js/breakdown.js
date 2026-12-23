import { el, table } from './dom.js';
import { date, money, percent, quantity } from './format.js';

const dialog = document.getElementById('breakdown');
const title = document.getElementById('breakdown-title');
const content = document.getElementById('breakdown-content');

const LINE_COLUMNS = [
  { title: 'Показатель', value: (line) => line.label },
  { title: 'Расчёт', value: (line) => line.formula ?? '' },
  { title: 'Сумма', numeric: true, value: (line) => money(line.amount) },
];

function totals({ revenue, cogs, expenses, profit }) {
  const margin = revenue > 0 ? profit / revenue : null;
  return el(
    'p',
    {},
    `Выручка ${money(revenue)} − себестоимость ${money(cogs)} − расходы ${money(expenses)} = `,
    el('strong', {}, `прибыль ${money(profit)}`),
    `, маржа ${percent(margin)}`,
  );
}

function saleDetails(sale) {
  const lines = [
    { label: 'Выручка', formula: `${quantity(sale.qty)} × ${money(sale.unitPrice)}`, amount: sale.revenue },
    ...sale.lots.map((lot) => ({
      label: `Партия от ${date(lot.purchaseDate)}`,
      formula: `${quantity(lot.qty)} × ${money(lot.unitCost)}`,
      amount: -lot.qty * lot.unitCost,
    })),
    { label: 'Комиссия', amount: -sale.commission },
    { label: 'Логистика', amount: -sale.logistics },
    { label: 'Реклама', amount: -sale.ads },
    { label: 'Прибыль', amount: sale.profit },
  ];

  return el(
    'section',
    {},
    el('h3', {}, `${date(sale.date)}, ${sale.marketplace}, ${sale.product}`),
    el('div', { className: 'table-wrap' }, table({ columns: LINE_COLUMNS, rows: lines })),
  );
}

export function openBreakdown({ heading, metrics, sales }) {
  title.textContent = heading;
  content.replaceChildren(totals(metrics), ...sales.map(saleDetails));
  dialog.showModal();
}

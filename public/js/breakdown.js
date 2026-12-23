import { el, table } from './dom.js';
import { date, money, percent, quantity } from './format.js';

const dialog = document.getElementById('breakdown');
const title = document.getElementById('breakdown-title');
const error = document.getElementById('breakdown-error');
const content = document.getElementById('breakdown-content');

const LINE_COLUMNS = [
  { title: 'Показатель', value: (line) => line.label },
  { title: 'Расчёт', value: (line) => line.formula ?? '' },
  { title: 'Сумма', numeric: true, value: (line) => money(line.amount) },
];

function totals({ revenue, cogs, expenses, profit }) {
  const step = (label, value, className = '') =>
    el('div', { className }, el('span', { className: 'muted' }, label), el('strong', {}, value));

  return el(
    'div',
    { className: 'totals' },
    step('Выручка', money(revenue)),
    step('Себестоимость', money(-cogs)),
    step('Расходы', money(-expenses)),
    step('Прибыль', money(profit), 'result'),
    step('Маржа', percent(revenue > 0 ? profit / revenue : null)),
  );
}

function operationDetails(operation, { onReturn, onDelete }) {
  const isReturn = operation.kind === 'return';
  const lines = [
    { label: 'Выручка', formula: `${quantity(operation.qty)} × ${money(operation.unitPrice)}`, amount: operation.revenue },
    ...operation.lots.map((lot) => ({
      label: isReturn ? `Вернулось в партию от ${date(lot.date)}` : `Партия от ${date(lot.date)}`,
      formula: `${quantity(Math.abs(lot.qty))} × ${money(lot.unitCost)}`,
      amount: -lot.qty * lot.unitCost,
    })),
    { label: isReturn ? 'Комиссия возвращена' : 'Комиссия', amount: -operation.commission },
    { label: isReturn ? 'Обратная логистика' : 'Логистика', amount: -operation.logistics },
    { label: 'Реклама', amount: -operation.ads },
    { label: 'Прибыль', amount: operation.profit },
  ];

  const action = (label, run) => el('button', { type: 'button', className: 'link', onclick: () => run(operation) }, label);
  const name = isReturn ? 'Возврат' : 'Продажа';

  return el(
    'section',
    {},
    el(
      'div',
      { className: 'section-head' },
      el('h3', {}, `${name} ${date(operation.date)}, ${operation.marketplace}, ${operation.product}`),
      el('div', { className: 'actions' }, ...(isReturn ? [] : [action('Оформить возврат', onReturn)]), action('Удалить', onDelete)),
    ),
    el('div', { className: 'table-wrap' }, table({ columns: LINE_COLUMNS, rows: lines })),
  );
}

export function openBreakdown({ heading, metrics, operations, total = operations.length, ...actions }) {
  title.textContent = heading;
  error.textContent = '';
  content.replaceChildren(totals(metrics), ...operations.map((operation) => operationDetails(operation, actions)));
  if (total > operations.length) {
    content.append(el('p', { className: 'muted' }, `Показаны последние ${operations.length} операций из ${total}.`));
  }
  dialog.showModal();
}

export const closeBreakdown = () => dialog.close();

export const showBreakdownError = (message) => {
  error.textContent = message;
};

import { get, post, remove } from './api.js';
import { closeBreakdown, openBreakdown, showBreakdownError } from './breakdown.js';
import { el, setPressed } from './dom.js';
import { fillCatalog, initForms, openReturnForm } from './forms.js';
import { date, period as formatPeriod, toIsoDate } from './format.js';
import { renderExpenses, renderKpis, renderOperations, renderProfit, renderPurchases, renderStock } from './views.js';

const byId = (id) => document.getElementById(id);
const periodForm = byId('period');

const state = { grouping: 'byProductAndMarketplace', summary: null, refreshId: 0 };

const currentPeriod = () => Object.fromEntries(new FormData(periodForm));

function showToast(...lines) {
  byId('toast-content').replaceChildren(...lines);
  byId('toast').hidden = lines.length === 0;
}

const line = (text) => el('p', {}, text);
const errorLine = (text) => el('p', { className: 'error' }, text);

async function refresh(...messages) {
  const refreshId = ++state.refreshId;
  const period = currentPeriod();
  try {
    const [summary, stock, operations, purchases, catalog] = await Promise.all(
      ['/summary', '/stock', '/operations', '/purchases', '/catalog'].map((path) => get(path, period)),
    );
    // Пока грузился этот период, пользователь мог выбрать другой: устаревший ответ не показываем.
    if (refreshId !== state.refreshId) return;

    state.summary = summary;
    renderKpis(summary, stock, explain);
    renderProfit(summary, state.grouping, explain);
    renderExpenses(summary, explain);
    renderStock(stock, period);
    renderOperations(operations, explainOperation);
    renderPurchases(purchases, deletePurchase);
    fillCatalog(catalog);
    showToast(...messages);
  } catch (error) {
    if (refreshId === state.refreshId) showToast(errorLine(error.message));
  }
}

const breakdownActions = {
  onReturn(sale) {
    closeBreakdown();
    openReturnForm(sale);
  },
  async onDelete(operation) {
    const [name, path] = operation.kind === 'return' ? ['возврат', '/returns'] : ['продажу', '/sales'];
    if (!confirm(`Удалить ${name} от ${date(operation.date)}? Отменить это нельзя.`)) return;
    try {
      await remove(`${path}/${operation.id}`);
      closeBreakdown();
      refresh(line('Операция удалена, показатели пересчитаны.'));
    } catch (error) {
      showBreakdownError(error.message);
    }
  },
};

async function explain(row) {
  const { product, marketplace, productId, marketplaceId } = row;
  const period = currentPeriod();
  try {
    const { items, total } = await get('/operations', { ...period, productId, marketplaceId });
    const scope = [product, marketplace].filter(Boolean).join(', ') || 'Все операции';
    const heading = `${scope}: ${formatPeriod(period)}`;
    openBreakdown({ heading, metrics: row, operations: items, total, ...breakdownActions });
  } catch (error) {
    showToast(errorLine(error.message));
  }
}

const explainOperation = (operation) =>
  openBreakdown({ heading: 'Из чего сложилась прибыль', metrics: operation, operations: [operation], ...breakdownActions });

async function deletePurchase(purchase) {
  if (!confirm(`Удалить поступление от ${date(purchase.date)}? Отменить это нельзя.`)) return;
  try {
    await remove(`/purchases/${purchase.id}`);
    refresh(line('Поступление удалено, показатели пересчитаны.'));
  } catch (error) {
    showToast(errorLine(error.message));
  }
}

async function importOperations({ currentTarget: button }) {
  button.disabled = true;
  try {
    const reports = await post('/import');
    refresh(
      ...reports.flatMap(({ marketplace, added, updated, unchanged, issues }) => [
        line(`${marketplace}: добавлено ${added}, изменено ${updated}, без изменений ${unchanged}.`),
        ...issues.map(errorLine),
      ]),
    );
  } catch (error) {
    showToast(errorLine(error.message));
  } finally {
    button.disabled = false;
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

function selectPreset(preset) {
  const { from, to } = presetPeriod(preset);
  periodForm.elements.from.value = from;
  periodForm.elements.to.value = to;
  setPressed(byId('presets'), preset);
  refresh();
}

periodForm.addEventListener('change', () => {
  setPressed(byId('presets'), null);
  refresh();
});

byId('presets').addEventListener('click', ({ target }) => {
  if (target.dataset.key) selectPreset(target.dataset.key);
});

byId('grouping').addEventListener('click', ({ target }) => {
  if (!target.dataset.key || !state.summary) return;
  state.grouping = target.dataset.key;
  setPressed(byId('grouping'), state.grouping);
  renderProfit(state.summary, state.grouping, explain);
});

byId('import').addEventListener('click', importOperations);
byId('toast-close').addEventListener('click', () => showToast());

for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}

initForms(() => refresh(line('Сохранено, показатели пересчитаны.')));
setPressed(byId('grouping'), state.grouping);
selectPreset('all');

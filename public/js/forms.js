import { post } from './api.js';
import { el } from './dom.js';
import { date, quantity, toIsoDate, toKopecks } from './format.js';

const EXTERNAL_ID_PREFIX = 'externalId-';

const readProduct = ({ sku, name, ...fields }) => ({
  sku,
  name,
  externalIds: Object.entries(fields)
    .filter(([, externalId]) => externalId.trim())
    .map(([field, externalId]) => ({ marketplaceId: Number(field.replace(EXTERNAL_ID_PREFIX, '')), externalId })),
});

const readPurchase = (fields) => ({
  productId: Number(fields.productId),
  date: fields.date,
  qty: Number(fields.qty),
  unitCost: toKopecks(fields.unitCost),
});

const readSale = (fields) => ({
  productId: Number(fields.productId),
  marketplaceId: Number(fields.marketplaceId),
  date: fields.date,
  qty: Number(fields.qty),
  unitPrice: toKopecks(fields.unitPrice),
  expenses: {
    commission: toKopecks(fields.commission),
    logistics: toKopecks(fields.logistics),
    ads: toKopecks(fields.ads),
  },
});

const readReturn = (fields) => ({
  saleId: Number(fields.saleId),
  date: fields.date,
  qty: Number(fields.qty),
  commissionRefund: toKopecks(fields.commissionRefund),
  logistics: toKopecks(fields.logistics),
});

const READERS = { '/products': readProduct, '/purchases': readPurchase, '/sales': readSale, '/returns': readReturn };

function openForm(dialog) {
  const form = dialog.querySelector('form');
  form.reset();
  form.querySelector('.error').textContent = '';

  if (form.elements.date) {
    const today = toIsoDate(new Date());
    form.elements.date.max = today;
    form.elements.date.value = today;
  }
  dialog.showModal();
  return form;
}

export function openReturnForm(sale) {
  const { elements } = openForm(document.getElementById('return-dialog'));
  elements.saleId.value = sale.id;
  elements.date.min = sale.date;
  elements.qty.max = sale.qty;
  document.getElementById('return-sale').textContent =
    `Продажа ${date(sale.date)}, ${sale.marketplace}, ${sale.product}, ${quantity(sale.qty)}`;
}

export function fillCatalog(catalog) {
  for (const select of document.querySelectorAll('[data-catalog]')) {
    select.replaceChildren(...catalog[select.dataset.catalog].map(({ id, name }) => el('option', { value: id }, name)));
  }
  document
    .getElementById('external-ids')
    .replaceChildren(
      ...catalog.marketplaces.map(({ id, name }) =>
        el('label', {}, name, el('input', { name: EXTERNAL_ID_PREFIX + id, maxLength: 64 })),
      ),
    );
}

function initForm(form, onSaved) {
  const error = form.querySelector('.error');
  const submit = form.querySelector('[type=submit]');
  const { endpoint } = form.dataset;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    error.textContent = '';
    submit.disabled = true;
    try {
      await post(endpoint, READERS[endpoint](Object.fromEntries(new FormData(form))));
      form.closest('dialog').close();
      onSaved();
    } catch (cause) {
      error.textContent = cause.message;
    } finally {
      submit.disabled = false;
    }
  });
}

export function initForms(onSaved) {
  for (const form of document.querySelectorAll('[data-endpoint]')) initForm(form, onSaved);
  for (const button of document.querySelectorAll('[data-open]')) {
    button.addEventListener('click', () => openForm(document.getElementById(button.dataset.open)));
  }
}

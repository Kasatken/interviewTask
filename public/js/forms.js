import { post } from './api.js';
import { el } from './dom.js';
import { toIsoDate, toKopecks } from './format.js';

const readPurchase = (data) => ({
  productId: Number(data.productId),
  date: data.date,
  qty: Number(data.qty),
  unitCost: toKopecks(data.unitCost),
});

const readSale = (data) => ({
  productId: Number(data.productId),
  marketplaceId: Number(data.marketplaceId),
  date: data.date,
  qty: Number(data.qty),
  unitPrice: toKopecks(data.unitPrice),
  expenses: {
    commission: toKopecks(data.commission),
    logistics: toKopecks(data.logistics),
    ads: toKopecks(data.ads),
  },
});

const READERS = { '/purchases': readPurchase, '/sales': readSale };

function initForm(form, onSaved) {
  const dialog = form.closest('dialog');
  const error = form.querySelector('.error');
  const submit = form.querySelector('[type=submit]');
  const { endpoint } = form.dataset;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    error.textContent = '';
    submit.disabled = true;
    try {
      await post(endpoint, READERS[endpoint](Object.fromEntries(new FormData(form))));
      dialog.close();
      onSaved();
    } catch (cause) {
      error.textContent = cause.message;
    } finally {
      submit.disabled = false;
    }
  });
}

function openForm(dialog) {
  const form = dialog.querySelector('form');
  const today = toIsoDate(new Date());

  form.reset();
  form.querySelector('.error').textContent = '';
  form.elements.date.max = today;
  form.elements.date.value = today;
  dialog.showModal();
}

export function initForms(catalog, onSaved) {
  for (const select of document.querySelectorAll('[data-catalog]')) {
    select.replaceChildren(...catalog[select.dataset.catalog].map(({ id, name }) => el('option', { value: id }, name)));
  }
  for (const form of document.querySelectorAll('[data-endpoint]')) initForm(form, onSaved);
  for (const button of document.querySelectorAll('[data-open]')) {
    button.addEventListener('click', () => openForm(document.getElementById(button.dataset.open)));
  }
}

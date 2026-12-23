const moneyFormat = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  trailingZeroDisplay: 'stripIfInteger',
});
const percentFormat = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const quantityFormat = new Intl.NumberFormat('ru-RU');
const isoDateFormat = new Intl.DateTimeFormat('sv-SE');

export const money = (kopecks) => moneyFormat.format(kopecks / 100);
export const percent = (ratio) => (ratio === null ? 'н/д' : percentFormat.format(ratio));
export const quantity = (value) => `${quantityFormat.format(value)} шт`;
export const date = (iso) => iso.split('-').reverse().join('.');
export const toKopecks = (rubles) => Math.round(Number(rubles) * 100);
export const toIsoDate = (value) => isoDateFormat.format(value);

export function period({ from, to }) {
  if (from && to) return `с ${date(from)} по ${date(to)}`;
  if (from) return `с ${date(from)}`;
  if (to) return `по ${date(to)}`;
  return 'за всё время';
}

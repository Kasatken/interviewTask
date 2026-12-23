export class NotFoundError extends Error {}

export class InsufficientStockError extends Error {
  constructor(date: string, missing: number) {
    super(
      `На ${date.split('-').reverse().join('.')} не хватает ${missing} шт. товара на складе. ` +
        'Проверьте дату и количество или сначала добавьте поступление.',
    );
  }
}

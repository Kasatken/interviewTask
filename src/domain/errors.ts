export class NotFoundError extends Error {}

export class ConflictError extends Error {}

export class InsufficientStockError extends ConflictError {
  constructor(date: string, missing: number) {
    const day = date.split('-').reverse().join('.');
    super(`На ${day} не хватает ${missing} шт. товара. Проверьте даты и количество в поступлениях.`);
  }
}

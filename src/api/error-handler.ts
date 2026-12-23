import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { InsufficientStockError, NotFoundError } from '../domain/errors';

const isClientError = (error: unknown): error is Error & { status: number } =>
  error instanceof Error && 'status' in error && Number(error.status) >= 400 && Number(error.status) < 500;

function toResponse(error: unknown) {
  if (error instanceof ZodError) {
    const message = error.issues.map(({ path, message }) => [...path, message].join(': ')).join('; ');
    return { status: 400, message };
  }
  if (error instanceof NotFoundError) return { status: 404, message: error.message };
  if (error instanceof InsufficientStockError) return { status: 409, message: error.message };
  if (isClientError(error)) return { status: error.status, message: 'Некорректный запрос' };
  return null;
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const response = toResponse(error);
  if (!response) console.error(error);

  const { status, message } = response ?? { status: 500, message: 'Внутренняя ошибка сервера' };
  res.status(status).json({ error: message });
};

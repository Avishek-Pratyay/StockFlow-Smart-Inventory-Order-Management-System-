/** Input validation. Every function returns cleaned values or throws AppError. */
import { AppError } from './utils.js';

export const MAX_QUANTITY = 1_000_000;
export const MAX_PRICE = 1_000_000;

const text = (value) => String(value ?? '').trim();

/** Accepts only whole numbers within range. Empty strings are rejected (Number('') is 0). */
export function parseWholeNumber(value, { min = 0, max = MAX_QUANTITY } = {}) {
  const raw = text(value);
  const number = Number(raw);
  if (raw === '' || !Number.isInteger(number) || number < min || number > max) return null;
  return number;
}

export function validateProduct(input, existingProducts, currentId = null) {
  const errors = {};
  const name = text(input.name);
  const sku = text(input.sku).toUpperCase();
  const category = text(input.category);
  const priceText = text(input.price);
  const price = Number(priceText);
  const stock = parseWholeNumber(input.stock);
  const lowStockThreshold = parseWholeNumber(input.lowStockThreshold);

  if (name.length < 2 || name.length > 80) errors.name = 'Name must be 2–80 characters.';
  if (!/^[A-Z0-9][A-Z0-9_-]{1,29}$/.test(sku)) {
    errors.sku = 'SKU must be 2–30 letters, numbers, "-" or "_".';
  } else if (existingProducts.some((p) => p.sku === sku && p.id !== currentId)) {
    errors.sku = `SKU ${sku} is already used by another product.`;
  }
  if (category.length < 2 || category.length > 40) errors.category = 'Category must be 2–40 characters.';
  if (!/^\d+(\.\d{1,2})?$/.test(priceText) || price <= 0 || price > MAX_PRICE) {
    errors.price = 'Price must be above 0 with at most 2 decimal places.';
  }
  if (stock === null) errors.stock = 'Stock must be a whole number, 0 or more.';
  if (lowStockThreshold === null) errors.lowStockThreshold = 'Threshold must be a whole number, 0 or more.';

  if (Object.keys(errors).length) {
    throw new AppError(Object.values(errors)[0], errors);
  }
  return { name, sku, category, price, stock, lowStockThreshold };
}

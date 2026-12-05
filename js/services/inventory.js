/** Inventory management. */
import { AppError } from '../core/utils.js';
import { MAX_QUANTITY, parseWholeNumber } from '../core/validation.js';
import { ACTIVITY_TYPES, logActivity, moveStock } from './activity.js';
import { findProduct } from './products.js';

export function stockStatus(product) {
  if (product.stock === 0) return 'out';
  if (product.stock <= product.lowStockThreshold) return 'low';
  return 'ok';
}

/** @param {'increase'|'decrease'} direction */
export function adjustStock(store, productId, { direction, quantity, reason }, at = new Date()) {
  return store.transaction((state) => {
    const product = findProduct(state, productId);
    const amount = parseWholeNumber(quantity, { min: 1 });
    if (amount === null) {
      throw new AppError('Quantity must be a whole number of at least 1.', { quantity: 'Enter 1 or more.' });
    }
    if (direction !== 'increase' && direction !== 'decrease') {
      throw new AppError('Choose whether to increase or decrease stock.');
    }
    const change = direction === 'increase' ? amount : -amount;
    if (product.stock + change < 0) {
      const message = `Only ${product.stock} in stock. Stock cannot become negative.`;
      throw new AppError(message, { quantity: message });
    }
    if (product.stock + change > MAX_QUANTITY) {
      throw new AppError(`Stock cannot exceed ${MAX_QUANTITY}.`);
    }
    const note = String(reason ?? '').trim() || 'Manual adjustment';
    moveStock(state, product, change, note, at);
    logActivity(state, ACTIVITY_TYPES.INVENTORY,
      `Stock of "${product.name}" ${direction}d by ${amount} to ${product.stock} (${note})`, at);
    return product;
  });
}

export function setThreshold(store, productId, value, at = new Date()) {
  return store.transaction((state) => {
    const product = findProduct(state, productId);
    const threshold = parseWholeNumber(value);
    if (threshold === null) {
      throw new AppError('Threshold must be a whole number, 0 or more.', { threshold: 'Enter 0 or more.' });
    }
    if (threshold === product.lowStockThreshold) return product;
    logActivity(state, ACTIVITY_TYPES.INVENTORY,
      `Low-stock threshold of "${product.name}" changed from ${product.lowStockThreshold} to ${threshold}`, at);
    product.lowStockThreshold = threshold;
    return product;
  });
}

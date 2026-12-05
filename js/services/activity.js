/** Activity log and stock movement history. Both are appended inside a store transaction. */
import { uid } from '../core/utils.js';

export const ACTIVITY_TYPES = {
  PRODUCT: 'product',
  INVENTORY: 'inventory',
  ORDER: 'order',
  STATUS: 'status',
  CANCEL: 'cancel',
};

export function logActivity(state, type, description, at = new Date()) {
  state.activities.unshift({ id: uid('act'), type, description, timestamp: at.toISOString() });
}

/** The single place where product stock changes. Guarantees it never goes negative. */
export function moveStock(state, product, change, reason, at = new Date()) {
  const next = product.stock + change;
  if (next < 0) {
    throw new Error(`Stock for ${product.name} cannot become negative.`);
  }
  product.stock = next;
  state.movements.unshift({
    id: uid('mov'),
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    change,
    stockAfter: next,
    reason,
    timestamp: at.toISOString(),
  });
}

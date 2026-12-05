/** Order management and its business rules. */
import { AppError, fromCents, toCents, uid } from '../core/utils.js';
import { parseWholeNumber } from '../core/validation.js';
import { ACTIVITY_TYPES, logActivity, moveStock } from './activity.js';

export const STATUSES = ['Pending', 'Processing', 'Completed', 'Cancelled'];

/** Allowed next statuses. Completed and Cancelled are final. */
const TRANSITIONS = {
  Pending: ['Processing', 'Completed', 'Cancelled'],
  Processing: ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};

export const nextStatuses = (status) => TRANSITIONS[status] ?? [];

/** Combine repeated lines so stock is checked against the total quantity per product. */
function mergeLines(lines) {
  const totals = new Map();
  for (const line of lines) {
    const quantity = parseWholeNumber(line.quantity, { min: 1 });
    if (!line.productId) throw new AppError('Choose a product on every line.');
    if (quantity === null) throw new AppError('Every quantity must be a whole number of at least 1.');
    totals.set(line.productId, (totals.get(line.productId) ?? 0) + quantity);
  }
  return totals;
}

export function createOrder(store, { customerName, customerEmail, items }, at = new Date()) {
  return store.transaction((state) => {
    const name = String(customerName ?? '').trim();
    const email = String(customerEmail ?? '').trim();
    if (name.length < 2 || name.length > 80) {
      throw new AppError('Customer name must be 2–80 characters.', { customerName: 'Enter 2–80 characters.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new AppError('Enter a valid customer email.', { customerEmail: 'Enter a valid email.' });
    }
    if (!items?.length) throw new AppError('Add at least one product to the order.');

    // Check every line BEFORE changing any stock.
    const lines = [...mergeLines(items)].map(([productId, quantity]) => {
      const product = state.products.find((p) => p.id === productId);
      if (!product) throw new AppError('A selected product no longer exists.');
      if (quantity > product.stock) {
        throw new AppError(`Not enough stock for "${product.name}": requested ${quantity}, available ${product.stock}.`);
      }
      return { product, quantity };
    });

    const number = `ORD-${state.nextOrderNumber}`;
    state.nextOrderNumber += 1;

    let totalCents = 0;
    const orderItems = lines.map(({ product, quantity }) => {
      moveStock(state, product, -quantity, `Order ${number}`, at);
      totalCents += toCents(product.price) * quantity;
      // Name and price are copied so later product edits do not rewrite past orders.
      return { productId: product.id, name: product.name, sku: product.sku, price: product.price, quantity };
    });

    const order = {
      id: uid('ord'),
      number,
      customerName: name,
      customerEmail: email,
      items: orderItems,
      total: fromCents(totalCents),
      status: 'Pending',
      createdAt: at.toISOString(),
      history: [{ status: 'Pending', timestamp: at.toISOString() }],
    };
    state.orders.unshift(order);
    logActivity(state, ACTIVITY_TYPES.ORDER, `Order ${number} created for ${name}`, at);
    return order;
  });
}

export function updateOrderStatus(store, orderId, status, at = new Date()) {
  return store.transaction((state) => {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) throw new AppError('That order no longer exists.');
    if (order.status === 'Cancelled') {
      throw new AppError(`Order ${order.number} is already cancelled. Stock was restored once and will not be restored again.`);
    }
    if (!nextStatuses(order.status).includes(status)) {
      throw new AppError(`Order ${order.number} cannot move from ${order.status} to ${status}.`);
    }

    const previous = order.status;
    order.status = status;
    order.history.push({ status, timestamp: at.toISOString() });

    if (status === 'Cancelled') {
      for (const item of order.items) {
        const product = state.products.find((p) => p.id === item.productId);
        if (product) moveStock(state, product, item.quantity, `Cancelled ${order.number}`, at);
      }
      logActivity(state, ACTIVITY_TYPES.CANCEL, `Order ${order.number} cancelled and stock restored`, at);
    } else {
      logActivity(state, ACTIVITY_TYPES.STATUS,
        `Order ${order.number} status changed from ${previous} to ${status}`, at);
    }
    return order;
  });
}

export const cancelOrder = (store, orderId, at) => updateOrderStatus(store, orderId, 'Cancelled', at);

/** Search by order number, customer or product; filter by status. Newest first. */
export function queryOrders(orders, { search = '', status = '' } = {}) {
  const term = search.trim().toLowerCase();
  return orders
    .filter((o) => !status || o.status === status)
    .filter((o) => !term || [o.number, o.customerName, o.customerEmail, ...o.items.map((i) => i.name)]
      .some((value) => value.toLowerCase().includes(term)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Product management. */
import { AppError, uid } from '../core/utils.js';
import { validateProduct } from '../core/validation.js';
import { ACTIVITY_TYPES, logActivity, moveStock } from './activity.js';

export const isOpenOrder = (order) => order.status === 'Pending' || order.status === 'Processing';

export function findProduct(state, id) {
  const product = state.products.find((p) => p.id === id);
  if (!product) throw new AppError('That product no longer exists.');
  return product;
}

/** Adds a product to a draft state (shared by the form and CSV import). */
export function insertProduct(state, input, at = new Date()) {
  const { stock, ...fields } = validateProduct(input, state.products);
  const product = { id: uid('prd'), ...fields, stock: 0, createdAt: at.toISOString() };
  state.products.push(product);
  if (stock > 0) moveStock(state, product, stock, 'Initial stock', at);
  logActivity(state, ACTIVITY_TYPES.PRODUCT,
    `Created product "${product.name}" (${product.sku}) with ${stock} in stock`, at);
  return product;
}

export const createProduct = (store, input, at) =>
  store.transaction((state) => insertProduct(state, input, at));

/**
 * @param {number} [options.shownStock] stock value the edit form was opened with. It stops a
 *   stale form from overwriting changes made meanwhile (for example an order in another tab).
 */
export function updateProduct(store, id, input, { shownStock, at = new Date() } = {}) {
  return store.transaction((state) => {
    const product = findProduct(state, id);
    const { stock, ...fields } = validateProduct(input, state.products, id);

    const changed = Object.keys(fields).filter((key) => product[key] !== fields[key]);
    Object.assign(product, fields);
    const stockUntouched = shownStock !== undefined && stock === shownStock;
    if (!stockUntouched && shownStock !== undefined && product.stock !== shownStock) {
      throw new AppError(`Stock changed to ${product.stock} while you were editing. Reopen the form and try again.`);
    }
    const stockChange = stockUntouched ? 0 : stock - product.stock;
    if (stockChange !== 0) {
      moveStock(state, product, stockChange, 'Edited in product form', at);
      changed.push('stock');
    }
    if (changed.length) {
      logActivity(state, ACTIVITY_TYPES.PRODUCT,
        `Updated product "${product.name}" (${changed.join(', ')})`, at);
    }
    return product;
  });
}

/** Deletion is blocked while open orders exist, otherwise cancelling them could not restore stock. */
export function deleteProduct(store, id, at = new Date()) {
  return store.transaction((state) => {
    const product = findProduct(state, id);
    const open = state.orders.filter(
      (o) => isOpenOrder(o) && o.items.some((item) => item.productId === id),
    );
    if (open.length) {
      const numbers = open.map((o) => o.number).join(', ');
      throw new AppError(`Cannot delete "${product.name}": it is in open order(s) ${numbers}. Complete or cancel them first.`);
    }
    state.products = state.products.filter((p) => p.id !== id);
    logActivity(state, ACTIVITY_TYPES.PRODUCT, `Deleted product "${product.name}" (${product.sku})`, at);
  });
}

export const listCategories = (products) =>
  [...new Set(products.map((p) => p.category))].sort((a, b) => a.localeCompare(b));

const SORTERS = {
  'name-asc': (a, b) => a.name.localeCompare(b.name),
  'price-asc': (a, b) => a.price - b.price,
  'price-desc': (a, b) => b.price - a.price,
  'stock-asc': (a, b) => a.stock - b.stock,
  'stock-desc': (a, b) => b.stock - a.stock,
};

/** Search (name or SKU) + category filter + sort. Does not modify the input array. */
export function queryProducts(products, { search = '', category = '', sort = 'name-asc' } = {}) {
  const term = search.trim().toLowerCase();
  return products
    .filter((p) => !category || p.category === category)
    .filter((p) => !term || p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term))
    .sort(SORTERS[sort] ?? SORTERS['name-asc']);
}

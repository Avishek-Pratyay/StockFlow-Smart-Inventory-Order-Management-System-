import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, STORAGE_KEY } from '../js/core/store.js';
import { createProduct, updateProduct, deleteProduct, queryProducts } from '../js/services/products.js';
import { adjustStock, setThreshold, stockStatus } from '../js/services/inventory.js';
import { createOrder, cancelOrder, updateOrderStatus, queryOrders } from '../js/services/orders.js';
import { dashboardStats, stockAlerts } from '../js/services/analytics.js';
import { toCsv, parseCsv, importProducts, REPORTS } from '../js/services/csv.js';
import { seedDemoData } from '../js/services/seed.js';

function memoryStorage() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
}

const input = (over = {}) => ({
  name: 'Widget', sku: 'WID-1', category: 'Tools', price: '10', stock: '5', lowStockThreshold: '2', ...over,
});

function setup(over) {
  const storage = memoryStorage();
  const store = createStore(storage);
  const product = createProduct(store, input(over));
  const stock = (id = product.id) => store.read().products.find((p) => p.id === id).stock;
  const order = (quantity, productId = product.id) => createOrder(store, {
    customerName: 'Test Buyer', customerEmail: 'buyer@example.com', items: [{ productId, quantity }],
  });
  return { storage, store, product, stock, order };
}

test('product validation rejects bad values', () => {
  const { store } = setup();
  for (const bad of [{ name: '' }, { sku: 'a b' }, { category: '' }, { price: '0' }, { price: '-1' },
    { price: '1.999' }, { price: '' }, { stock: '-1' }, { stock: '1.5' }, { stock: '' },
    { lowStockThreshold: '-2' }]) {
    assert.throws(() => createProduct(store, input({ sku: 'NEW-1', ...bad })), undefined, JSON.stringify(bad));
  }
  assert.equal(store.read().products.length, 1);
});

test('SKU is unique regardless of letter case; IDs are unique', () => {
  const { store, product } = setup();
  assert.throws(() => createProduct(store, input({ sku: 'wid-1' })), /already used/);
  const other = createProduct(store, input({ sku: 'WID-2' }));
  assert.notEqual(other.id, product.id);
});

test('search, category filter and sorting', () => {
  const { store } = setup();
  createProduct(store, input({ name: 'Apple', sku: 'FRU-1', category: 'Food', price: '2', stock: '50' }));
  const { products } = store.read();
  assert.deepEqual(queryProducts(products, { search: 'fru' }).map((p) => p.name), ['Apple']);
  assert.deepEqual(queryProducts(products, { category: 'Tools' }).map((p) => p.name), ['Widget']);
  assert.deepEqual(queryProducts(products, { sort: 'price-asc' }).map((p) => p.price), [2, 10]);
  assert.deepEqual(queryProducts(products, { sort: 'stock-desc' }).map((p) => p.stock), [50, 5]);
});

test('stock can never become negative', () => {
  const { store, product, stock } = setup();
  assert.throws(() => adjustStock(store, product.id, { direction: 'decrease', quantity: 6 }), /negative/);
  assert.throws(() => adjustStock(store, product.id, { direction: 'increase', quantity: -3 }));
  assert.equal(stock(), 5);
  adjustStock(store, product.id, { direction: 'decrease', quantity: 5 });
  assert.equal(stock(), 0);
  assert.equal(stockStatus(store.read().products[0]), 'out');
});

test('adjustments are recorded in history and log; thresholds change status', () => {
  const { store, product } = setup();
  adjustStock(store, product.id, { direction: 'increase', quantity: 3, reason: 'Restock' });
  setThreshold(store, product.id, 8);
  const state = store.read();
  assert.equal(state.movements[0].change, 3);
  assert.equal(state.movements[0].stockAfter, 8);
  assert.equal(state.movements[0].reason, 'Restock');
  assert.equal(stockStatus(state.products[0]), 'low');
  assert.match(state.activities[0].description, /threshold/);
  assert.ok(state.activities.every((a) => a.description && a.timestamp));
});

test('rule 1: creating an order reduces stock', () => {
  const { stock, order } = setup();
  assert.equal(order(3).total, 30);
  assert.equal(stock(), 2);
});

test('rule 2: no order without sufficient stock, and nothing changes', () => {
  const { storage, store, product, order } = setup();
  const second = createProduct(store, input({ sku: 'WID-2', stock: '1' }));
  const before = storage.getItem(STORAGE_KEY);
  assert.throws(() => order(6), /Not enough stock/);
  assert.throws(() => createOrder(store, {
    customerName: 'Test Buyer', customerEmail: 'b@example.com',
    items: [{ productId: product.id, quantity: 1 }, { productId: second.id, quantity: 2 }],
  }), /Not enough stock/);
  assert.equal(storage.getItem(STORAGE_KEY), before);
});

test('rule 2: repeated lines of one product are added together', () => {
  const { store, product, stock } = setup();
  assert.throws(() => createOrder(store, {
    customerName: 'Test Buyer', customerEmail: 'b@example.com',
    items: [{ productId: product.id, quantity: 3 }, { productId: product.id, quantity: 3 }],
  }), /requested 6/);
  assert.equal(stock(), 5);
});

test('rules 3 and 4: cancelling restores stock exactly once', () => {
  const { store, stock, order } = setup();
  const { id } = order(4);
  cancelOrder(store, id);
  assert.equal(stock(), 5);
  assert.throws(() => cancelOrder(store, id), /already cancelled/);
  assert.throws(() => updateOrderStatus(store, id, 'Pending'));
  assert.equal(stock(), 5);
});

test('rule 5: a completed order cannot return to Pending or be cancelled', () => {
  const { store, stock, order } = setup();
  const { id } = order(2);
  updateOrderStatus(store, id, 'Completed');
  assert.throws(() => updateOrderStatus(store, id, 'Pending'), /cannot move/);
  assert.throws(() => cancelOrder(store, id), /cannot move/);
  assert.equal(stock(), 3);
});

test('order search and status filter', () => {
  const { store, order } = setup();
  const first = order(1);
  order(1);
  cancelOrder(store, first.id);
  const { orders } = store.read();
  assert.equal(queryOrders(orders, { status: 'Cancelled' }).length, 1);
  assert.equal(queryOrders(orders, { search: first.number.toLowerCase() }).length, 1);
  assert.equal(queryOrders(orders, { search: 'widget' }).length, 2);
});

test('product with an open order cannot be deleted; closed orders keep their details', () => {
  const { store, product, order } = setup();
  const { id } = order(1);
  assert.throws(() => deleteProduct(store, product.id), /open order/);
  updateOrderStatus(store, id, 'Completed');
  updateProduct(store, product.id, input({ price: '99', stock: '4' }));
  deleteProduct(store, product.id);
  assert.equal(store.read().orders[0].items[0].price, 10);
});

test('dashboard figures are derived from data and ignore cancelled sales', () => {
  const { store, order } = setup({ price: '0.10' });
  order(1);
  order(2);
  cancelOrder(store, order(1).id);
  const stats = dashboardStats(store.read());
  assert.equal(stats.totalOrders, 3);
  assert.equal(stats.totalRevenue, 0.3);
  assert.equal(stats.topSelling[0].units, 3);
  assert.equal(stats.lowStock.length, 1);
  assert.equal(stockAlerts(store.read()).length, 1);
});

test('corrupted storage is reported and not overwritten', () => {
  const storage = memoryStorage();
  storage.setItem(STORAGE_KEY, '{oops');
  const store = createStore(storage);
  assert.throws(() => createProduct(store, input()), /corrupted/);
  assert.equal(storage.getItem(STORAGE_KEY), '{oops');
});

test('CSV round trip keeps commas, quotes and formula-like text safe', () => {
  const rows = [['a', 'b'], ['x,y', 'say "hi"'], ['=SUM(A1)', 'line\nbreak']];
  const parsed = parseCsv(toCsv(rows));
  assert.deepEqual(parsed[1], rows[1]);
  assert.equal(parsed[2][0], "'=SUM(A1)");
  assert.equal(parsed[2][1], 'line\nbreak');
});

test('CSV import adds valid rows and reports invalid ones', () => {
  const { store } = setup();
  const result = importProducts(store,
    'name,sku,category,price,stock,lowStockThreshold\nGood,G-1,Tools,5,3,1\nDup,WID-1,Tools,5,3,1\nBad,B-1,Tools,-5,3,1\n');
  assert.equal(result.imported, 1);
  assert.equal(result.errors.length, 2);
  assert.match(result.errors[0], /^Row 3/);
  assert.throws(() => importProducts(store, 'name,sku\nx,y'), /Missing column/);
});

test('exported products can be imported again', () => {
  const { store } = setup({ name: '-Dash name' });
  const target = createStore(memoryStorage());
  assert.equal(importProducts(target, toCsv(REPORTS.products(store.read()))).imported, 1);
  assert.equal(target.read().products[0].name, '-Dash name');
});

test('demo data seeds consistently', () => {
  const store = createStore(memoryStorage());
  seedDemoData(store);
  const state = store.read();
  assert.equal(state.products.length, 10);
  assert.equal(state.orders.length, 7);
  assert.ok(state.products.every((p) => p.stock >= 0));
  for (const p of state.products) {
    const sum = state.movements.filter((m) => m.productId === p.id).reduce((s, m) => s + m.change, 0);
    assert.equal(sum, p.stock);
  }
});

test('editing a product does not overwrite stock changed after the form was opened', () => {
  const { store, product, stock, order } = setup();
  order(2); // happens elsewhere while the edit form still shows 5
  updateProduct(store, product.id, input({ name: 'Renamed' }), { shownStock: 5 });
  assert.equal(stock(), 3);
  assert.throws(() => updateProduct(store, product.id, input({ stock: '9' }), { shownStock: 5 }), /changed to 3/);
  assert.equal(stock(), 3);
});

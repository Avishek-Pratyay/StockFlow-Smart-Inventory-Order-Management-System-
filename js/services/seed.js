/** Fictional demo data, created through the real services so history and stock stay consistent. */
import { emptyState } from '../core/store.js';
import { createProduct } from './products.js';
import { createOrder, updateOrderStatus } from './orders.js';

const PRODUCTS = [
  ['Wireless Mouse', 'ELC-MOU-01', 'Electronics', 18.5, 42, 10],
  ['Mechanical Keyboard', 'ELC-KEY-02', 'Electronics', 64.99, 17, 5],
  ['USB-C Hub', 'ELC-HUB-03', 'Electronics', 32, 8, 8],
  ['Noise Cancelling Headphones', 'ELC-AUD-04', 'Electronics', 129, 6, 4],
  ['Cotton T-Shirt', 'APP-TSH-01', 'Apparel', 12.75, 120, 25],
  ['Denim Jacket', 'APP-JKT-02', 'Apparel', 54, 3, 6],
  ['Ceramic Mug', 'HOM-MUG-01', 'Home', 8.25, 60, 15],
  ['Desk Lamp', 'HOM-LMP-02', 'Home', 27.4, 2, 5],
  ['Notebook Set', 'STA-NTB-01', 'Stationery', 9.9, 35, 10],
  ['Gel Pen Pack', 'STA-PEN-02', 'Stationery', 4.5, 4, 12],
];

// [customer, days ago, [[productIndex, quantity]], final status]
const ORDERS = [
  ['Ayesha Rahman', 12, [[0, 2], [6, 4]], 'Completed'],
  ['Daniel Carter', 9, [[4, 6]], 'Completed'],
  ['Mei Tanaka', 7, [[1, 1], [8, 3]], 'Completed'],
  ['Omar Haddad', 5, [[7, 2], [4, 3]], 'Completed'],
  ['Priya Nair', 3, [[3, 1]], 'Cancelled'],
  ['Lucas Meyer', 2, [[6, 6], [9, 4]], 'Processing'],
  ['Sofia Rossi', 1, [[0, 1], [2, 2]], 'Pending'],
];

export function seedDemoData(store, now = new Date()) {
  store.replace(emptyState());
  const daysAgo = (days) => new Date(now.getTime() - days * 86_400_000);

  const products = PRODUCTS.map(([name, sku, category, price, stock, lowStockThreshold]) =>
    createProduct(store, { name, sku, category, price, stock, lowStockThreshold }, daysAgo(20)));

  for (const [customerName, age, lines, status] of ORDERS) {
    const order = createOrder(store, {
      customerName,
      customerEmail: `${customerName.toLowerCase().replace(' ', '.')}@example.com`,
      items: lines.map(([index, quantity]) => ({ productId: products[index].id, quantity })),
    }, daysAgo(age));
    if (status !== 'Pending') updateOrderStatus(store, order.id, status, daysAgo(age - 0.5));
  }
}

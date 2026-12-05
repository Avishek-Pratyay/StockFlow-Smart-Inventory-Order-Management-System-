/** CSV export for reports and CSV product import. */
import { AppError } from '../core/utils.js';
import { insertProduct } from './products.js';
import { stockStatus } from './inventory.js';

export const PRODUCT_COLUMNS = ['name', 'sku', 'category', 'price', 'stock', 'lowStockThreshold'];
export const MAX_IMPORT_ROWS = 1000;

const FORMULA = /^[=+\-@\t\r]/;

function escapeCell(value) {
  let cell = String(value ?? '');
  // Stop spreadsheet apps from running a text value as a formula (CSV injection).
  if (typeof value === 'string' && FORMULA.test(cell)) cell = `'${cell}`;
  return /[",\r\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}

export const toCsv = (rows) => rows.map((row) => row.map(escapeCell).join(',')).join('\r\n');

/** Character-by-character parser so quoted commas, quotes and newlines work. */
export function parseCsv(text) {
  const source = text.replace(/^﻿/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === '') {
      quoted = true;
    } else if (char === ',') {
      row.push(cell); cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else {
      cell += char;
    }
  }
  if (quoted) throw new AppError('The CSV file has an unclosed quote.');
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((value) => value.trim() !== ''));
}

/** Imports valid rows and reports invalid ones. Existing SKUs are never overwritten. */
export function importProducts(store, text, at = new Date()) {
  const [header, ...rows] = parseCsv(text);
  if (!header) throw new AppError('The CSV file is empty.');
  const names = header.map((h) => h.trim().toLowerCase());
  const missing = PRODUCT_COLUMNS.filter((c) => !names.includes(c.toLowerCase()));
  if (missing.length) throw new AppError(`Missing column(s): ${missing.join(', ')}.`);
  if (!rows.length) throw new AppError('The CSV file has no product rows.');
  if (rows.length > MAX_IMPORT_ROWS) throw new AppError(`Import at most ${MAX_IMPORT_ROWS} rows at a time.`);

  return store.transaction((state) => {
    const errors = [];
    let imported = 0;
    rows.forEach((row, index) => {
      const input = Object.fromEntries(PRODUCT_COLUMNS.map((column) => {
        const value = (row[names.indexOf(column.toLowerCase())] ?? '').trim();
        // Remove the protective apostrophe added by our own export.
        return [column, value.startsWith("'") && FORMULA.test(value.slice(1)) ? value.slice(1) : value];
      }));
      try {
        insertProduct(state, input, at);
        imported += 1;
      } catch (error) {
        if (!(error instanceof AppError)) throw error;
        errors.push(`Row ${index + 2}: ${error.message}`);
      }
    });
    return { imported, errors };
  });
}

export const REPORTS = {
  products: (state) => [
    [...PRODUCT_COLUMNS, 'status'],
    ...state.products.map((p) => [...PRODUCT_COLUMNS.map((c) => p[c]), stockStatus(p)]),
  ],
  orders: (state) => [
    ['order', 'date', 'customer', 'email', 'items', 'total', 'status'],
    ...state.orders.map((o) => [o.number, o.createdAt, o.customerName, o.customerEmail,
      o.items.map((i) => `${i.quantity} x ${i.name}`).join('; '), o.total, o.status]),
  ],
  movements: (state) => [
    ['date', 'product', 'sku', 'change', 'stockAfter', 'reason'],
    ...state.movements.map((m) => [m.timestamp, m.productName, m.sku, m.change, m.stockAfter, m.reason]),
  ],
  activities: (state) => [
    ['date', 'type', 'description'],
    ...state.activities.map((a) => [a.timestamp, a.type, a.description]),
  ],
};

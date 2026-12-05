/** Reusable view pieces. */
import { formatDate } from '../core/utils.js';
import { stockStatus } from '../services/inventory.js';
import { html } from './dom.js';

const STOCK_LABELS = { ok: 'In stock', low: 'Low stock', out: 'Out of stock', fast: 'Selling fast' };

export const levelBadge = (level) => html`<span class="badge badge-${level}">${STOCK_LABELS[level]}</span>`;
export const stockBadge = (product) => levelBadge(stockStatus(product));
export const statusBadge = (status) => html`<span class="badge badge-${status}">${status}</span>`;
export const emptyState = (message) => html`<p class="empty">${message}</p>`;
export const time = (iso) => html`<time datetime="${iso}">${formatDate(iso)}</time>`;

export const options = (values, selected) => values.map(([value, label]) =>
  html`<option value="${value}" ${value === selected ? html`selected` : ''}>${label}</option>`);

/** Column headers; the same labels are shown beside values on mobile. */
export function table(headers, rows) {
  return html`<table>
    <thead><tr>${headers.map((h) => html`<th scope="col">${h}</th>`)}</tr></thead>
    <tbody>${rows.map((cells) => html`<tr>${cells.map((cell, i) =>
      html`<td data-label="${headers[i]}">${cell}</td>`)}</tr>`)}</tbody>
  </table>`;
}

export function downloadCsv(filename, content) {
  const url = URL.createObjectURL(new Blob(['﻿', content], { type: 'text/csv;charset=utf-8' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

import { adjustStock, setThreshold, stockStatus } from '../services/inventory.js';
import { queryProducts } from '../services/products.js';
import { toCsv, REPORTS } from '../services/csv.js';
import { html, setHtml } from '../ui/dom.js';
import { downloadCsv, emptyState, options, stockBadge, table, time } from '../ui/components.js';
import { attempt, confirmAction, field, openForm, toast } from '../ui/feedback.js';

function adjustForm(store, product, direction) {
  const verb = direction === 'increase' ? 'Increase' : 'Decrease';
  openForm({
    title: `${verb} stock: ${product.name}`,
    submitLabel: `${verb} stock`,
    fields: html`<p>Current stock: <strong>${product.stock}</strong></p><div class="form-grid">
      ${field('quantity', 'Quantity', '', html`type="number" min="1" step="1" autofocus`)}
      ${field('reason', 'Reason (optional)', '', html`type="text" maxlength="100"`)}
    </div>`,
    onSubmit: (values) => {
      adjustStock(store, product.id, { ...values, direction });
      toast('Stock updated.');
    },
  });
}

function thresholdForm(store, product) {
  openForm({
    title: `Low-stock threshold: ${product.name}`,
    submitLabel: 'Save threshold',
    fields: field('threshold', 'Alert when stock is at or below', product.lowStockThreshold, html`type="number" min="0" step="1"`),
    onSubmit: ({ threshold }) => {
      setThreshold(store, product.id, threshold);
      toast('Threshold saved.');
    },
  });
}

export function inventoryView({ root, store }) {
  const filters = { search: '', level: '' };

  setHtml(root, html`
    <div class="page-head">
      <h1>Inventory</h1>
      <div class="actions"><button class="btn" data-action="export">Export stock history CSV</button></div>
    </div>
    <div class="filters">
      <div><label for="search">Search name or SKU</label><input id="search" name="search" type="search"></div>
      <div><label for="level">Stock level</label><select id="level" name="level">${options(
        [['', 'All levels'], ['ok', 'In stock'], ['low', 'Low stock'], ['out', 'Out of stock']], '')}</select></div>
    </div>
    <section class="panel" id="stock"></section>
    <section class="panel"><h2>Stock adjustment history</h2><div id="history"></div></section>`);

  function update() {
    const { products, movements } = store.read();
    const rows = queryProducts(products, { search: filters.search })
      .filter((p) => !filters.level || stockStatus(p) === filters.level);

    setHtml(root.querySelector('#stock'), rows.length
      ? table(['Product', 'SKU', 'Stock', 'Threshold', 'Status', 'Actions'], rows.map((p) => [
        html`<strong>${p.name}</strong>`, p.sku, p.stock, p.lowStockThreshold, stockBadge(p),
        html`<div class="actions">
          <button class="btn btn-small" data-action="increase" data-id="${p.id}" aria-label="Increase stock of ${p.name}">+ Add</button>
          <button class="btn btn-small" data-action="decrease" data-id="${p.id}" aria-label="Decrease stock of ${p.name}" ${p.stock === 0 ? html`disabled` : ''}>− Remove</button>
          <button class="btn btn-small" data-action="threshold" data-id="${p.id}" aria-label="Set threshold for ${p.name}">Threshold</button>
        </div>`,
      ]))
      : emptyState(products.length ? 'No products match your filters.' : 'No products to track yet.'));

    setHtml(root.querySelector('#history'), movements.length
      ? html`${table(['When', 'Product', 'Change', 'Stock after', 'Reason'], movements.slice(0, 50).map((m) => [
        time(m.timestamp), `${m.productName} (${m.sku})`, m.change > 0 ? `+${m.change}` : m.change, m.stockAfter, m.reason,
      ]))}${movements.length > 50 ? html`<p class="muted">Showing the latest 50 of ${movements.length}. Export CSV for all.</p>` : ''}`
      : emptyState('No stock movements yet.'));
  }

  root.addEventListener('input', (event) => {
    if (!(event.target.name in filters)) return;
    filters[event.target.name] = event.target.value;
    update();
  });

  root.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const { action, id } = button.dataset;
    if (action === 'export') {
      attempt(() => downloadCsv('stockflow-stock-history.csv', toCsv(REPORTS.movements(store.read()))), 'History exported.');
      return;
    }
    const product = store.read().products.find((p) => p.id === id);
    if (!product) return;
    if (action === 'increase') adjustForm(store, product, 'increase');
    if (action === 'decrease' && await confirmAction({
      title: 'Remove stock?', message: `You are about to reduce the stock of "${product.name}".`, confirmLabel: 'Continue',
    })) adjustForm(store, product, 'decrease');
    if (action === 'threshold') thresholdForm(store, product);
  });

  return update;
}

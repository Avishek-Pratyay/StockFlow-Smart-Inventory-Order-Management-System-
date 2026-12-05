import { AppError, formatMoney, fromCents, toCents } from '../core/utils.js';
import { STATUSES, createOrder, updateOrderStatus, nextStatuses, queryOrders } from '../services/orders.js';
import { toCsv, REPORTS } from '../services/csv.js';
import { html, setHtml } from '../ui/dom.js';
import { downloadCsv, emptyState, options, statusBadge, table, time } from '../ui/components.js';
import { attempt, confirmAction, field, openDialog, openForm, toast } from '../ui/feedback.js';

function lineRow(products) {
  return html`<div class="order-line">
    <select aria-label="Product" data-product>
      <option value="">Choose a product…</option>
      ${products.map((p) => html`<option value="${p.id}" ${p.stock === 0 ? html`disabled` : ''}>${p.name} — ${formatMoney(p.price)} (${p.stock} available)</option>`)}
    </select>
    <input type="number" aria-label="Quantity" data-quantity min="1" step="1" value="1">
    <button type="button" class="btn btn-small" data-remove aria-label="Remove line">✕</button>
  </div>`;
}

const readLines = (form) => [...form.querySelectorAll('.order-line')].map((row) => ({
  productId: row.querySelector('[data-product]').value,
  quantity: row.querySelector('[data-quantity]').value,
}));

function newOrderForm(store) {
  const { products } = store.read();
  if (!products.some((p) => p.stock > 0)) throw new AppError('There is no product with stock available to order.');
  const sorted = [...products].sort((a, b) => a.name.localeCompare(b.name));

  const dialog = openForm({
    title: 'New order',
    submitLabel: 'Create order',
    fields: html`<div class="form-grid">
        ${field('customerName', 'Customer name', '', html`type="text" maxlength="80"`)}
        ${field('customerEmail', 'Customer email', '', html`type="email"`)}
      </div>
      <h2>Items</h2>
      <div id="lines">${lineRow(sorted)}</div>
      <button type="button" class="btn btn-small" data-add-line>+ Add another product</button>
      <p><strong>Total: <span id="order-total">${formatMoney(0)}</span></strong></p>`,
    onSubmit: (values, form) => {
      const order = createOrder(store, { ...values, items: readLines(form) });
      toast(`Order ${order.number} created.`);
    },
  });

  const lines = dialog.querySelector('#lines');
  const updateTotal = () => {
    const cents = readLines(dialog).reduce((sum, line) => {
      const product = products.find((p) => p.id === line.productId);
      return sum + (product ? toCents(product.price) * Math.max(Math.trunc(Number(line.quantity)) || 0, 0) : 0);
    }, 0);
    dialog.querySelector('#order-total').textContent = formatMoney(fromCents(cents));
  };
  dialog.addEventListener('input', updateTotal);
  dialog.addEventListener('click', (event) => {
    if (event.target.closest('[data-add-line]')) lines.insertAdjacentHTML('beforeend', String(lineRow(sorted)));
    const remove = event.target.closest('[data-remove]');
    if (remove && lines.children.length > 1) remove.closest('.order-line').remove();
    updateTotal();
  });
}

function orderDetails(order) {
  return openDialog(`Order ${order.number}`, html`
    <p>${statusBadge(order.status)}</p>
    <p><strong>${order.customerName}</strong><br>${order.customerEmail}<br><span class="muted">Placed ${time(order.createdAt)}</span></p>
    ${table(['Item', 'Price', 'Qty', 'Subtotal'], order.items.map((i) => [
      `${i.name} (${i.sku})`, formatMoney(i.price), i.quantity, formatMoney(fromCents(toCents(i.price) * i.quantity)),
    ]))}
    <p><strong>Total: ${formatMoney(order.total)}</strong></p>
    <h2>Status history</h2>
    <ul class="list">${order.history.map((h) => html`<li>${statusBadge(h.status)}<span class="muted">${time(h.timestamp)}</span></li>`)}</ul>
    <div class="dialog-actions"><button class="btn" data-close>Close</button></div>`);
}

export function ordersView({ root, store, param }) {
  const filters = { search: '', status: '' };

  setHtml(root, html`
    <div class="page-head">
      <h1>Orders</h1>
      <div class="actions">
        <button class="btn" data-action="export">Export CSV</button>
        <button class="btn btn-primary" data-action="new">New order</button>
      </div>
    </div>
    <div class="filters">
      <div><label for="search">Search number, customer or product</label><input id="search" name="search" type="search"></div>
      <div><label for="status">Status</label><select id="status" name="status">${options(
        [['', 'All statuses'], ...STATUSES.map((s) => [s, s])], '')}</select></div>
    </div>
    <section class="panel" id="results"></section>`);

  const results = root.querySelector('#results');

  function update() {
    const { orders } = store.read();
    const rows = queryOrders(orders, filters);
    if (!rows.length) {
      setHtml(results, emptyState(orders.length ? 'No orders match your filters.' : 'No orders yet. Create the first one.'));
      return;
    }
    setHtml(results, table(['Order', 'Customer', 'Date', 'Total', 'Status', 'Actions'], rows.map((o) => {
      const next = nextStatuses(o.status).filter((s) => s !== 'Cancelled');
      return [
        html`<strong>${o.number}</strong>`, o.customerName, time(o.createdAt), formatMoney(o.total), statusBadge(o.status),
        html`<div class="actions">
          <button class="btn btn-small" data-action="view" data-id="${o.id}" aria-label="View ${o.number}">View</button>
          ${next.length ? html`<select data-status data-id="${o.id}" aria-label="Update status of ${o.number}">
            ${options([['', 'Move to…'], ...next.map((s) => [s, s])], '')}</select>` : ''}
          ${nextStatuses(o.status).includes('Cancelled') ? html`<button class="btn btn-small btn-danger" data-action="cancel" data-id="${o.id}" aria-label="Cancel ${o.number}">Cancel order</button>` : ''}
        </div>`,
      ];
    })));
  }

  const findOrder = (id) => store.read().orders.find((o) => o.id === id);

  root.addEventListener('input', (event) => {
    if (!(event.target.name in filters)) return;
    filters[event.target.name] = event.target.value;
    update();
  });

  root.addEventListener('change', async (event) => {
    const select = event.target.closest('[data-status]');
    if (!select?.value) return;
    const { value } = select;
    const order = findOrder(select.dataset.id);
    // Completing is irreversible, so ask first.
    const ok = value !== 'Completed' || await confirmAction({
      title: 'Complete order?', message: `${order.number} cannot be changed or cancelled after completion.`, confirmLabel: 'Mark completed',
    });
    if (ok) attempt(() => updateOrderStatus(store, order.id, value), `${order.number} is now ${value}.`);
    else update();
  });

  root.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const { action, id } = button.dataset;
    if (action === 'new') attempt(() => newOrderForm(store));
    if (action === 'export') attempt(() => downloadCsv('stockflow-orders.csv', toCsv(REPORTS.orders(store.read()))), 'Orders exported.');
    const order = id && findOrder(id);
    if (action === 'view' && order) orderDetails(order);
    if (action === 'cancel' && order && await confirmAction({
      title: 'Cancel order?', message: `${order.number} will be cancelled and its items returned to stock. This cannot be undone.`, confirmLabel: 'Cancel order',
    })) attempt(() => updateOrderStatus(store, id, 'Cancelled'), `${order.number} cancelled. Stock restored.`);
  });

  // Deep link from the dashboard: #/orders/<id>
  const linked = param && findOrder(param);
  if (linked) orderDetails(linked);

  return update;
}

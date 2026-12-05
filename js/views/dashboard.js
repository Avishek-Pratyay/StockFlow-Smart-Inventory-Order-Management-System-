import { formatMoney } from '../core/utils.js';
import { dashboardStats, stockAlerts } from '../services/analytics.js';
import { seedDemoData } from '../services/seed.js';
import { emptyState as blank } from '../core/store.js';
import { html, setHtml } from '../ui/dom.js';
import { emptyState, levelBadge, statusBadge, time } from '../ui/components.js';
import { attempt, confirmAction } from '../ui/feedback.js';

const stat = (label, value, note) => html`
  <div class="stat"><span>${label}</span><strong>${value}</strong><span>${note}</span></div>`;

export function dashboardView({ root, store }) {
  function update() {
    const state = store.read();
    const stats = dashboardStats(state);
    const alerts = stockAlerts(state);

    setHtml(root, html`
      <div class="page-head">
        <h1>Dashboard</h1>
        <div class="actions">
          <button class="btn" data-action="demo">Load demo data</button>
          <button class="btn btn-danger" data-action="clear">Clear all data</button>
        </div>
      </div>
      <section class="stats" aria-label="Key figures">
        ${stat('Total products', stats.totalProducts, 'in catalogue')}
        ${stat('Total orders', stats.totalOrders, 'all statuses')}
        ${stat('Total revenue', formatMoney(stats.totalRevenue), 'excludes cancelled orders')}
        ${stat('Low-stock products', stats.lowStock.length, `plus ${stats.outOfStock.length} out of stock`)}
      </section>
      <section class="panel">
        <h2>Smart stock alerts</h2>
        ${alerts.length ? html`<ul class="list">${alerts.map(({ product, level, daysLeft, reorder }) => html`
          <li>
            <div><strong>${product.name}</strong>
              <div class="muted">${product.stock} left (threshold ${product.lowStockThreshold})${
                daysLeft !== null && product.stock > 0 ? ` · about ${daysLeft} days of stock` : ''} · suggested reorder: ${reorder}</div>
            </div>
            ${levelBadge(level)}
          </li>`)}</ul>` : emptyState('All products are sufficiently stocked.')}
      </section>
      <div class="columns">
        <section class="panel">
          <h2>Recent orders</h2>
          ${stats.recentOrders.length ? html`<ul class="list">${stats.recentOrders.map((o) => html`
            <li>
              <div><a href="#/orders/${o.id}">${o.number}</a> · ${o.customerName}
                <div class="muted">${time(o.createdAt)} · ${formatMoney(o.total)}</div></div>
              ${statusBadge(o.status)}
            </li>`)}</ul>` : emptyState('No orders yet.')}
        </section>
        <section class="panel">
          <h2>Top-selling products</h2>
          ${stats.topSelling.length ? html`<ul class="list">${stats.topSelling.map((p) => html`
            <li><div>${p.name}<div class="muted">${p.sku} · ${formatMoney(p.revenue)}</div></div>
              <strong>${p.units} sold</strong></li>`)}</ul>` : emptyState('No sales yet.')}
        </section>
      </div>`);
  }

  root.addEventListener('click', async (event) => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'demo' && await confirmAction({
      title: 'Load demo data?', message: 'This replaces all current products, orders and history with sample data.', confirmLabel: 'Replace data',
    })) attempt(() => seedDemoData(store), 'Demo data loaded.');
    if (action === 'clear' && await confirmAction({
      title: 'Clear all data?', message: 'Every product, order and history entry will be permanently removed.', confirmLabel: 'Clear everything',
    })) attempt(() => store.replace(blank()), 'All data cleared.');
  });

  return update;
}

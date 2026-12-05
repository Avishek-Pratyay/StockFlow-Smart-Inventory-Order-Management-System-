/** Dashboard figures and low-stock alerts, all derived from current data (nothing is stored). */
import { fromCents, toCents } from '../core/utils.js';
import { stockStatus } from './inventory.js';
import { queryOrders } from './orders.js';

const DAY_MS = 86_400_000;
const soldOrders = (orders) => orders.filter((o) => o.status !== 'Cancelled');

/** Units and revenue per product across non-cancelled orders. */
function salesByProduct(orders) {
  const sales = new Map();
  for (const order of soldOrders(orders)) {
    for (const item of order.items) {
      const entry = sales.get(item.productId) ?? { name: item.name, sku: item.sku, units: 0, cents: 0 };
      entry.units += item.quantity;
      entry.cents += toCents(item.price) * item.quantity;
      sales.set(item.productId, entry);
    }
  }
  return sales;
}

export function dashboardStats({ products, orders }) {
  const revenueCents = soldOrders(orders).reduce((sum, o) => sum + toCents(o.total), 0);
  return {
    totalProducts: products.length,
    totalOrders: orders.length,
    totalRevenue: fromCents(revenueCents),
    lowStock: products.filter((p) => stockStatus(p) === 'low'),
    outOfStock: products.filter((p) => stockStatus(p) === 'out'),
    recentOrders: queryOrders(orders).slice(0, 5),
    topSelling: [...salesByProduct(orders).values()]
      .map(({ cents, ...rest }) => ({ ...rest, revenue: fromCents(cents) }))
      .sort((a, b) => b.units - a.units || b.revenue - a.revenue)
      .slice(0, 5),
  };
}

/**
 * Smart alerts: uses the last 30 days of sales to estimate how many days of stock remain
 * and how much to reorder to cover 14 days plus the threshold.
 */
export function stockAlerts({ products, orders }, now = new Date()) {
  const since = now.getTime() - 30 * DAY_MS;
  const recent = salesByProduct(orders.filter((o) => new Date(o.createdAt).getTime() >= since));

  return products
    .map((product) => {
      const perDay = (recent.get(product.id)?.units ?? 0) / 30;
      const daysLeft = perDay > 0 ? Math.floor(product.stock / perDay) : null;
      const status = stockStatus(product);
      const sellingFast = status === 'ok' && daysLeft !== null && daysLeft <= 7;
      if (status === 'ok' && !sellingFast) return null;
      const target = Math.max(Math.ceil(perDay * 14) + product.lowStockThreshold, product.lowStockThreshold * 2, 1);
      return {
        product,
        level: sellingFast ? 'fast' : status,
        daysLeft,
        reorder: Math.max(target - product.stock, 1),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.product.stock - b.product.stock);
}

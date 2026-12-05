# StockFlow – Smart Inventory & Order Management System

An internal admin tool for a fictional e-commerce business: manage products, monitor inventory,
process orders, track stock movements and view basic analytics. Built with HTML5, CSS3 and
vanilla JavaScript (ES modules). No framework, no build step, no dependencies.

**Live demo:** https://stockflow-smart-inventory-order-man.vercel.app/

## Setup

ES modules do not load from `file://`, so serve the folder over HTTP.

```bash
git clone https://github.com/Avishek-Pratyay/StockFlow-Smart-Inventory-Order-Management-System-/
cd stockflow
python3 -m http.server 8000     # or: npx serve .
```

Open http://localhost:8000. Sample data (fictional) loads on the first visit.
Use **Clear all data** or **Load demo data** on the dashboard at any time.

### Tests

Requires Node.js 18 or newer.

```bash
node --test
```

## Features

| Module | What it does |
|---|---|
| Dashboard | Total products, orders and revenue, low-stock count, recent orders, top sellers |
| Products | Add, edit, delete, search by name/SKU, category filter, price and stock sorting, validation |
| Inventory | Current stock, increase/decrease, thresholds, low and out-of-stock status, adjustment history |
| Orders | Create (multiple items), details, search, status filter, status updates, cancellation |
| Activity log | Timestamped descriptions of product, inventory and order actions, filterable |
| UI/UX | Desktop, tablet and mobile layouts, loading and empty states, messages, confirmations |
| Bonus | Smart low-stock alerts, CSV export (products, orders, stock history, activity), CSV product import, dark mode |

## Business rules

| Rule | Where it is enforced |
|---|---|
| Creating an order reduces stock | `createOrder` in `js/services/orders.js` |
| No order without enough stock | Every line is checked before any stock changes; repeated lines are combined |
| Cancelling restores stock | `updateOrderStatus` |
| Repeat cancellation never restores twice | A cancelled order rejects every further change |
| Completed cannot return to Pending | `TRANSITIONS` table: Completed is final |
| Stock is never negative | `moveStock` in `js/services/activity.js` is the only function that changes stock |

Status flow: `Pending → Processing → Completed`. Pending may go straight to Completed.
Pending and Processing orders may be cancelled.

## Decisions and assumptions

- Revenue and top sellers include every order that is not cancelled.
- A completed order is final, so it cannot be cancelled either (returns are out of scope).
- A product in a Pending or Processing order cannot be deleted, so its stock can always be restored.
- Orders keep a copy of product name and price, so later edits do not rewrite history.
- "Low stock" means `0 < stock ≤ threshold`; zero is "Out of stock".
- Smart alerts estimate daily sales over 30 days, flag items with 7 days of stock or less,
  and suggest a reorder quantity.
- CSV import columns: `name, sku, category, price, stock, lowStockThreshold`. Valid rows are
  imported, invalid rows are reported, existing SKUs are not overwritten.
- LocalStorage is instant, so the loading skeleton is shown briefly while the app starts.

## Architecture

```
index.html
css/styles.css
js/
  app.js        routing and startup
  core/         storage, validation, utilities
  services/     business logic (no DOM access, unit tested)
  views/        one file per screen
  ui/           safe HTML templating, dialogs, toasts, theme
tests/          node:test unit tests
```

- All data is one LocalStorage entry. `store.transaction()` saves a change only if every step
  succeeds, so an order can never be half applied.
- All rendered values are HTML-escaped. CSV export guards against spreadsheet formula injection.

## Limitations

Data lives in one browser only. There is no authentication or server, and simultaneous writes
from several users are not supported.

## Deployment (GitHub Pages)

1. Push to GitHub.
2. Repository **Settings → Pages → Deploy from a branch → `main` / `(root)`**.
3. Add the published URL to the top of this file.

## Screenshots

| Dashboard | Products |
|---|---|
| ![Dashboard](screenshots/desktop-dashboard.png) | ![Products](screenshots/desktop-products.png) |

| Inventory | Orders |
|---|---|
| ![Inventory](screenshots/desktop-inventory.png) | ![Orders](screenshots/desktop-orders.png) |

| New order | Activity log |
|---|---|
| ![New order](screenshots/desktop-new-order.png) | ![Activity log](screenshots/desktop-activity.png) |

| Dark mode | Tablet |
|---|---|
| ![Dark mode](screenshots/desktop-dark-mode.png) | ![Tablet](screenshots/tablet-orders.png) |

Mobile: ![Mobile dashboard](screenshots/mobile-dashboard.png)

## AI usage

See [AI_USAGE.md](AI_USAGE.md).

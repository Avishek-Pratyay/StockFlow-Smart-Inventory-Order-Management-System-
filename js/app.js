/** Entry point: creates the store, handles routing and refreshes the current view. */
import { createStore, emptyState, STORAGE_KEY } from './core/store.js';
import { stockAlerts } from './services/analytics.js';
import { seedDemoData } from './services/seed.js';
import { html, setHtml } from './ui/dom.js';
import { confirmAction, showError, toast } from './ui/feedback.js';
import { initTheme } from './ui/theme.js';
import { dashboardView } from './views/dashboard.js';
import { productsView } from './views/products.js';
import { inventoryView } from './views/inventory.js';
import { ordersView } from './views/orders.js';
import { activityView } from './views/activity.js';

const ROUTES = {
  dashboard: dashboardView,
  products: productsView,
  inventory: inventoryView,
  orders: ordersView,
  activity: activityView,
};

const main = document.getElementById('view');
const nav = document.getElementById('nav');
const menuToggle = document.getElementById('menu-toggle');
let store;
let refresh = () => {};

function updateAlertCount() {
  const badge = document.getElementById('alert-count');
  const count = stockAlerts(store.read()).length;
  badge.hidden = count === 0;
  badge.textContent = count;
  badge.setAttribute('aria-label', `${count} stock alerts`);
}

/** Shown instead of the app if saved data cannot be read. Nothing is erased without consent. */
function recoveryScreen(error) {
  setHtml(main, html`<section class="panel"><h1>StockFlow could not load your data</h1>
    <p class="form-error">${error.message}</p>
    <button class="btn btn-danger" id="reset">Reset data</button></section>`);
  main.querySelector('#reset').addEventListener('click', async () => {
    if (!await confirmAction({ title: 'Reset data?', message: 'The unreadable data will be erased.', confirmLabel: 'Erase and reset' })) return;
    try {
      store.replace(emptyState());
      route();
    } catch (resetError) {
      showError(resetError);
    }
  });
}

function route() {
  const [, name = 'dashboard', param] = location.hash.split('/');
  const key = Object.hasOwn(ROUTES, name) ? name : 'dashboard';

  document.querySelectorAll('dialog').forEach((dialog) => dialog.close());
  nav.classList.remove('open');
  menuToggle.setAttribute('aria-expanded', 'false');
  nav.querySelectorAll('a').forEach((link) => {
    if (link.hash === `#/${key}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  // A fresh container per visit discards the previous view's event listeners.
  const root = document.createElement('div');
  main.replaceChildren(root);
  try {
    refresh = ROUTES[key]({ root, store, param });
    refresh();
    updateAlertCount();
    document.title = `${key[0].toUpperCase()}${key.slice(1)} · StockFlow`;
  } catch (error) {
    refresh = () => {};
    recoveryScreen(error);
  }
}

function onDataChange() {
  try {
    refresh();
    updateAlertCount();
  } catch (error) {
    recoveryScreen(error);
  }
}

function start() {
  initTheme(document.getElementById('theme-toggle'));
  menuToggle.addEventListener('click', () => {
    menuToggle.setAttribute('aria-expanded', String(nav.classList.toggle('open')));
  });
  // The skip link must move focus without changing the route hash.
  document.querySelector('.skip-link').addEventListener('click', (event) => {
    event.preventDefault();
    main.focus();
  });

  try {
    store = createStore(window.localStorage);
    if (store.isEmptyStorage()) {
      seedDemoData(store);
      toast('Welcome! Sample data has been loaded.');
    }
  } catch (error) {
    if (!store) {
      setHtml(main, html`<p class="form-error">StockFlow needs LocalStorage. Please allow site data and reload.</p>`);
      return;
    }
    showError(error);
  }

  store.subscribe(onDataChange);
  window.addEventListener('hashchange', route);
  // Keep other open tabs in sync.
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY || event.key === null) onDataChange();
  });
  route();
}

// LocalStorage is instant; one frame lets the loading skeleton paint before the first render.
requestAnimationFrame(() => setTimeout(start, 250));

import { AppError, formatMoney } from '../core/utils.js';
import { createProduct, updateProduct, deleteProduct, listCategories, queryProducts } from '../services/products.js';
import { importProducts, toCsv, REPORTS, PRODUCT_COLUMNS } from '../services/csv.js';
import { html, setHtml } from '../ui/dom.js';
import { downloadCsv, emptyState, options, stockBadge, table } from '../ui/components.js';
import { attempt, confirmAction, field, openDialog, openForm, showError, toast } from '../ui/feedback.js';

const SORT_OPTIONS = [['name-asc', 'Name A–Z'], ['price-asc', 'Price: low to high'], ['price-desc', 'Price: high to low'],
  ['stock-asc', 'Stock: low to high'], ['stock-desc', 'Stock: high to low']];

function productForm(store, product) {
  const number = (step) => html`type="number" min="0" step="${step}" inputmode="decimal"`;
  openForm({
    title: product ? 'Edit product' : 'Add product',
    submitLabel: product ? 'Save changes' : 'Add product',
    fields: html`<div class="form-grid">
      ${field('name', 'Name', product?.name, html`type="text" maxlength="80"`, 'full')}
      ${field('sku', 'SKU', product?.sku, html`type="text" maxlength="30"`)}
      ${field('category', 'Category', product?.category, html`type="text" maxlength="40" list="categories"`)}
      ${field('price', 'Price (USD)', product?.price, number('0.01'))}
      ${field('stock', 'Stock quantity', product?.stock, number('1'))}
      ${field('lowStockThreshold', 'Low-stock threshold', product?.lowStockThreshold ?? 5, number('1'))}
      <datalist id="categories">${listCategories(store.read().products).map((c) => html`<option value="${c}">`)}</datalist>
    </div>`,
    onSubmit: (values) => {
      if (product) updateProduct(store, product.id, values, { shownStock: product.stock });
      else createProduct(store, values);
      toast(product ? 'Product updated.' : 'Product added.');
    },
  });
}

async function importFile(store, input, button) {
  const [file] = input.files;
  input.value = '';
  if (!file) return;
  button.disabled = true;
  button.textContent = 'Importing…';
  try {
    if (file.size > 1_000_000) throw new AppError('CSV file must be smaller than 1 MB.');
    const { imported, errors } = importProducts(store, await file.text());
    toast(`Imported ${imported} product(s).`, imported ? 'success' : 'error');
    if (errors.length) {
      openDialog(`${errors.length} row(s) skipped`, html`
        <ul>${errors.slice(0, 50).map((e) => html`<li>${e}</li>`)}</ul>
        <div class="dialog-actions"><button class="btn" data-close>Close</button></div>`);
    }
  } catch (error) {
    showError(error);
  } finally {
    button.disabled = false;
    button.textContent = 'Import CSV';
  }
}

export function productsView({ root, store }) {
  const filters = { search: '', category: '', sort: 'name-asc' };

  // The controls are drawn once so the search box keeps focus while typing.
  setHtml(root, html`
    <div class="page-head">
      <h1>Products</h1>
      <div class="actions">
        <button class="btn" data-action="template">CSV template</button>
        <button class="btn" data-action="import">Import CSV</button>
        <button class="btn" data-action="export">Export CSV</button>
        <button class="btn btn-primary" data-action="add">Add product</button>
        <input type="file" accept=".csv,text/csv" hidden aria-label="CSV file">
      </div>
    </div>
    <div class="filters">
      <div><label for="search">Search name or SKU</label><input id="search" name="search" type="search"></div>
      <div><label for="category">Category</label><select id="category" name="category"></select></div>
      <div><label for="sort">Sort by</label><select id="sort" name="sort">${options(SORT_OPTIONS, filters.sort)}</select></div>
    </div>
    <section class="panel" id="results"></section>`);

  const results = root.querySelector('#results');
  const fileInput = root.querySelector('input[type="file"]');

  function update() {
    const { products } = store.read();
    const categories = listCategories(products);
    if (!categories.includes(filters.category)) filters.category = '';
    setHtml(root.querySelector('#category'),
      options([['', 'All categories'], ...categories.map((c) => [c, c])], filters.category));

    const rows = queryProducts(products, filters);
    if (!rows.length) {
      setHtml(results, emptyState(products.length ? 'No products match your filters.' : 'No products yet. Add one or import a CSV file.'));
      return;
    }
    setHtml(results, table(['Product', 'SKU', 'Category', 'Price', 'Stock', 'Status', 'Actions'], rows.map((p) => [
      html`<strong>${p.name}</strong>`, p.sku, p.category, formatMoney(p.price), p.stock, stockBadge(p),
      html`<div class="actions">
        <button class="btn btn-small" data-action="edit" data-id="${p.id}" aria-label="Edit ${p.name}">Edit</button>
        <button class="btn btn-small btn-danger" data-action="delete" data-id="${p.id}" aria-label="Delete ${p.name}">Delete</button>
      </div>`,
    ])));
  }

  root.addEventListener('input', (event) => {
    if (!(event.target.name in filters)) return;
    filters[event.target.name] = event.target.value;
    update();
  });
  fileInput.addEventListener('change', () => importFile(store, fileInput, root.querySelector('[data-action="import"]')));

  root.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const { action, id } = button.dataset;
    const product = id && store.read().products.find((p) => p.id === id);
    if (action === 'add') productForm(store);
    if (action === 'edit' && product) productForm(store, product);
    if (action === 'import') fileInput.click();
    if (action === 'export') attempt(() => downloadCsv('stockflow-products.csv', toCsv(REPORTS.products(store.read()))), 'Products exported.');
    if (action === 'template') downloadCsv('stockflow-template.csv', toCsv([PRODUCT_COLUMNS, ['Sample Item', 'SAMPLE-001', 'General', 9.99, 20, 5]]));
    if (action === 'delete' && product && await confirmAction({
      title: 'Delete product?', message: `"${product.name}" will be permanently removed.`, confirmLabel: 'Delete product',
    })) attempt(() => deleteProduct(store, id), 'Product deleted.');
  });

  return update;
}

import { ACTIVITY_TYPES } from '../services/activity.js';
import { toCsv, REPORTS } from '../services/csv.js';
import { html, setHtml } from '../ui/dom.js';
import { downloadCsv, emptyState, options, time } from '../ui/components.js';
import { attempt } from '../ui/feedback.js';

const LABELS = {
  [ACTIVITY_TYPES.PRODUCT]: 'Products',
  [ACTIVITY_TYPES.INVENTORY]: 'Inventory adjustments',
  [ACTIVITY_TYPES.ORDER]: 'Order creation',
  [ACTIVITY_TYPES.STATUS]: 'Status changes',
  [ACTIVITY_TYPES.CANCEL]: 'Cancellations',
};

export function activityView({ root, store }) {
  let type = '';
  let limit = 50;

  setHtml(root, html`
    <div class="page-head">
      <h1>Activity log</h1>
      <div class="actions"><button class="btn" data-action="export">Export CSV</button></div>
    </div>
    <div class="filters"><div><label for="type">Show</label><select id="type">${options(
      [['', 'All activity'], ...Object.entries(LABELS)], '')}</select></div></div>
    <section class="panel" id="results"></section>`);

  function update() {
    const entries = store.read().activities.filter((a) => !type || a.type === type);
    setHtml(root.querySelector('#results'), entries.length
      ? html`<ul class="list">${entries.slice(0, limit).map((a) => html`
          <li><div>${a.description}<div class="muted">${LABELS[a.type]} · ${time(a.timestamp)}</div></div></li>`)}</ul>
        ${entries.length > limit ? html`<button class="btn" data-action="more">Show more (${entries.length - limit})</button>` : ''}`
      : emptyState('No activity recorded yet.'));
  }

  root.addEventListener('change', (event) => {
    if (event.target.id !== 'type') return;
    type = event.target.value;
    limit = 50;
    update();
  });
  root.addEventListener('click', (event) => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'more') { limit += 50; update(); }
    if (action === 'export') attempt(() => downloadCsv('stockflow-activity.csv', toCsv(REPORTS.activities(store.read()))), 'Activity exported.');
  });

  return update;
}

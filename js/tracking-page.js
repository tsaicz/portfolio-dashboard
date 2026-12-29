// 風險、問題與決策頁
import { $, params, setParams, startPage } from './app.js';
import { renderOptions } from './directory-view.js';
import { renderChoices } from './timeline-view.js';
import * as tracking from './tracking.js';
import * as view from './tracking-view.js';

const form = $('search');
const FIELDS = ['q', 'kind', 'project', 'department', 'status'];
let items = [];
let context;
let timing = '';

function update() {
  const wanted = Object.fromEntries(FIELDS.map((f) => [f, form.elements[f].value]));
  setParams({ ...wanted, status: wanted.status === 'open' ? '' : wanted.status, timing });
  const shown = tracking.filterTracking(items, { ...wanted, timing });
  const counts = tracking.timingCounts(items, wanted);
  for (const input of form.elements.timing) {
    input.checked = input.value === timing;
    input.nextElementSibling.textContent = `${tracking.TIMINGS[input.value]} ${counts[input.value]}`;
  }
  $('rows').innerHTML = view.renderTracking(shown, context.today, context.nameOf, context.user.id);
  $('count').textContent = `列出 ${shown.length} 項`;
  $('table').hidden = shown.length === 0;
  $('none').hidden = shown.length > 0;
}

form.addEventListener('input', (e) => {
  if (e.target.name === 'timing') timing = e.target.value;
  update();
});
form.addEventListener('submit', (e) => e.preventDefault());
$('clear').addEventListener('click', () => {
  for (const f of FIELDS) form.elements[f].value = f === 'status' ? 'open' : '';
  timing = '';
  update();
  form.elements.q.focus();
});

startPage('tracking.html', (next) => {
  context = next;
  items = tracking.trackingItems(next.scope, next.extras, next.today);
  const options = tracking.trackingOptions(items);
  $('kind').innerHTML = renderOptions('全部類型', options.kind);
  $('project').innerHTML = view.renderProjectOptions(options.project);
  $('department').innerHTML = renderOptions('全部部門', options.department);
  $('status').innerHTML = renderChoices(tracking.STATUSES);
  $('timings').innerHTML = view.renderTimings(tracking.timingCounts(items, {}), '');
  $('hidden-decisions').hidden = next.scope.canSeeDecisions;
  const saved = params();
  for (const f of FIELDS) {
    form.elements[f].value = saved[f] ?? (f === 'status' ? 'open' : '');
    if (form.elements[f].selectedIndex === -1) form.elements[f].selectedIndex = 0;
  }
  timing = Object.hasOwn(tracking.TIMINGS, saved.timing ?? '') ? (saved.timing ?? '') : '';
  update();
});

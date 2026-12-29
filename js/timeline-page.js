// 時程頁
import { $, params, setParams, startPage } from './app.js';
import { renderOptions } from './directory-view.js';
import { renderDependencies } from './detail-view.js';
import { renderCount } from './home-view.js';
import { sortProjects } from './portfolio.js';
import { directoryRows, searchOptions, searchRows } from './search.js';
import * as timeline from './timeline.js';
import * as view from './timeline-view.js';

const form = $('search');
const FIELDS = ['department', 'light', 'show', 'order'];
const open = new Set(); // 使用者展開的專案，換條件時保留
let context;

function update() {
  const { scope, extras, today, user } = context;
  const wanted = Object.fromEntries(FIELDS.map((f) => [f, form.elements[f].value]));
  setParams({ ...wanted, order: wanted.order === 'light' ? '' : wanted.order });
  const found = searchRows(directoryRows(scope, extras.departments), wanted).map((r) => r.project);
  const ordered = timeline.orderProjects(sortProjects(found), wanted.order);
  const rows = timeline.timelineRows(ordered, scope, today, wanted.show);
  // 時間軸依看得到的全部專案決定，換條件時刻度才不會跳動
  const axis = timeline.timelineAxis(scope.projects, today);
  $('axis').innerHTML = view.renderAxis(axis);
  $('gantt').innerHTML = view.renderTimeline(rows, axis, user.id, open);
  $('count').textContent = renderCount(rows.length, scope.projects.length);
  $('chart').hidden = rows.length === 0;
  $('none').hidden = rows.length > 0;
  updateToggle();
}

const panels = () => [...$('gantt').querySelectorAll('details')];
function updateToggle() {
  const all = panels();
  $('toggle').textContent = all.length && all.every((d) => d.open) ? '全部收合' : '全部展開';
}

$('gantt').addEventListener(
  'toggle',
  (e) => {
    if (e.target.open) open.add(e.target.dataset.id);
    else open.delete(e.target.dataset.id);
    updateToggle();
  },
  true,
);
$('toggle').addEventListener('click', () => {
  const expand = !panels().every((d) => d.open);
  for (const d of panels()) d.open = expand;
});
form.addEventListener('change', (e) => {
  // 只看逾期或未完成時，直接展開才看得到是哪些工作
  if (e.target.name === 'show' && e.target.value) for (const p of context.scope.projects) open.add(p.id);
  update();
});
form.addEventListener('submit', (e) => e.preventDefault());
$('clear').addEventListener('click', () => {
  for (const f of ['department', 'light', 'show']) form.elements[f].value = '';
  update();
  form.elements.department.focus();
});

startPage('timeline.html', (next) => {
  context = next;
  const { scope, extras, today } = next;
  $('department').innerHTML = renderOptions('全部部門', searchOptions(directoryRows(scope, extras.departments)).department);
  $('show').innerHTML = view.renderChoices(timeline.TASK_FILTERS, '全部工作');
  $('order').innerHTML = view.renderChoices(timeline.SORTS);
  const saved = params();
  for (const f of FIELDS) {
    form.elements[f].value = saved[f] ?? (f === 'order' ? 'light' : '');
    if (form.elements[f].selectedIndex === -1) form.elements[f].selectedIndex = 0;
  }
  // 專案少或已指定工作條件時，直接展開
  if (scope.projects.length <= 2 || form.elements.show.value) for (const p of scope.projects) open.add(p.id);
  $('dependencies').innerHTML = renderDependencies(timeline.crossDependencies(scope, today), null);
  update();
});

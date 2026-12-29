// 專案目錄
import { $, params, setParams, startPage } from './app.js';
import { directoryRows, searchOptions, searchRows } from './search.js';
import { sortProjects } from './portfolio.js';
import { renderCount } from './home-view.js';
import * as view from './directory-view.js';

const form = $('search');
const FIELDS = ['q', 'department', 'manager', 'light', 'stage'];
let rows = [];
let userId;

function updateList() {
  const wanted = Object.fromEntries(FIELDS.map((f) => [f, form.elements[f].value]));
  const shown = searchRows(rows, wanted);
  setParams(wanted);
  $('rows').innerHTML = view.renderDirectory(shown, userId);
  $('count').textContent = renderCount(shown.length, rows.length);
  $('table').hidden = shown.length === 0;
  $('none').hidden = shown.length > 0;
}

form.addEventListener('input', updateList);
form.addEventListener('submit', (e) => e.preventDefault());
$('clear').addEventListener('click', () => {
  for (const f of FIELDS) form.elements[f].value = '';
  updateList();
  form.elements.q.focus();
});

startPage('projects.html', ({ scope, extras, user }) => {
  userId = user.id;
  rows = directoryRows({ ...scope, projects: sortProjects(scope.projects) }, extras.departments);
  const options = searchOptions(rows);
  $('department').innerHTML = view.renderOptions('全部部門', options.department);
  $('manager').innerHTML = view.renderOptions('全部專案經理', options.manager);
  $('stage').innerHTML = view.renderOptions('全部階段', options.stage);
  // 條件記在網址上；換視角後已不存在的選項就回到「全部」
  const saved = params();
  for (const f of FIELDS) {
    form.elements[f].value = saved[f] ?? '';
    if (form.elements[f].selectedIndex === -1) form.elements[f].value = '';
  }
  updateList();
});

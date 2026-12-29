// 人力與預算頁
import { $, params, setParams, startPage } from './app.js';
import { renderOptions } from './directory-view.js';
import { renderBudget } from './home-view.js';
import { budgetOverview } from './overview.js';
import * as resources from './resources.js';
import * as view from './resources-view.js';

let loads;

function update() {
  const wanted = $('department').value;
  setParams({ department: wanted });
  $('load-rows').innerHTML = view.renderLoadRows(loads.people.filter((p) => !wanted || p.department === wanted));
}
$('department').addEventListener('change', update);

startPage('resources.html', ({ scope, extras, today, user }) => {
  loads = resources.peopleLoads(scope, extras, today);
  const { people, days } = loads;
  $('has-people').hidden = !people.length;
  $('no-people').hidden = people.length > 0;
  $('load-note').textContent = view.loadNote(scope);
  $('load-summary').innerHTML = view.renderLoadSummary(loads);
  $('load-head').innerHTML = view.renderLoadHead(days);
  const names = [...new Set(people.map((p) => p.department).filter(Boolean))];
  $('department').innerHTML = renderOptions('全部部門', names);
  $('department').value = params().department ?? '';
  if ($('department').selectedIndex === -1) $('department').value = '';
  $('department-filter').hidden = names.length < 2;
  // 只看得到部分工作時，部門平均沒有意義
  $('department-loads').hidden = names.length < 2 || !scope.loadsAreComplete;
  $('department-rows').innerHTML = view.renderDepartmentLoads(resources.departmentLoads(people));
  update();

  $('money').innerHTML = renderBudget(scope, budgetOverview(scope.projects), false);
  $('budget-table').hidden = !scope.canSeeBudget || !scope.projects.length;
  $('budget-key').hidden = $('budget-table').hidden;
  $('budget-rows').innerHTML = scope.canSeeBudget ? view.renderBudgetRows(resources.budgetRows(scope.projects), user.id) : '';
});

// 首頁（總覽）
import { $, startPage } from './app.js';
import { CONFIG } from './config.js';
import { portfolioAsOf } from './history.js';
import * as overview from './overview.js';
import { filterProjects, sortProjects } from './portfolio.js';
import * as view from './home-view.js';
import { renderLightRows } from './html.js';

const form = $('filters');
let listed = [];
let userId;

function updateList() {
  // 選項值前面加「=」，才能分辨「全部」和「部門空白」
  const department = form.elements.department.value;
  const shown = filterProjects(listed, {
    department: department === '*' ? null : department.slice(1),
    light: form.elements.light.value || null,
  });
  $('rows').innerHTML = view.renderRows(shown, userId);
  $('count').textContent = view.renderCount(shown.length, listed.length);
  $('table').hidden = shown.length === 0;
  $('none').hidden = shown.length > 0;
}

form.addEventListener('change', updateList);
form.addEventListener('submit', (e) => e.preventDefault());
$('clear').addEventListener('click', () => {
  form.reset();
  updateList();
  $('department').focus();
});

startPage('index.html', ({ data, extras, scope, today, nameOf, user }) => {
  userId = user.id;
  const seen = new Set(scope.projects.map((p) => p.id));
  const past = portfolioAsOf(data, extras.logs, today - CONFIG.recentDays);
  const top = overview.attention(scope, today);
  $('kpis').innerHTML = view.renderKpis(
    overview.kpis(scope.projects),
    overview.kpis(past.filter((p) => seen.has(p.id))),
  );
  $('departments').innerHTML = renderLightRows(overview.departmentLights(scope, extras.departments));
  $('dimensions').innerHTML = renderLightRows(overview.dimensionLights(scope.projects));
  $('gaps').innerHTML = view.renderGaps(overview.progressGaps(scope.projects), userId);
  $('issues-title').textContent = view.attentionTitle(top.length);
  $('issues').innerHTML = view.renderAttention(top, today, nameOf, userId);
  $('due').innerHTML = view.renderDue(overview.dueItems(scope, today), today, nameOf, CONFIG);
  $('budget').innerHTML = view.renderBudget(scope, overview.budgetOverview(scope.projects));
  listed = sortProjects(scope.projects);
  $('department').innerHTML = view.renderDepartmentOptions(listed);
  form.reset();
  updateList();
});

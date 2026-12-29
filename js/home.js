// 首頁（總覽）
import { $, startPage } from './app.js';
import { CONFIG } from './config.js';
import { LAYOUTS } from './layouts.js';
import { portfolioAsOf } from './history.js';
import * as overview from './overview.js';
import { filterProjects, sortProjects } from './portfolio.js';
import * as view from './home-view.js';
import * as roles from './roles.js';
import * as roleView from './roles-view.js';
import { renderDependencies } from './detail-view.js';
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

// 依角色顯示並排列區塊。直接調整先後，鍵盤和報讀軟體的順序才會一致
function applyLayout({ intro, sections }) {
  const content = $('content');
  const all = [...content.querySelectorAll('[data-section]')];
  for (const s of all) s.hidden = !sections.includes(s.dataset.section);
  for (const key of sections) content.append(all.find((s) => s.dataset.section === key));
  $('intro').textContent = intro;
}

form.addEventListener('change', updateList);
form.addEventListener('submit', (e) => e.preventDefault());
$('clear').addEventListener('click', () => {
  form.reset();
  updateList();
  $('department').focus();
});

startPage('index.html', ({ data, extras, scope, today, imported, nameOf, user }) => {
  userId = user.id;
  applyLayout(LAYOUTS[user.role]);
  const departments = new Map(extras.departments.map((d) => [d.id, d.name]));
  const departmentName = (id) => departments.get(id) ?? '未設定';
  const seen = new Set(scope.projects.map((p) => p.id));
  // 匯入的資料沒有過去的紀錄，不和之前比較
  const past = imported ? null : portfolioAsOf(data, extras.logs, today - CONFIG.recentDays);
  const top = overview.attention(scope, today);
  $('kpis').innerHTML = view.renderKpis(
    overview.kpis(scope.projects),
    past && overview.kpis(past.filter((p) => seen.has(p.id))),
  );
  $('departments').innerHTML = renderLightRows(overview.departmentLights(scope, extras.departments));
  $('dimensions').innerHTML = renderLightRows(overview.dimensionLights(scope.projects));
  $('gaps').innerHTML = view.renderGaps(overview.progressGaps(scope.projects), userId);
  $('issues-title').textContent = view.attentionTitle(top.length);
  $('issues').innerHTML = view.renderAttention(top, today, nameOf, userId);
  $('due').innerHTML = view.renderDue(overview.dueItems(scope, today), today, nameOf, CONFIG);
  $('budget').innerHTML = view.renderBudget(scope, overview.budgetOverview(scope.projects));
  $('decisions').innerHTML = view.renderDecisionGroups(overview.pendingDecisions(scope), today, nameOf, userId);
  $('risks').innerHTML = view.renderHighRisks(overview.highRisks(scope), today, nameOf, userId);
  $('milestones').innerHTML = view.renderMilestones(overview.milestoneItems(scope, today), today, nameOf, CONFIG);
  $('chase').innerHTML = view.renderChase(overview.chaseList(scope, extras, today), nameOf, userId);
  $('cross').innerHTML = view.renderCross(overview.crossDepartmentIssues(scope), today, nameOf, departmentName, userId);
  $('people').innerHTML = roleView.renderPeople(roles.departmentPeople(scope, extras.users, today));
  $('handling').innerHTML = view.renderCross(roles.handlingIssues(scope), today, nameOf, departmentName, userId, '沒有等你的部門處理的問題。');
  $('mine').innerHTML = roleView.renderMine(sortProjects(scope.projects), today, userId);
  $('update').innerHTML = roleView.renderUpdates(roles.updatesNeeded(scope, today), userId);
  $('waiting').innerHTML = renderDependencies(roles.waitingBetweenProjects(scope, today), null);
  $('tasks').innerHTML = roleView.renderTasks(roles.myTasks(scope, today), today, userId);
  $('load').innerHTML = roleView.renderLoad(
    roles.myLoad(scope, today),
    nameOf(extras.departments.find((d) => d.id === user.departmentId)?.headId),
  );
  $('owned').innerHTML = roleView.renderOwned(roles.ownedItems(scope), today, userId);
  listed = sortProjects(scope.projects);
  $('department').innerHTML = view.renderDepartmentOptions(listed);
  form.reset();
  updateList();
});

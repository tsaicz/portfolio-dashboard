// 首頁的啟動程式：載入示範資料、依角色畫出畫面、處理篩選。
import { scopeFor } from './access.js';
import { CONFIG, DEMO_BASE_DATE } from './config.js';
import { formatDate, localToday, parseDate } from './dates.js';
import { withHealth } from './health.js';
import { portfolioAsOf } from './history.js';
import { CSV_FILES, EXTRA_FILES, readDataset, readExtras, shiftDataset } from './model.js';
import * as overview from './overview.js';
import { filterProjects, sortProjects } from './portfolio.js';
import { evaluatePortfolio } from './rules.js';
import * as view from './home-view.js';

const $ = (id) => document.getElementById(id);

async function fetchAll(files) {
  const texts = await Promise.all(
    Object.entries(files).map(async ([key, file]) => {
      const response = await fetch(new URL(`../data/${file}`, import.meta.url));
      if (!response.ok) throw new Error(`讀不到 ${file}`);
      return [key, await response.text()];
    }),
  );
  return Object.fromEntries(texts);
}

async function loadDemo(today) {
  const [core, more] = await Promise.all([fetchAll(CSV_FILES), fetchAll(EXTRA_FILES)]);
  const days = today - parseDate(DEMO_BASE_DATE);
  return {
    data: shiftDataset(readDataset(core), days),
    extras: shiftDataset(readExtras(more), days),
  };
}

function start({ data, extras }, today) {
  const projects = withHealth(evaluatePortfolio(data, today), extras.allocations, today);
  const past = portfolioAsOf(data, extras.logs, today - CONFIG.recentDays);
  const names = new Map(extras.users.map((u) => [u.id, u.name]));
  const nameOf = (id) => names.get(id) ?? '未設定';
  const form = $('filters');
  let listed = [];

  const updateList = () => {
    // 選項值前面加「=」，才能分辨「全部」和「部門空白」
    const department = form.elements.department.value;
    const shown = filterProjects(listed, {
      department: department === '*' ? null : department.slice(1),
      light: form.elements.light.value || null,
    });
    $('rows').innerHTML = view.renderRows(shown);
    $('count').textContent = view.renderCount(shown.length, listed.length);
    $('table').hidden = shown.length === 0;
    $('none').hidden = shown.length > 0;
  };

  const showUser = (user) => {
    const scope = scopeFor(user, projects, extras);
    const seen = new Set(scope.projects.map((p) => p.id));
    const logs = overview.recentLogs(scope, today);
    $('notice-count').textContent = logs.length;
    $('notices').innerHTML = view.renderNotifications(logs, nameOf);
    $('kpis').innerHTML = view.renderKpis(
      overview.kpis(scope.projects),
      overview.kpis(past.filter((p) => seen.has(p.id))),
    );
    $('departments').innerHTML = view.renderLightRows(overview.departmentLights(scope, extras.departments));
    $('dimensions').innerHTML = view.renderLightRows(overview.dimensionLights(scope.projects));
    $('gaps').innerHTML = view.renderGaps(overview.progressGaps(scope.projects));
    const top = overview.attention(scope, today);
    $('issues-title').textContent = view.attentionTitle(top.length);
    $('issues').innerHTML = view.renderAttention(top, today, nameOf);
    $('due').innerHTML = view.renderDue(overview.dueItems(scope, today), today, nameOf, CONFIG);
    $('budget').innerHTML = view.renderBudget(scope, overview.budgetOverview(scope.projects));
    listed = sortProjects(scope.projects);
    $('department').innerHTML = view.renderDepartmentOptions(listed);
    form.reset();
    updateList();
  };

  // 角色記在網址上，重新整理或把網址傳給別人都會看到同一個視角
  const wanted = new URLSearchParams(location.search).get('user');
  const first = extras.users.find((u) => u.id === wanted) ?? extras.users[0];
  $('user').innerHTML = view.renderUserOptions(extras.users);
  $('user').value = first.id;
  $('user').addEventListener('change', (e) => {
    showUser(extras.users.find((u) => u.id === e.target.value));
    history.replaceState(null, '', `?user=${encodeURIComponent(e.target.value)}`);
  });
  // 通知：點旁邊或按 Esc 就關閉
  document.addEventListener('click', (e) => {
    if (!$('notice').contains(e.target)) $('notice').open = false;
  });
  $('notice').addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    $('notice').open = false;
    $('notice').querySelector('summary').focus();
  });
  form.addEventListener('change', updateList);
  form.addEventListener('submit', (e) => e.preventDefault());
  $('clear').addEventListener('click', () => {
    form.reset();
    updateList();
    $('department').focus();
  });

  $('today').textContent = formatDate(today);
  showUser(first);
  $('loading').hidden = true;
  $('content').hidden = false;
  $('tools').hidden = false;
}

try {
  const today = localToday();
  start(await loadDemo(today), today);
} catch (error) {
  console.error(error);
  $('loading').textContent = `資料載入失敗：${error.message}。請重新整理頁面再試一次。`;
}

// 首頁的啟動程式：載入示範資料、畫出畫面、處理篩選。
import { DEMO_BASE_DATE } from './config.js';
import { formatDate, localToday, parseDate } from './dates.js';
import { CSV_FILES, readDataset, shiftDataset } from './model.js';
import { evaluatePortfolio } from './rules.js';
import { filterProjects, sortProjects } from './portfolio.js';
import * as view from './home-view.js';

const $ = (id) => document.getElementById(id);

async function loadDemo(today) {
  const texts = await Promise.all(
    Object.entries(CSV_FILES).map(async ([key, file]) => {
      const response = await fetch(new URL(`../data/${file}`, import.meta.url));
      if (!response.ok) throw new Error(`讀不到 ${file}`);
      return [key, await response.text()];
    }),
  );
  const data = readDataset(Object.fromEntries(texts));
  return shiftDataset(data, today - parseDate(DEMO_BASE_DATE));
}

function start(projects, today) {
  $('today').textContent = formatDate(today);
  $('stats').innerHTML = view.renderStats(projects);
  $('issues').innerHTML = view.renderTopIssues(projects);
  $('department').innerHTML = view.renderDepartmentOptions(projects);

  const form = $('filters');
  const update = () => {
    // 選項值前面加「=」，才能分辨「全部」和「部門空白」
    const department = form.elements.department.value;
    const light = form.elements.light.value;
    const shown = filterProjects(projects, {
      department: department === '*' ? null : department.slice(1),
      light: light || null,
    });
    $('rows').innerHTML = view.renderRows(shown);
    $('count').textContent = view.renderCount(shown.length, projects.length);
    $('table').hidden = shown.length === 0;
    $('none').hidden = shown.length > 0;
  };
  form.addEventListener('change', update);
  form.addEventListener('submit', (e) => e.preventDefault());
  $('clear').addEventListener('click', () => {
    form.reset();
    update();
    $('department').focus();
  });
  form.reset();
  update();
  $('loading').hidden = true;
  $('content').hidden = false;
}

try {
  const today = localToday();
  start(sortProjects(evaluatePortfolio(await loadDemo(today), today)), today);
} catch (error) {
  console.error(error);
  $('loading').textContent = `資料載入失敗：${error.message}。請重新整理頁面再試一次。`;
}

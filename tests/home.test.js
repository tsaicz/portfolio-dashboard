import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CSV_FILES, readDataset } from '../js/model.js';
import { evaluatePortfolio } from '../js/rules.js';
import { parseDate } from '../js/dates.js';
import { CONFIG, DEMO_BASE_DATE } from '../js/config.js';
import { describeReason, money } from '../js/describe.js';
import {
  countLights, departments, filterProjects, sortProjects, topIssues, topRisk,
} from '../js/portfolio.js';
import { attention } from '../js/overview.js';
import { extras, today } from './helpers.js';
import * as view from '../js/home-view.js';
import { renderHeader, renderNav } from '../js/shell-view.js';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const data = readDataset(
  Object.fromEntries(Object.entries(CSV_FILES).map(([k, f]) => [k, read(`data/${f}`)])),
);
const projects = evaluatePortfolio(data, parseDate(DEMO_BASE_DATE));
const get = (id) => projects.find((p) => p.id === id);
const ids = (list) => list.map((p) => p.id);
const nameOf = (id) => extras.users.find((u) => u.id === id)?.name ?? '未設定';
const issuesOf = (list) =>
  view.renderAttention(attention({ ...extras, dependencies: [], projects: list }, today), today, nameOf);
const fake = (id, end, reasons) => ({
  id, end, overall: reasons.some((r) => r[1] === '紅') ? '紅' : reasons.length ? '黃' : '綠',
  reasons: reasons.map(([code, level]) => ({ code, level })),
});

test('示範資料的燈號統計與前 3 件事', () => {
  assert.deepEqual(countLights(projects), { 紅: 4, 黃: 3, 綠: 1 });
  assert.deepEqual(
    topIssues(projects).map((i) => [i.project.id, i.code]),
    [['P06', 'blocked'], ['P07', 'milestone'], ['P04', 'overrun']],
  );
});

test('清單排序：紅黃綠，紅燈依影響，再比完工日', () => {
  assert.deepEqual(ids(sortProjects(projects)), ['P06', 'P07', 'P04', 'P02', 'P03', 'P05', 'P08', 'P01']);
});

test('同類問題比完工日；每個專案只占一個名額；黃燈等級的原因不列入排序', () => {
  const list = [
    fake('落後', 1, [['behind', '紅']]),
    fake('超支晚', 9, [['overrun', '紅'], ['behind', '紅']]),
    fake('超支早', 5, [['overrun', '紅']]),
    fake('輕微超支但落後', 0, [['overrun', '黃'], ['behind', '紅']]),
    fake('黃', 0, [['overrun', '黃']]),
  ];
  assert.deepEqual(
    topIssues(list).map((i) => [i.project.id, i.code]),
    [['超支早', 'overrun'], ['超支晚', 'overrun'], ['輕微超支但落後', 'behind']],
  );
  assert.equal(topIssues(list, { ...CONFIG, topCount: 1 }).length, 1);
  assert.deepEqual(topIssues([list[4]]), []);
});

test('篩選：部門、燈號、兩者並用、空白部門', () => {
  assert.equal(filterProjects(projects).length, 8);
  assert.deepEqual(ids(filterProjects(projects, { light: '黃' })), ['P03', 'P05', 'P08']);
  assert.deepEqual(ids(filterProjects(projects, { department: '財務部' })), ['P04']);
  assert.deepEqual(filterProjects(projects, { department: '財務部', light: '綠' }), []);
  const blank = [{ ...get('P01'), department: '' }, get('P02')];
  assert.deepEqual(ids(filterProjects(blank, { department: '' })), ['P01']);
  assert.deepEqual(departments([...blank, get('P02')]), ['', '營運部']);
});

test('原因寫成白話，數字正確', () => {
  const say = (id) => get(id).reasons.map((r) => describeReason(get(id), r.code));
  assert.deepEqual(say('P02'), ['進度落後 19.8 個百分點']);
  assert.deepEqual(say('P03'), ['預估完工要花 95.4 萬，比預算 90 萬多 6%']);
  assert.deepEqual(say('P04'), ['預估完工要花 322 萬，比預算 280 萬多 15%']);
  assert.deepEqual(say('P05'), ['已經 18 天沒更新進度']);
  assert.deepEqual(say('P06'), ['進度落後 11.2 個百分點', '「會員與點數服務」已晚 11 天，「點數兌換頁」在等它']);
  assert.deepEqual(say('P07'), ['里程碑「門市主管簽核」已晚 11 天']);
  assert.deepEqual(say('P08'), ['還沒填：PJM 回報狀態、預算、預估完工花費']);
  const p = { ...get('P07'), forecast: 5000, budget: 0, lastUpdate: null, daysSinceUpdate: 20 };
  assert.equal(describeReason(p, 'late'), '「門市主管簽核」已晚 11 天');
  assert.equal(describeReason(p, 'overrun'), '預估完工要花 5,000 元，但預算是 0');
  assert.equal(describeReason(p, 'stale'), '開始 20 天了，還沒有任何進度紀錄');
  assert.equal(money(123456789), '12,345.7 萬');
});

test('相關風險取未關閉中最嚴重的', () => {
  assert.equal(topRisk(get('P06')).id, 'R07');
  const risk = (id, severity, status) => ({ id, severity, status });
  assert.equal(topRisk({ risks: [risk('a', '高', '已關閉'), risk('b', '低', '未解決'), risk('c', '中', '處理中')] }).id, 'c');
  assert.equal(topRisk({ risks: [] }), null);
});

test('畫面內容：前 3 件事、清單、矛盾提醒、筆數', () => {
  const issues = issuesOf(projects);
  assert.equal(issues.match(/class="card issue"/g).length, 3);
  assert.match(issues, /增加測試案例，修正後才接前端/);
  assert.match(issuesOf([get('P01')]), /目前沒有紅燈/);
  assert.equal(view.renderRows(projects).match(/<tr/g).length, 8);
  assert.match(view.renderRows([get('P06')]), /負責人<\/span> 正常.*系統<\/span> 紅燈.*與燈號矛盾/s);
  assert.match(view.renderRows([get('P06')]), /已晚 11 天.*進度落後/s);
  assert.match(view.renderRows([get('P02')]), /實際 46\.6%.*預計 66\.4%/);
  assert.equal(view.renderCount(8, 8), '共 8 個專案');
  assert.equal(view.renderCount(0, 8), '符合條件的有 0 個，共 8 個專案');
});

test('資料裡夾帶網頁語法時，只當成文字顯示', () => {
  const bad = '<img src=x onerror=alert(1)>"\'';
  const p = {
    ...get('P06'), name: bad, department: bad, manager: bad, reportedStatus: bad,
    tasks: get('P06').tasks.map((t) => ({ ...t, name: bad })),
    risks: [{ description: bad, response: bad, severity: '高', status: '未解決' }],
  };
  const html = issuesOf([p]) + view.renderRows([p]) + view.renderDepartmentOptions([p]);
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;&quot;&#39;'));
});

test('只用相對路徑，不載入外部網站的內容', () => {
  const html = ['index.html', 'projects.html', 'project.html'].map(read).join('') + renderHeader() + renderNav('index.html', 'U01');
  const links = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(links.length >= 3);
  for (const l of links) assert.doesNotMatch(l, /^(\/|https?:)/, l);
  assert.doesNotMatch(read('css/style.css'), /url\(|@import/);
  for (const f of readdirSync(new URL('../js/', import.meta.url))) {
    for (const [, path] of read(`js/${f}`).matchAll(/from '([^']+)'/g)) assert.match(path, /^\.\//, f);
  }
});

test('每一頁的程式用到的元素都存在於網頁或共用頁首中', () => {
  for (const [page, script] of [['index.html', 'home.js'], ['projects.html', 'directory.js'], ['project.html', 'detail.js'], ['timeline.html', 'timeline-page.js'], ['tracking.html', 'tracking-page.js'], ['resources.html', 'resources-page.js'], ['report.html', 'report-page.js'], ['data.html', 'data-page.js'], ['about.html', 'about-page.js']]) {
    const html = read(page) + renderHeader();
    assert.ok(html.includes(`src="js/${script}"`), page);
    for (const [, id] of (read(`js/${script}`) + read('js/app.js')).matchAll(/\$\('([^']+)'\)/g)) {
      assert.ok(html.includes(`id="${id}"`), `${page} ${id}`);
    }
  }
});

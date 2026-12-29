// 專案詳細頁：燈號可追溯、內容完整、看不到範圍外的資料
import test from 'node:test';
import assert from 'node:assert/strict';
import { data, extras, projects, today } from './helpers.js';
import { scopeFor } from '../js/access.js';
import { CONFIG, DEMO_HISTORY_START } from '../js/config.js';
import { parseDate, formatDate } from '../js/dates.js';
import { describeHealth, ruleOf } from '../js/describe.js';
import { DIMENSIONS, withHealth } from '../js/health.js';
import { dependencyState, historyDays, projectDetail, projectHistory, taskState } from '../js/project.js';
import * as view from '../js/detail-view.js';
import { renderNotifications } from '../js/shell-view.js';

const healthy = withHealth(projects, extras.allocations, today);
const user = (name) => extras.users.find((u) => u.name === name);
const as = (name) => scopeFor(user(name), healthy, extras);
const nameOf = (id) => extras.users.find((u) => u.id === id)?.name ?? '未設定';
const departmentName = (id) => extras.departments.find((d) => d.id === id)?.name ?? '未設定';
const boss = as('沈維倫');
const detail = (id, scope = boss) => projectDetail(scope, id, today);
const start = parseDate(DEMO_HISTORY_START);

function page(scope, id, who) {
  const d = detail(id, scope);
  return [
    view.renderIntro(d, departmentName),
    view.renderWhy(d.project),
    view.renderHealth(d.project),
    view.renderHistory(projectHistory(data, extras.logs, id, start, today)),
    view.renderTasks(d.project, today, who),
    view.renderIssues(d.issues, today, nameOf, departmentName),
    view.renderRisks(d.risks, today, nameOf),
    view.renderDecisions(scope, d.decisions, today, nameOf),
    view.renderDependencies(d.dependencies, id),
    view.renderMoney(scope, d.project),
    renderNotifications(d.logs, nameOf, '沒有更新紀錄。'),
  ].join('');
}

test('不存在或沒有權限的專案，得到同樣的結果', () => {
  assert.equal(detail('P99'), null);
  assert.equal(detail(undefined), null);
  assert.equal(detail('P04', as('張雅筑')), null);
  assert.ok(detail('P05', as('張雅筑')));
  assert.match(view.renderMissing('U15'), /projects\.html\?user=U15/);
});

test('每個燈號原因都附上規則，規則文字跟著設定改變', () => {
  for (const p of healthy) {
    const html = view.renderWhy(p);
    for (const r of p.reasons) assert.ok(html.includes(ruleOf(r.code)), `${p.id} ${r.code}`);
    assert.equal((html.match(/規則：/g) ?? []).length, p.reasons.length);
  }
  assert.match(ruleOf('behind'), /達 5 個百分點是黃燈，達 15 是紅燈/);
  assert.match(ruleOf('behind', { ...CONFIG, behindRed: 0.2 }), /達 20 是紅燈/);
  for (const code of CONFIG.priorityOrder) assert.ok(ruleOf(code), code);
});

test('兩種判斷並列，矛盾與未填都看得出來', () => {
  const p06 = view.renderWhy(healthy.find((p) => p.id === 'P06'));
  assert.match(p06, /正常[\s\S]*綠燈[\s\S]*紅燈[\s\S]*最終燈號[\s\S]*紅燈[\s\S]*矛盾/);
  assert.match(view.renderWhy(healthy.find((p) => p.id === 'P08')), /未填[\s\S]*不列入/);
  assert.match(view.renderWhy(healthy.find((p) => p.id === 'P01')), /沒有異常/);
});

test('六項健康度都有說明，且與燈號一致', () => {
  const say = (id, key) => describeHealth(healthy.find((p) => p.id === id), key);
  for (const p of healthy) for (const key of Object.keys(DIMENSIONS)) assert.ok(describeHealth(p, key), p.id + key);
  assert.equal(say('P05', 'schedule'), '落後 4 個百分點，還在容許範圍');
  assert.equal(say('P06', 'resource'), '5 人中有 2 人的總工作量超過 100%，最高 120%');
  assert.equal(say('P07', 'milestone'), '「門市主管簽核」已晚 11 天');
  assert.equal(say('P08', 'budget'), '預算或預估花費還沒填');
  assert.equal(say('P01', 'freshness'), '最近一次更新是 4 天前');
  assert.equal(say('P01', 'scope'), '還沒有這項資料');
});

test('燈號變化：每週一點，今天在最前面，專案開始前不列', () => {
  assert.deepEqual(historyDays(start, today).map(formatDate), ['2026-12-11', '2026-12-18', '2026-12-25', '2026-12-29']);
  assert.deepEqual(historyDays(today, today), [today]);
  const h = projectHistory(data, extras.logs, 'P06', start, today);
  assert.deepEqual(h.map((x) => x.overall), ['紅', '紅', '黃', '綠']);
  assert.equal(h[0].overall, healthy.find((p) => p.id === 'P06').overall);
  assert.equal(projectHistory(data, extras.logs, 'P08', start, today).length, 2);
  // 負責人比系統更早示警，最終燈號要反映出來
  const p02 = projectHistory(data, extras.logs, 'P02', start, today).at(-2);
  assert.deepEqual([p02.light, p02.reportedStatus, p02.overall], ['黃', '延誤', '紅']);
});

test('工作狀態：完成、逾期、等待、該開始、還沒開始', () => {
  const p = (id) => healthy.find((x) => x.id === id);
  const state = (id) => {
    const project = p(id.slice(0, 3));
    return taskState(project.tasks.find((t) => t.id === id), project.tasks, today)?.label;
  };
  assert.equal(state('P06-1.1'), '已完成');
  assert.equal(state('P06-2.1.1'), '已逾期 11 天');
  assert.equal(state('P06-2.1.2'), '進行中');
  assert.equal(state('P06-3.1'), '等「推播服務」「點數兌換頁」完成');
  assert.equal(state('P06-3.4'), '還沒開始');
  assert.equal(state('P06-2'), undefined);
  const idle = { type: '任務', actual: 0, lateDays: 0, predecessors: [], start: today, end: today + 5 };
  assert.equal(taskState(idle, [idle], today).label, '該開始了，還沒有進度');
});

test('工作項目：列出全部、保留兩個進度數字與調整原因', () => {
  for (const p of healthy) {
    const html = view.renderTasks(p, today, user('沈維倫'));
    assert.equal(html.match(/<tr/g).length, p.tasks.length, p.id);
  }
  const html = view.renderTasks(healthy.find((p) => p.id === 'P06'), today, user('羅俊賢'));
  assert.match(html, /開發者 95%，PJM 確認 70%/);
  assert.match(html, /調整原因：程式寫完，但點數計算仍有錯誤待修/);
  assert.match(html, /卡住「點數兌換頁」/);
  assert.equal(html.match(/你的工作/g).length, 2);
  assert.match(html, /實際 <span class="date">2026-11-20<\/span><\/span>/, '里程碑只寫一個日期');
});

test('跨專案關係：已逾期、日期衝突、沒問題、已完成', () => {
  const at = (from, to) => dependencyState({ from: { actual: 0, ...from }, to }, today).level;
  assert.equal(at({ end: today - 1 }, { start: today + 9 }), '紅');
  assert.equal(at({ end: today + 9 }, { start: today + 5 }), '黃');
  assert.equal(at({ end: today + 5 }, { start: today + 5 }), '綠');
  assert.equal(at({ end: today - 1, actual: 1 }, { start: today }), '綠');
  assert.equal(detail('P07').dependencies[0].level, '紅');
  assert.match(view.renderDependencies(detail('P07').dependencies, 'P07'), /「會員 App 2\.0」的「會員與點數服務」完成後，「試點營運」才能進行/);
});

test('風險帶有負責人與期限，沒有期限會寫未設定；已結案不顯示期限', () => {
  assert.match(view.renderRisks(detail('P07').risks, today, nameOf), /周怡君[\s\S]*已逾期 4 天/);
  assert.match(view.renderRisks(detail('P08').risks, today, nameOf), /期限<\/span> 未設定/);
  const solved = view.renderIssues(detail('P01').issues, today, nameOf, departmentName);
  assert.match(solved, /2026-12-17 解決/);
  assert.doesNotMatch(solved, /期限/);
});

test('更新紀錄包含專案、問題與決策，新的在前', () => {
  assert.deepEqual(detail('P03').logs.map((l) => l.id), ['L10', 'L11', 'L05', 'L06']);
});

test('每個人看得到的每一頁都完整，專案成員的頁面沒有金額與決策內容', () => {
  let pages = 0;
  for (const u of extras.users) {
    const scope = scopeFor(u, healthy, extras);
    for (const p of scope.projects) {
      const html = page(scope, p.id, u);
      assert.doesNotMatch(html, /undefined|null|NaN|\[object|Infinity/, `${u.name} ${p.id}`);
      if (u.role === '專案成員') {
        assert.doesNotMatch(html, /\d 萬|\d 元|決策者/, `${u.name} ${p.id}`);
        assert.match(html, /看不到金額[\s\S]*/);
      }
      pages++;
    }
  }
  assert.ok(pages > 50);
});

test('詳細頁把夾帶的網頁語法當成文字', () => {
  const bad = '<img src=x>';
  const d = detail('P06');
  const p = {
    ...d.project, id: bad, name: bad, department: bad, manager: bad, reportedStatus: bad,
    tasks: d.project.tasks.map((t) => ({
      ...t, name: bad, owner: bad, wbs: bad, history: t.history?.map((h) => ({ ...h, reason: bad })),
    })),
  };
  const evil = () => bad;
  const change = (list) => list.map((x) => ({ ...x, description: bad, question: bad, outcome: bad, status: bad, severity: bad, response: bad, note: bad }));
  const html = [
    view.renderIntro({ ...d, project: p }, evil), view.renderWhy(p), view.renderHealth(p),
    view.renderTasks(p, today, { name: bad }),
    view.renderHistory([{ day: today, overall: '紅', reasons: [{ label: bad }], reportedStatus: bad, actual: 0, planned: 0 }]),
    view.renderIssues(change(d.issues), today, evil, evil), view.renderRisks(change(d.risks), today, evil),
    view.renderDecisions(boss, change(d.decisions).map((x) => ({ ...x, decidedOn: today })), today, evil),
    view.renderDependencies(change(d.dependencies).map((x) => ({ ...x, from: { ...x.from, projectName: bad, taskName: bad } })), 'P07'),
    view.renderMissing(bad),
  ].join('');
  assert.ok(!html.includes('<img'));
});

// 人力與預算、週報。重點是數字和其他頁面一致
import test from 'node:test';
import assert from 'node:assert/strict';
import { data, extras, projects, today } from './helpers.js';
import { scopeFor } from '../js/access.js';
import { formatDate, parseDate } from '../js/dates.js';
import { workloads, withHealth } from '../js/health.js';
import { portfolioAsOf } from '../js/history.js';
import * as overview from '../js/overview.js';
import { departmentPeople } from '../js/roles.js';
import * as res from '../js/resources.js';
import * as resView from '../js/resources-view.js';
import { buildReport } from '../js/report.js';
import * as view from '../js/report-view.js';

const healthy = withHealth(projects, extras.allocations, today);
const as = (name) => scopeFor(extras.users.find((u) => u.name === name), healthy, extras);
const nameOf = (id) => extras.users.find((u) => u.id === id)?.name ?? '未設定';
const past = portfolioAsOf(data, extras.logs, today - 7);
const boss = as('沈維倫');
const loads = res.peopleLoads(boss, extras, today);
const report = (scope, before = past) => buildReport(scope, today, before, nameOf);

test('人力：第一欄是今天，之後是每個星期一', () => {
  assert.deepEqual(loads.days.map(formatDate).slice(0, 4), ['2026-12-29', '2027-01-04', '2027-01-11', '2027-01-18']);
  assert.equal(loads.days.length, 8);
  assert.equal(formatDate(res.loadDays(parseDate('2026-12-28'))[1]), '2027-01-04', '星期一');
  assert.equal(formatDate(res.loadDays(parseDate('2027-01-03'))[1]), '2027-01-04', '星期日');
});

test('人力：今天的數字和健康度、部門主管頁相同', () => {
  const direct = workloads(extras.allocations, today);
  for (const p of loads.people) assert.equal(p.loads[0], direct.get(p.id) ?? 0, p.name);
  assert.deepEqual(loads.overNow.map((p) => p.name), overview.chaseList(boss, extras, today).overloaded.map((o) => nameOf(o.userId)));
  const head = as('湯振邦');
  const own = new Map(res.peopleLoads(head, extras, today).people.map((p) => [p.name, p.loads[0]]));
  const listed = departmentPeople(head, extras.users, today);
  assert.equal(own.size, listed.length);
  for (const p of listed) assert.equal(own.get(p.name), p.total);
});

test('人力：每一週取最忙的一天，並找出之後才會超過的人', () => {
  const alloc = (userId, ratio, start, end) => ({ userId, projectId: 'A', ratio, start: parseDate(start), end: parseDate(end) });
  const scope = { user: { id: 'U1' }, people: 'all', loadsAreComplete: true, projects: [{ id: 'A', name: '甲' }],
    allocations: [alloc('U1', 0.8, '2026-12-01', '2027-01-31'), alloc('U1', 0.5, '2027-01-14', '2027-01-15')] };
  const users = [{ id: 'U1', name: '甲', role: '專案成員', departmentId: 'D' }, { id: 'U2', name: '乙', role: '專案成員', departmentId: 'D' }, { id: 'U3', name: '丙', role: '部門主管', departmentId: 'D' }];
  const r = res.peopleLoads(scope, { users, departments: [{ id: 'D', name: '部' }] }, today);
  assert.deepEqual(r.people.map((p) => p.name), ['甲', '乙'], '主管沒有分配工作就不列');
  assert.deepEqual(r.people[0].loads, [0.8, 0.8, 1.3, 0.8, 0.8, 0, 0, 0]);
  assert.deepEqual(r.overSoon.map((p) => [p.name, formatDate(p.from)]), [['甲', '2027-01-11']]);
  assert.deepEqual(r.free.map((p) => p.name), ['乙']);
  assert.deepEqual(res.departmentLoads(r.people), [{ name: '部', people: 2, average: 0.4, over: 0 }]);
});

test('人力：各角色只看得到自己的範圍，專案經理會說明數字不完整', () => {
  assert.deepEqual(res.peopleLoads(as('羅俊賢'), extras, today).people.map((p) => p.name), ['羅俊賢']);
  const manager = as('周怡君');
  const ids = new Set(extras.allocations.filter((a) => a.projectId === 'P07').map((a) => a.userId));
  assert.deepEqual(new Set(res.peopleLoads(manager, extras, today).people.map((p) => p.id)), ids);
  assert.match(resView.loadNote(manager), /只含你負責的專案/);
  assert.match(resView.loadNote(boss), /所有專案/);
});

test('預算：比例與差異正確，缺資料時不亂算，總數等於各列加總', () => {
  const rows = res.budgetRows(boss.projects);
  const of = (id) => rows.find((r) => r.project.id === id);
  assert.equal(rows[0].project.id, 'P04');
  assert.equal(of('P04').variance, 420000);
  assert.equal(of('P04').forecastShare, 1.15);
  assert.equal(of('P01').remaining, 400000);
  assert.deepEqual([of('P08').variance, of('P08').forecastShare], [null, null]);
  const sum = rows.reduce((n, r) => n + (r.variance ?? 0), 0);
  assert.equal(sum, overview.budgetOverview(boss.projects).variance);
  assert.equal(res.budgetRows([{ budget: 0, spent: 5, forecast: 5, reasons: [] }])[0].spentShare, null);
});

test('週報：數字與首頁相同', () => {
  for (const u of extras.users) {
    const scope = scopeFor(u, healthy, extras);
    const r = report(scope);
    const seen = new Set(scope.projects.map((p) => p.id));
    assert.deepEqual(r.counts, overview.kpis(scope.projects), u.name);
    assert.deepEqual(r.past, overview.kpis(past.filter((p) => seen.has(p.id))));
    assert.deepEqual(r.attention.map((a) => a.name), overview.attention(scope, today).map((a) => a.project.name));
    const d = overview.pendingDecisions(scope);
    assert.equal(r.decisions.length, d.mine.length + d.others.length);
    const m = overview.milestoneItems(scope, today);
    assert.equal(r.milestones.length, m.overdue.length + m.upcoming.length);
    if (scope.canSeeBudget) assert.deepEqual(r.budget, overview.budgetOverview(scope.projects));
  }
});

test('週報：燈號變化、這週完成與期間', () => {
  const r = report(boss);
  assert.equal(view.reportTitle(r), '專案週報 2026-12-23 至 2026-12-29');
  for (const c of r.changes) assert.notEqual(c.before, c.after);
  const changed = boss.projects.filter((p) => past.find((x) => x.id === p.id && x.overall !== p.overall));
  assert.deepEqual(r.changes.map((c) => c.name), changed.map((p) => p.name));
  assert.ok(r.changes.length > 0);
  assert.ok(r.done.every((x) => x.day >= r.from && x.day <= today));
  const earlier = buildReport(boss, parseDate('2026-12-22'), null, nameOf);
  assert.ok(earlier.done.some((x) => x.text.startsWith('已決定：同意設定每月上限')));
  assert.ok(earlier.done.some((x) => x.text.startsWith('解決問題：')));
});

test('週報：網頁與純文字的內容一致', () => {
  const r = report(boss);
  const html = view.renderReport(r);
  const text = view.reportText(r, '來源');
  for (const s of view.reportSections(r)) {
    for (const part of s.items.length ? s.items.flat() : [s.empty]) {
      assert.ok(text.includes(part) && html.includes(part), part);
    }
  }
  assert.match(text, /8 個專案中，4 個紅燈、3 個黃燈、1 個綠燈。最需要先處理「會員 App 2\.0」/);
  assert.match(text, /差異 \+/);
  assert.ok(text.endsWith('來源'));
});

test('週報：匯入的資料不寫燈號變化，也不和上週比較', () => {
  const r = report(boss, null);
  const all = view.renderReport(r) + view.reportText(r, '');
  assert.doesNotMatch(all, /燈號變化|上週|undefined|null|NaN/);
  assert.match(view.headline({ counts: { total: 0 }, attention: [] }), /沒有專案/);
});

test('兩頁對每位使用者都完整，成員看不到金額與決策，夾帶語法當成文字', () => {
  const drawLoads = (l) => resView.renderLoadSummary(l) + resView.renderLoadHead(l.days) + resView.renderLoadRows(l.people) + resView.renderDepartmentLoads(res.departmentLoads(l.people));
  for (const u of extras.users) {
    const scope = scopeFor(u, healthy, extras);
    const r = report(scope);
    const html = drawLoads(res.peopleLoads(scope, extras, today)) + view.renderReport(r) + view.reportText(r, '');
    assert.doesNotMatch(html, /undefined|null|NaN|Infinity|\[object/, u.name);
    if (u.role === '專案成員') assert.doesNotMatch(html, /\d 萬|等待決定|已決定/, u.name);
    else assert.doesNotMatch(resView.renderBudgetRows(res.budgetRows(scope.projects), u.id), /undefined|null|NaN|Infinity/);
  }
  const bad = '<img src=x>';
  const evilLoads = { ...loads, people: loads.people.map((p) => ({ ...p, name: bad, department: bad, now: [{ name: bad, ratio: 1 }] })), overNow: [{ name: bad }], overSoon: [{ name: bad, from: today }], free: [{ name: bad }] };
  const evil = { ...boss, projects: boss.projects.map((p) => ({ ...p, name: bad, manager: bad, department: bad })), decisions: boss.decisions.map((d) => ({ ...d, question: bad })) };
  assert.ok(!(drawLoads(evilLoads) + view.renderReport(report(evil)) + resView.renderBudgetRows(res.budgetRows(evil.projects), bad)).includes('<img'));
});

test('沒有人力資料時，不會說成沒有人超過 100%', async () => {
  const { renderChase } = await import('../js/home-view.js');
  const none = renderChase(overview.chaseList({ ...boss, allocations: [] }, extras, today), nameOf);
  assert.match(none, /沒有人力資料，無法判斷/);
  assert.doesNotMatch(none, /沒有人超過 100%/);
});

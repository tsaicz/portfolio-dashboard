// 新版首頁：最終健康度、六項指標、各區塊內容，以及不同角色看到的畫面
import test from 'node:test';
import assert from 'node:assert/strict';
import { data, extras, projects, today } from './helpers.js';
import { scopeFor } from '../js/access.js';
import { CONFIG } from '../js/config.js';
import { parseDate } from '../js/dates.js';
import { describeReason } from '../js/describe.js';
import { withHealth, workloads } from '../js/health.js';
import { portfolioAsOf } from '../js/history.js';
import { evaluatePortfolio, worst } from '../js/rules.js';
import { sortProjects, topIssues } from '../js/portfolio.js';
import * as o from '../js/overview.js';
import * as home from '../js/home-view.js';
import * as shell from '../js/shell-view.js';
import { renderLightRows } from '../js/html.js';

const view = { ...home, ...shell, renderLightRows };

const healthy = withHealth(projects, extras.allocations, today);
const as = (name) => scopeFor(extras.users.find((u) => u.name === name), healthy, extras);
const nameOf = (id) => extras.users.find((u) => u.id === id)?.name ?? '未設定';
const boss = as('沈維倫');
const health = (id) => healthy.find((p) => p.id === id).health;
const withReport = (id, reportedStatus) =>
  evaluatePortfolio(
    { ...data, projects: data.projects.map((p) => (p.id === id ? { ...p, reportedStatus } : p)) },
    today,
  );

test('最終健康度取較嚴重的一個；現有 8 個專案不變', () => {
  assert.equal(worst(['綠', '紅', '黃']), '紅');
  assert.equal(worst([null, undefined]), null);
  for (const p of projects) assert.equal(p.overall, p.light, p.id);
  const p01 = withReport('P01', '延誤').find((p) => p.id === 'P01');
  assert.deepEqual([p01.light, p01.overall], ['綠', '紅']);
  const p06 = withReport('P06', '正常').find((p) => p.id === 'P06');
  assert.equal(p06.overall, '紅', '回報正常不能蓋掉系統的紅燈');
});

test('只有負責人回報延誤時也列為紅燈，但排在系統找到原因的後面', () => {
  const list = withReport('P01', '延誤');
  assert.deepEqual(sortProjects(list).slice(0, 5).map((p) => p.id), ['P06', 'P07', 'P04', 'P02', 'P01']);
  const [only] = topIssues(list.filter((p) => p.id === 'P01'));
  assert.equal(only.code, 'reported');
  assert.match(describeReason(only.project, only.code), /負責人回報「延誤」/);
});

test('六項指標：沒有資料就是空的，不當成綠燈', () => {
  assert.ok(healthy.every((p) => p.health.scope === null));
  assert.equal(health('P08').budget, null);
  assert.deepEqual(health('P06'), { schedule: '紅', budget: '綠', milestone: '綠', resource: '紅', scope: null, freshness: '綠' });
  assert.equal(health('P07').milestone, '紅');
  assert.equal(health('P05').freshness, '黃');
  assert.equal(health('P04').budget, '紅');
  assert.equal(withHealth(projects, [], today)[0].health.resource, null);
});

test('資源指標：超過 100% 黃燈，達 120% 紅燈，跨專案合計，只算當天有效的', () => {
  const at = (...ratios) => {
    const list = ratios.map((ratio, i) => ({ userId: 'A', projectId: i ? 'P02' : 'P01', ratio, start: today, end: today }));
    return withHealth(projects, list, today)[0].health.resource;
  };
  assert.deepEqual([at(1), at(0.5, 0.5), at(0.6, 0.41), at(0.6, 0.5), at(0.7, 0.5)], ['綠', '綠', '黃', '黃', '紅']);
  assert.equal(workloads([{ userId: 'A', ratio: 1, start: today + 1, end: today + 9 }], today).size, 0);
  assert.equal(workloads(extras.allocations, today).get('U32'), 1.2);
});

test('數量統計，並和 7 天前比較；已完成的不重複計算', () => {
  const now = o.kpis(boss.projects);
  const past = o.kpis(portfolioAsOf(data, extras.logs, today - CONFIG.recentDays));
  assert.deepEqual(now, { total: 8, 紅: 4, 黃: 3, 綠: 1, finished: 0 });
  assert.deepEqual(past, { total: 8, 紅: 3, 黃: 3, 綠: 2, finished: 0 });
  assert.match(view.renderKpis(now, past), /比 7 天前多 1 個[\s\S]*已完成/);
  assert.deepEqual(o.kpis([{ overall: '綠', finished: true }]), { total: 1, 紅: 0, 黃: 0, 綠: 0, finished: 1 });
});

test('各部門燈號包含參與的專案；指標統計加總等於專案數', () => {
  const rows = o.departmentLights(boss, extras.departments);
  assert.deepEqual(rows[0], { name: '資訊部', counts: { 紅: 4, 黃: 3, 綠: 1, 無: 0 } });
  assert.equal(rows.length, 8, '沒有專案的部門不列出');
  for (const { counts } of o.dimensionLights(boss.projects)) {
    assert.equal(Object.values(counts).reduce((a, b) => a + b), 8);
  }
});

test('最該處理：對應到正確的問題、負責人、期限、決策與跨專案影響', () => {
  const list = o.attention(boss, today);
  assert.deepEqual(
    list.map((a) => [a.project.id, a.issue.id, a.decision.id, a.departments, a.affects]),
    [['P06', 'I01', 'C05', 4, ['門市自助結帳試點']], ['P07', 'I04', 'C02', 3, []], ['P04', 'I03', 'C01', 3, []]],
  );
  const html = view.renderAttention(list, today, nameOf);
  assert.match(html, /負責人<\/dt><dd>羅俊賢/);
  assert.match(html, /2026-12-31 <span class="muted">還有 2 天/);
  assert.match(html, /與燈號矛盾/);
  assert.equal(view.attentionTitle(3), '本週最該處理的 3 件事');
  assert.equal(view.attentionTitle(o.attention(as('羅俊賢'), today).length), '本週最該處理的 1 件事');
  assert.equal(view.attentionTitle(0), '本週最該處理的事');
  const solved = { ...boss, issues: boss.issues.map((i) => ({ ...i, status: '已解決' })) };
  const [first] = o.attention(solved, today);
  assert.equal(first.issue, null);
  assert.match(view.renderAttention([first], today, nameOf), /李冠廷[\s\S]*未設定/);
});

test('到期事項：逾期、7 天內、之後的里程碑，互不重複且不含已結案', () => {
  const d = o.dueItems(boss, today);
  assert.deepEqual([d.overdue.length, d.soon.length, d.milestones.length], [6, 10, 2]);
  assert.ok(d.overdue.every((x) => x.due < today));
  assert.ok(d.soon.every((x) => x.due >= today && x.due <= today + 7));
  assert.deepEqual(d.milestones.map((x) => x.title), ['正式上線', '範圍確認']);
  const titles = [...d.overdue, ...d.soon].map((x) => x.title);
  assert.ok(!titles.some((t) => /重複頁面|限制每月對話用量/.test(t)));
  const html = view.renderDue(d, today, nameOf, CONFIG);
  assert.match(html, /已逾期 11 天/);
  assert.match(html, /再看 6 項/);
  assert.match(view.renderDue({ overdue: [], soon: [], milestones: [] }, today, nameOf, CONFIG), /沒有逾期的事項/);
});

test('預算只加總資料完整的專案，並說明漏了誰', () => {
  const b = o.budgetOverview(boss.projects);
  assert.deepEqual([b.budget, b.spent, b.forecast, b.variance], [15700000, 9450000, 16074000, 374000]);
  assert.deepEqual(b.missing, ['資料平台規劃']);
  assert.equal(b.rows[0].name, '財務系統升級');
  const html = view.renderBudget(boss, b);
  assert.match(html, /1,570 萬/);
  assert.match(html, /\+37\.4 萬（\+2\.4%）/);
  assert.match(html, /不含還沒填預算的：資料平台規劃/);
});

test('通知只列最近 7 天，新的在前，並用白話寫', () => {
  const logs = o.recentLogs(boss, today);
  assert.deepEqual(logs.map((l) => l.id), ['L12', 'L08', 'L09', 'L10', 'L11']);
  assert.match(view.renderNotifications(logs, nameOf), /周怡君把PJM回報狀態從「正常」改成「有風險」/);
  assert.match(view.renderNotifications([], nameOf), /沒有更新/);
  const old = o.recentLogs(boss, parseDate('2026-12-18'));
  assert.match(view.renderNotifications(old, nameOf), /從「295 萬」改成「322 萬」/);
});

test('專案成員的整個畫面都沒有金額與決策', () => {
  for (const user of extras.users.filter((u) => u.role === '專案成員')) {
    const s = scopeFor(user, healthy, extras);
    const html = [
      view.renderNotifications(o.recentLogs(s, today), nameOf),
      view.renderAttention(o.attention(s, today), today, nameOf),
      view.renderDue(o.dueItems(s, today), today, nameOf, CONFIG),
      view.renderBudget(s, o.budgetOverview(s.projects)),
      view.renderRows(s.projects),
    ].join('');
    assert.doesNotMatch(html, /\d 萬|等待決定|決策/, user.name);
    assert.match(html, /看不到金額/);
  }
});

test('每一位使用者都能畫出完整首頁，沒有破損文字', () => {
  for (const user of extras.users) {
    const s = scopeFor(user, healthy, extras);
    const html = [
      view.renderKpis(o.kpis(s.projects), o.kpis(s.projects)),
      view.renderLightRows(o.departmentLights(s, extras.departments)),
      view.renderLightRows(o.dimensionLights(s.projects)),
      view.renderGaps(o.progressGaps(s.projects)),
      view.renderAttention(o.attention(s, today), today, nameOf),
      view.renderDue(o.dueItems(s, today), today, nameOf, CONFIG),
      view.renderBudget(s, o.budgetOverview(s.projects)),
      view.renderNotifications(o.recentLogs(s, today), nameOf),
    ].join('');
    assert.doesNotMatch(html, /undefined|null|NaN|\[object/, user.name);
  }
  assert.equal(view.renderUserOptions(extras.users).match(/<option /g).length, 33);
});

test('新區塊也會把夾帶的網頁語法當成文字', () => {
  const bad = '<img src=x>';
  const s = {
    ...boss,
    projects: boss.projects.map((p) => ({ ...p, name: bad })),
    issues: boss.issues.map((i) => ({ ...i, description: bad, severity: '高' })),
    decisions: boss.decisions.map((d) => ({ ...d, question: bad })),
    logs: boss.logs.map((l) => ({ ...l, reason: bad, before: bad, after: bad, field: bad })),
  };
  const evil = () => bad;
  const html = [
    view.renderAttention(o.attention(s, today), today, evil),
    view.renderDue(o.dueItems(s, today), today, evil, CONFIG),
    view.renderBudget(s, o.budgetOverview(s.projects)),
    view.renderNotifications(o.recentLogs(s, today), evil),
    view.renderGaps(o.progressGaps(s.projects)),
    view.renderLightRows([{ name: bad, counts: { 紅: 1 } }]),
    view.renderUserOptions([{ id: bad, name: bad, role: 'PMO' }]),
  ].join('');
  assert.ok(!html.includes('<img'));
});

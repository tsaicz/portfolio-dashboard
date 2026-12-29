// 風險、問題與決策頁
import test from 'node:test';
import assert from 'node:assert/strict';
import { extras, projects, today } from './helpers.js';
import { scopeFor } from '../js/access.js';
import { withHealth } from '../js/health.js';
import * as t from '../js/tracking.js';
import { renderProjectOptions, renderTimings, renderTracking } from '../js/tracking-view.js';

const healthy = withHealth(projects, extras.allocations, today);
const as = (name) => scopeFor(extras.users.find((u) => u.name === name), healthy, extras);
const nameOf = (id) => extras.users.find((u) => u.id === id)?.name ?? '未設定';
const boss = as('沈維倫');
const items = t.trackingItems(boss, extras, today);
const find = (wanted) => t.filterTracking(items, wanted).map((x) => x.id);
const one = (id) => items.find((x) => x.id === id);

test('風險、問題、決策全部都在，不多也不少', () => {
  assert.equal(items.length, 10 + 8 + 6);
  assert.equal(new Set(items.map((x) => x.id)).size, 24);
  assert.equal(find({}).length, 22, '預設不列已結案');
  assert.deepEqual(find({ status: 'closed' }), ['C06', 'I06']);
  assert.equal(find({ status: 'all' }).length, 24);
});

test('期限近的在前，沒有期限的在最後，已結案的更後面', () => {
  const open = items.filter((x) => !x.closed);
  const dues = open.map((x) => x.due ?? Infinity);
  assert.deepEqual(dues, [...dues].sort((a, b) => a - b || 0));
  assert.equal(open.at(-1).id, 'R10');
  assert.ok(items.slice(-2).every((x) => x.closed));
});

test('期限分組與按鈕上的數量一致', () => {
  assert.deepEqual(find({ timing: 'late' }), ['R09', 'R02', 'I02', 'C03']);
  assert.deepEqual(find({ timing: 'missing' }), ['R10']);
  const counts = t.timingCounts(items, {});
  assert.deepEqual(counts, { '': 22, late: 4, soon: find({ timing: 'soon' }).length, missing: 1 });
  assert.ok(items.filter((x) => x.timing === 'soon').every((x) => x.due >= today && x.due <= today + 7));
  assert.equal(t.timingCounts(items, { kind: '風險' }).late, 2);
});

test('缺負責人或期限會標出來，已結案的不再要求補', () => {
  const user = extras.users[0];
  const scope = {
    user, projects: [{ id: 'A', name: '甲', tasks: [], risks: [{ id: 'R', projectId: 'A', description: '風險', severity: '高', status: '未解決', response: '' }] }],
    riskFollowups: [], logs: [],
    issues: [{ id: 'I', projectId: 'A', description: '問題', severity: '高', status: '已解決', ownerId: '', due: null, resolvedOn: null, raisedBy: 'D01', handledBy: 'D01' }],
    decisions: [{ id: 'C', projectId: 'A', question: '決策', status: '待決', deciderId: '', due: null, outcome: '' }],
  };
  const list = t.trackingItems(scope, extras, today);
  const missing = Object.fromEntries(list.map((x) => [x.id, x.missing]));
  assert.deepEqual(missing, { R: ['負責人', '期限'], I: [], C: ['決策者', '期限'] });
  const html = renderTracking(list, today, nameOf, 'U01');
  assert.match(html, /還沒填負責人[\s\S]*還沒填期限[\s\S]*還沒填決策者/);
  assert.match(html, /因應方式：未填/);
  assert.doesNotMatch(html, /undefined|null|NaN/);
});

test('搜尋與篩選可以同時使用', () => {
  assert.deepEqual(find({ q: '點數' }).sort(), ['C05', 'I01', 'I08', 'R07']);
  assert.deepEqual(find({ q: '周怡君', kind: '問題' }), ['I04']);
  assert.deepEqual(find({ project: 'P07', kind: '決策' }), ['C02']);
  assert.deepEqual(find({ department: '通路部' }).sort(), ['C02', 'I04', 'R09']);
  assert.deepEqual(find({ kind: '問題', department: '資訊部' }).sort(), ['I01', 'I07', 'I08'], '問題看處理部門');
  assert.deepEqual(find({ q: '不存在' }), []);
});

test('問題和決策互相對得起來，決策保留結論與日期', () => {
  assert.deepEqual(one('I01').decisions.map((x) => x.question), ['點數功能要不要延到下一版再上架']);
  assert.equal(one('I01').task, '會員與點數服務');
  assert.equal(one('C05').because, one('I01').title);
  const html = renderTracking([one('C06'), one('I06'), one('I01')], today, nameOf, 'U01');
  assert.match(html, /決定：同意設定每月上限[\s\S]*2026-12-22 決定/);
  assert.match(html, /2026-12-17 解決/);
  assert.match(html, /產品部提出，資訊部處理/);
  assert.match(html, /1 次更新[\s\S]*李冠廷把狀態從「未解決」改成「處理中」[\s\S]*原因：已找到/);
});

test('每位使用者只看到範圍內的項目；成員看不到決策', () => {
  for (const u of extras.users) {
    const scope = scopeFor(u, healthy, extras);
    const list = t.trackingItems(scope, extras, today);
    const seen = new Set(scope.projects.map((p) => p.id));
    assert.ok(list.every((x) => seen.has(x.projectId)), u.name);
    const html = renderTracking(list, today, nameOf, u.id);
    assert.doesNotMatch(html, /undefined|null|NaN|\[object/, u.name);
    if (u.role !== '專案成員') continue;
    assert.ok(!t.trackingOptions(list).kind.includes('決策'));
    assert.doesNotMatch(html, /等待決定|已決定/, u.name);
  }
});

test('資料夾帶的語法當成文字', () => {
  const bad = '"><img src=x>';
  const evil = items.map((x) => ({ ...x, title: bad, projectId: bad, projectName: bad, severity: bad, status: bad, owner: bad, department: bad, response: bad, outcome: bad, raisedBy: 'x' + bad, task: bad, because: bad, decisions: [{ question: bad, status: bad }], logs: [{ date: today, userId: '', field: bad, before: bad, after: bad, reason: bad }] }));
  assert.ok(!(renderTracking(evil, today, () => bad, bad) + renderProjectOptions([[bad, bad]])).includes('<img'));
  assert.match(renderTimings({ '': 5, late: 1, soon: 2, missing: 0 }, 'late'), /value="late" checked><span>已逾期 1/);
});

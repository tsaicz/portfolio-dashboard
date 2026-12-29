// 五種角色各自看得到什麼、看不到什麼
import test from 'node:test';
import assert from 'node:assert/strict';
import { extras, projects } from './helpers.js';
import { scopeFor } from '../js/access.js';
import { describeReason } from '../js/describe.js';

const as = (name) => scopeFor(extras.users.find((u) => u.name === name), projects, extras);
const ids = (list) => list.map((x) => x.id);
const ALL = ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08'];

test('高階主管與 PMO 看得到全部', () => {
  for (const name of ['沈維倫', '江若寧']) {
    const s = as(name);
    assert.deepEqual(ids(s.projects), ALL);
    assert.equal(s.projects[0].budget, 1200000);
    assert.equal(s.allocations.length, extras.allocations.length);
    assert.equal(s.issues.length, 8);
    assert.equal(s.decisions.length, 6);
    assert.equal(s.logs.length, 12);
    assert.equal(s.dependencies.length, 3);
  }
});

test('部門主管看得到主責與參與的專案，以及自己部門的人', () => {
  assert.deepEqual(ids(as('夏詠晴').projects), ['P05']);
  assert.deepEqual(ids(as('尤思涵').projects), ['P06', 'P07']);
  assert.deepEqual(ids(as('湯振邦').projects), ALL);
  const s = as('方怡安');
  assert.deepEqual(ids(s.projects), ['P01', 'P03', 'P06']);
  assert.deepEqual([...new Set(s.allocations.map((a) => a.userId))], ['U11', 'U19']);
  assert.ok(s.allocations.some((a) => a.projectId === 'P06'), '包含支援其他部門的人力');
});

test('專案經理只看得到自己負責的專案', () => {
  const s = as('吳建宏');
  assert.deepEqual(ids(s.projects), ['P04']);
  assert.deepEqual(ids(s.issues), ['I03']);
  assert.deepEqual(ids(s.decisions), ['C01']);
  assert.ok(s.allocations.every((a) => a.projectId === 'P04'));
  assert.deepEqual([...new Set(s.logs.map((l) => l.targetId))].sort(), ['I03', 'P04']);
  assert.deepEqual(ids(as('林子晴').projects), ['P01'], '只是支援的專案不算自己負責');
});

test('專案成員只看得到有分配的專案，看不到金額與決策', () => {
  const s = as('羅俊賢');
  assert.deepEqual(ids(s.projects), ['P03', 'P06']);
  assert.ok(s.allocations.every((a) => a.userId === 'U32'));
  assert.deepEqual(s.decisions, []);
  assert.ok(s.logs.every((l) => l.targetType !== '決策' && l.field !== '預估完工花費'));
  const p04 = as('簡志明').projects.find((p) => p.id === 'P04');
  assert.deepEqual([p04.budget, p04.spent, p04.forecast, p04.overrun], [null, null, null, null]);
  assert.equal(p04.light, '紅', '燈號本身不變');
  const say = p04.reasons.map((r) => describeReason(p04, r.code)).join();
  assert.equal(say, '預估完工花費超過預算');
  const p08 = as('賴思穎').projects[0];
  assert.match(describeReason(p08, 'incomplete'), /預算、預估完工花費$/);
});

test('不洩漏範圍外的內容：跨專案依賴的另一端只有基本資訊', () => {
  const [d] = as('周怡君').dependencies;
  assert.equal(d.from.projectName, '會員 App 2.0');
  assert.deepEqual(Object.keys(d.from).sort(), ['actual', 'end', 'projectId', 'projectName', 'start', 'taskId', 'taskName']);
  assert.equal(as('張雅筑').dependencies.length, 0);
});

test('每種角色的問題、決策、風險都只屬於看得到的專案', () => {
  for (const u of extras.users) {
    const s = scopeFor(u, projects, extras);
    assert.ok(s.projects.length > 0, u.name);
    const seen = new Set(ids(s.projects));
    const risks = new Set(s.projects.flatMap((p) => ids(p.risks)));
    for (const x of [...s.issues, ...s.decisions, ...s.projectDepartments]) assert.ok(seen.has(x.projectId), u.name);
    for (const r of s.riskFollowups) assert.ok(risks.has(r.riskId), u.name);
  }
});

test('不認得的角色或沒有使用者時，什麼都看不到', () => {
  for (const user of [{ id: 'X', name: '林子晴', departmentId: 'D01', role: '訪客' }, undefined]) {
    const s = scopeFor(user, projects, extras);
    for (const key of ['projects', 'allocations', 'issues', 'decisions', 'riskFollowups', 'dependencies', 'logs', 'projectDepartments']) {
      assert.deepEqual(s[key], [], key);
    }
    assert.equal(s.canSeeBudget, false);
  }
});

test('隱藏金額不會改到原本的資料', () => {
  as('簡志明');
  assert.equal(projects.find((p) => p.id === 'P04').budget, 2800000);
});

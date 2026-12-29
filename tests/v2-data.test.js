// V2 新增資料：彼此對得起來，也和原有資料一致
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { data, extras, projects, today } from './helpers.js';
import { shiftDataset } from '../js/model.js';
import { lightHistory, portfolioAsOf } from '../js/history.js';
import { parseDate } from '../js/dates.js';
import { DEMO_HISTORY_START } from '../js/config.js';
import { ROLES } from '../js/access.js';

const day = parseDate;
const ids = (list) => new Set(list.map((x) => x.id));
const userById = new Map(extras.users.map((u) => [u.id, u]));
const userByName = new Map(extras.users.map((u) => [u.name, u]));
const deptById = new Map(extras.departments.map((d) => [d.id, d]));
const taskById = new Map(data.tasks.map((t) => [t.id, t]));
const involved = (projectId) =>
  extras.projectDepartments.filter((d) => d.projectId === projectId).map((d) => d.departmentId);

test('原有資料檔一個位元都沒有改變', () => {
  const hash = (f) =>
    createHash('sha256').update(readFileSync(new URL(`../data/${f}`, import.meta.url))).digest('hex');
  const saved = JSON.parse(readFileSync(new URL('./original-data.json', import.meta.url), 'utf8'));
  assert.equal(Object.keys(saved).length, 6);
  for (const [file, value] of Object.entries(saved)) assert.equal(hash(file), value, file);
});

test('代碼不重複，姓名不重複', () => {
  for (const key of ['departments', 'users', 'issues', 'decisions', 'logs']) {
    assert.equal(ids(extras[key]).size, extras[key].length, key);
  }
  assert.equal(userByName.size, extras.users.length);
});

test('使用者：角色都認得，原有負責人都有帳號，每個部門的主管屬於該部門', () => {
  for (const u of extras.users) {
    assert.ok(ROLES[u.role], u.name);
    assert.ok(deptById.has(u.departmentId), u.name);
  }
  for (const role of Object.keys(ROLES)) assert.ok(extras.users.some((u) => u.role === role), role);
  for (const p of data.projects) assert.equal(userByName.get(p.manager)?.role, '專案經理', p.manager);
  for (const t of data.tasks) if (t.owner) assert.ok(userByName.has(t.owner), t.owner);
  for (const d of extras.departments) assert.equal(userById.get(d.headId).departmentId, d.id, d.name);
});

test('每個專案剛好一個主責部門，與原資料一致，並有參與部門', () => {
  for (const p of data.projects) {
    const rows = extras.projectDepartments.filter((d) => d.projectId === p.id);
    const lead = rows.filter((d) => d.part === '主責');
    assert.equal(lead.length, 1, p.id);
    assert.equal(deptById.get(lead[0].departmentId).name, p.department);
    assert.ok(rows.length > 1, p.id);
    assert.equal(new Set(involved(p.id)).size, rows.length, p.id);
    assert.ok(rows.every((d) => deptById.has(d.departmentId) && ['主責', '參與'].includes(d.part)));
  }
  for (const t of data.tasks) {
    if (t.owner) assert.ok(involved(t.projectId).includes(userByName.get(t.owner).departmentId), t.id);
  }
});

test('人力：部門有參與該專案，並涵蓋每個人未完成的工作期間', () => {
  for (const a of extras.allocations) {
    assert.ok(involved(a.projectId).includes(userById.get(a.userId).departmentId), a.userId + a.projectId);
    assert.ok(a.ratio > 0 && a.ratio <= 1 && a.start <= a.end);
  }
  for (const p of projects) {
    for (const t of p.tasks.filter((x) => x.type === '任務' && x.actual < 1)) {
      const user = userByName.get(t.owner);
      assert.ok(
        extras.allocations.some(
          (a) => a.userId === user.id && a.projectId === p.id && a.start <= t.start && a.end >= t.end,
        ),
        `${t.id} ${t.owner}`,
      );
    }
  }
});

test('風險、問題、決策：代碼都對得上，負責人與狀態合理', () => {
  assert.deepEqual(extras.riskFollowups.map((r) => r.riskId), data.risks.map((r) => r.id));
  for (const r of extras.riskFollowups) assert.ok(userById.has(r.ownerId), r.riskId);
  for (const i of extras.issues) {
    assert.equal(taskById.get(i.taskId).projectId, i.projectId, i.id);
    assert.ok(userById.has(i.ownerId) && i.due !== null, i.id);
    assert.ok(deptById.has(i.raisedBy) && involved(i.projectId).includes(i.handledBy), i.id);
    assert.ok(['高', '中', '低'].includes(i.severity), i.id);
    assert.ok(['未解決', '處理中', '已解決'].includes(i.status), i.id);
    assert.equal(i.status === '已解決', i.resolvedOn !== null, i.id);
  }
  for (const d of extras.decisions) {
    assert.ok(data.projects.some((p) => p.id === d.projectId) && userById.has(d.deciderId), d.id);
    if (d.issueId) assert.equal(extras.issues.find((i) => i.id === d.issueId).projectId, d.projectId, d.id);
    assert.equal(d.status === '已決', d.decidedOn !== null && d.outcome !== '', d.id);
  }
});

test('重要資料都有建立者、更新者、日期與來源', () => {
  for (const key of ['riskFollowups', 'issues', 'decisions']) {
    for (const x of extras[key]) {
      assert.ok(userById.has(x.createdBy) && userById.has(x.updatedBy) && x.source, key);
      assert.ok(x.createdOn <= x.updatedOn && x.updatedOn <= today, `${key} ${x.id ?? x.riskId}`);
    }
  }
});

test('跨專案依賴真的跨專案，且不影響原有燈號', () => {
  for (const d of extras.dependencies) {
    assert.ok(taskById.has(d.from) && taskById.has(d.to));
    assert.notEqual(taskById.get(d.from).projectId, taskById.get(d.to).projectId);
  }
});

test('更新紀錄前後連貫，最後一筆等於現在的資料', () => {
  const last = new Map();
  for (const l of extras.logs) {
    assert.ok(userById.has(l.userId) && l.reason && l.date <= today, l.id);
    const key = [l.targetType, l.targetId, l.field].join('|');
    if (last.has(key)) {
      assert.equal(last.get(key).after, l.before, l.id);
      assert.ok(last.get(key).date <= l.date, l.id);
    }
    last.set(key, l);
  }
  const now = {
    '專案|PJM回報狀態': (id) => data.projects.find((p) => p.id === id).reportedStatus,
    '專案|預估完工花費': (id) => String(data.projects.find((p) => p.id === id).forecast),
    '問題|狀態': (id) => extras.issues.find((i) => i.id === id).status,
    '決策|狀態': (id) => extras.decisions.find((d) => d.id === id).status,
  };
  for (const l of last.values()) {
    assert.equal(now[`${l.targetType}|${l.field}`](l.targetId), l.after, l.id);
  }
});

test('示範文字不含寫死的日期，平移後才不會矛盾', () => {
  const texts = [
    ...extras.issues.map((i) => i.description),
    ...extras.decisions.flatMap((d) => [d.question, d.outcome]),
    ...extras.logs.map((l) => l.reason),
    ...extras.dependencies.map((d) => d.note),
  ];
  for (const t of texts) assert.doesNotMatch(t, /\d{4}-\d|\d+\s*月|\d+\s*\/\s*\d+|月底|月初/, t);
});

test('歷史回溯：今天等於現況，過去能看出惡化過程，且不改動原資料', () => {
  const strip = (list) => list.map((p) => [p.id, p.light, p.reasons, p.actual, p.planned]);
  const before = structuredClone(data);
  assert.deepEqual(strip(portfolioAsOf(data, extras.logs, today)), strip(projects));
  const days = [DEMO_HISTORY_START, '2026-12-18', '2026-12-25', '2026-12-29'].map(day);
  const trend = (id) => lightHistory(data, extras.logs, id, days).map((h) => h.light).join('');
  assert.equal(trend('P02'), '黃黃紅紅');
  assert.equal(trend('P04'), '黃紅紅紅');
  assert.equal(trend('P06'), '綠黃紅紅');
  assert.equal(trend('P07'), '綠綠黃紅');
  assert.equal(trend('P08'), '黃黃', '還沒開始的日期不列出');
  const forecast = (d) => portfolioAsOf(data, extras.logs, day(d)).find((p) => p.id === 'P04').forecast;
  assert.deepEqual(['2026-12-10', '2026-12-11', '2026-12-17', '2026-12-18'].map(forecast), [2800000, 2950000, 2950000, 3220000]);
  assert.deepEqual(data, before);
});

test('同一天改兩次，也能正確還原', () => {
  const log = (date, before, after) => ({ targetType: '專案', targetId: 'P01', field: '預估完工花費', date, before, after });
  const logs = [log(today, '1', '2'), log(today, '2', '1180000')];
  assert.equal(portfolioAsOf(data, logs, today - 1).find((p) => p.id === 'P01').forecast, 1);
});

test('新增資料的日期也會跟著平移', () => {
  const moved = shiftDataset(extras, 40);
  assert.equal(moved.issues[0].due, extras.issues[0].due + 40);
  assert.equal(moved.logs[0].date, extras.logs[0].date + 40);
  assert.equal(moved.allocations[0].end, extras.allocations[0].end + 40);
  assert.equal(moved.riskFollowups.at(-1).due, null);
  const old = shiftDataset(data, 40);
  const lights = (list) => list.map((p) => p.id + p.light);
  assert.deepEqual(
    lights(portfolioAsOf(old, moved.logs, day('2026-12-18') + 40)),
    lights(portfolioAsOf(data, extras.logs, day('2026-12-18'))),
  );
});

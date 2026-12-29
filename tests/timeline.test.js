// 時程頁：時間軸、每一條的位置、篩選與跨專案等待
import test from 'node:test';
import assert from 'node:assert/strict';
import { extras, projects, today } from './helpers.js';
import { scopeFor } from '../js/access.js';
import { formatDate, parseDate } from '../js/dates.js';
import { withHealth } from '../js/health.js';
import { sortProjects } from '../js/portfolio.js';
import * as t from '../js/timeline.js';
import { renderAxis, renderChoices, renderTimeline } from '../js/timeline-view.js';

const healthy = withHealth(projects, extras.allocations, today);
const as = (name) => scopeFor(extras.users.find((u) => u.name === name), healthy, extras);
const boss = as('沈維倫');
const d = parseDate;
const axis = t.timelineAxis(boss.projects, today);
const rows = (show, scope = boss) => t.timelineRows(scope.projects, scope, today, show);
const ids = (list) => list.map((r) => r.project.id);
const item = (o) => ({ start: d('2026-12-01'), end: d('2026-12-10'), actual: 0.5, actualStart: d('2026-12-01'), actualEnd: null, ...o });
const text = (s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v && v.map(formatDate).join('~')]));

test('時間軸從月初到月底，包含全部日期與今天，跨年也正確', () => {
  assert.equal(formatDate(axis.start), '2026-10-01');
  assert.equal(formatDate(axis.end), '2027-03-01');
  assert.deepEqual(axis.months.map((m) => `${m.year}-${m.month}`), ['2026-10', '2026-11', '2026-12', '2027-1', '2027-2']);
  assert.equal(t.position(axis, axis.start), 0);
  assert.equal(t.position(axis, axis.end), 1);
  const later = t.timelineAxis(boss.projects, d('2027-06-15'));
  assert.equal(formatDate(later.end), '2027-07-01');
  const empty = t.timelineAxis([], d('2026-12-29'));
  assert.deepEqual([empty.start, empty.end].map(formatDate), ['2026-12-01', '2027-01-01']);
});

test('計畫、實際、逾期三段', () => {
  const s = (o) => text(t.spans(item(o), today));
  assert.deepEqual(s({}), { plan: '2026-12-01~2026-12-10', actual: '2026-12-01~2026-12-10', late: '2026-12-11~2026-12-29' });
  assert.deepEqual(s({ actual: 0, actualStart: null }), { plan: '2026-12-01~2026-12-10', actual: null, late: '2026-12-11~2026-12-29' });
  assert.deepEqual(s({ end: today }), { plan: '2026-12-01~2026-12-29', actual: '2026-12-01~2026-12-29', late: null }, '到期當天不算逾期');
  assert.deepEqual(s({ actual: 1, actualEnd: d('2026-12-08') }), { plan: '2026-12-01~2026-12-10', actual: '2026-12-01~2026-12-08', late: null });
  assert.deepEqual(s({ actual: 1, actualEnd: d('2026-12-12') }), { plan: '2026-12-01~2026-12-10', actual: '2026-12-01~2026-12-10', late: '2026-12-11~2026-12-12' });
  assert.deepEqual(s({ actual: 1 }).late, null, '完成但沒填完成日，不當成逾期');
  assert.deepEqual(s({ start: today + 3, end: today + 9, actual: 0, actualStart: null }).actual, null);
});

test('逾期段的長度和燈號規則算出的逾期天數相同', () => {
  let checked = 0;
  for (const r of rows('')) {
    for (const { task, spans } of r.tasks) {
      if (task.lateDays === undefined || task.actual >= 1) continue;
      assert.equal(spans.late ? spans.late[1] - spans.late[0] + 1 : 0, task.lateDays, task.id);
      checked += 1;
    }
  }
  assert.ok(checked > 20);
});

test('每個專案列出全部工作與里程碑，所有圖形都在範圍內', () => {
  for (const r of rows('')) {
    assert.deepEqual(r.tasks.map((x) => x.task.id), r.project.tasks.map((x) => x.id));
    const all = [r.spans, ...r.tasks.map((x) => x.spans)].flatMap(Object.values).filter(Boolean);
    for (const [from, to] of all) assert.ok(axis.start <= from && from <= to && to < axis.end);
  }
  const p07 = rows('').find((r) => r.project.id === 'P07');
  assert.deepEqual(p07.milestones.map((m) => [m.name, m.state]), [['門市主管簽核', 'late'], ['試點檢討', 'open']]);
});

test('只看逾期或還沒完成的工作，並保留上層標題', () => {
  assert.deepEqual(ids(rows('late')).sort(), ['P06', 'P07']);
  const p06 = rows('late').find((r) => r.project.id === 'P06');
  assert.deepEqual(p06.tasks.map((x) => x.task.id), ['P06-2', 'P06-2.1', 'P06-2.1.1']);
  assert.ok(rows('open').every((r) => r.tasks.every((x) => x.task.actual < 1)));
  assert.equal(rows('open').length, 8);
});

test('排列方式', () => {
  const sorted = sortProjects(boss.projects);
  assert.deepEqual(t.orderProjects(sorted, 'light'), sorted);
  const ends = t.orderProjects(sorted, 'end').map((p) => p.end);
  assert.deepEqual(ends, [...ends].sort((a, b) => a - b));
  const names = t.orderProjects([{ department: '甲' }, { department: '乙' }, { department: '甲' }], 'department').map((p) => p.department);
  assert.deepEqual(names, ['甲', '甲', '乙']);
});

test('跨專案等待：有問題的在前，工作上標出誰等誰', () => {
  const list = t.crossDependencies(boss, today);
  assert.equal(list.length, 3);
  assert.equal(list[0].level, '紅');
  assert.equal(list[0].from.taskId, 'P06-2.1.1');
  const html = renderTimeline(rows(''), axis, 'U01', new Set(['P06']));
  assert.match(html, /「門市自助結帳試點」的「試點營運」在等它/);
  assert.match(html, /要等「會員 App 2\.0」的「會員與點數服務」/);
  assert.match(html, /data-id="P06" open/);
  assert.equal(html.match(/<details[^>]* open/g).length, 1);
});

test('每位使用者都能產生時程，只含看得到的專案，不會出現金額', () => {
  for (const u of extras.users) {
    const scope = scopeFor(u, healthy, extras);
    const own = t.timelineAxis(scope.projects, today);
    const html = renderAxis(own) + renderTimeline(rows('', scope), own, u.id, new Set());
    assert.doesNotMatch(html, /undefined|null|NaN|\[object|\d 萬/, u.name);
    assert.equal((html.match(/<details/g) ?? []).length, scope.projects.length);
  }
});

test('資料夾帶的語法當成文字', () => {
  const bad = '"><img src=x>';
  const evil = { ...boss,
    projects: boss.projects.map((p) => ({ ...p, id: bad, name: bad, department: bad, tasks: p.tasks.map((x) => ({ ...x, name: bad, owner: bad })) })),
    dependencies: boss.dependencies.map((x) => ({ ...x, from: { ...x.from, projectName: bad, taskName: bad }, to: { ...x.to, projectName: bad, taskName: bad } })) };
  assert.ok(!renderTimeline(rows('', evil), axis, bad, new Set()).includes('<img'));
  assert.match(renderChoices(t.TASK_FILTERS, '全部工作'), /^<option value="">全部工作<\/option><option value="open">/);
});

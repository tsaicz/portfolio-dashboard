// 部門主管、專案經理、專案成員的首頁專屬內容
import test from 'node:test';
import assert from 'node:assert/strict';
import { extras, projects, today } from './helpers.js';
import { scopeFor } from '../js/access.js';
import { withHealth } from '../js/health.js';
import { LAYOUTS } from '../js/layouts.js';
import * as r from '../js/roles.js';
import * as view from '../js/roles-view.js';
import { renderDependencies } from '../js/detail-view.js';

const healthy = withHealth(projects, extras.allocations, today);
const as = (name) => scopeFor(extras.users.find((u) => u.name === name), healthy, extras);
const ids = (list) => list.map((x) => x.id);
const people = (name) => r.departmentPeople(as(name), extras.users, today);

test('五種角色的版面都不同', () => {
  const all = Object.values(LAYOUTS).map((l) => l.sections.join());
  assert.equal(new Set(all).size, 5);
});

test('部門主管：列出部門每個人，忙的在前，不含主管自己與其他部門', () => {
  const it = people('湯振邦');
  assert.equal(it.length, 9);
  assert.deepEqual(it.slice(0, 2).map((p) => [p.name, p.total]), [['羅俊賢', 1.2], ['蔡承恩', 1.1]]);
  assert.deepEqual(it.at(-1).now, [], '還沒開始的人是 0');
  assert.equal(it.at(-1).name, '賴思穎');
  assert.equal(it.at(-1).next[0].name, '資料平台規劃');
  assert.deepEqual(people('方怡安').map((p) => [p.name, p.total]), [['何思妤', 1], ['林子晴', 0.8]]);
  assert.match(view.renderPeople(it), /羅俊賢[\s\S]*120%[\s\S]*目前沒有分配工作[\s\S]*之後：2027-01-04 起資料平台規劃 50%/);
});

test('部門主管：只列由自己部門處理、還沒解決的問題', () => {
  assert.deepEqual(ids(r.handlingIssues(as('湯振邦'))), ['I01', 'I07', 'I08']);
  assert.deepEqual(ids(r.handlingIssues(as('尤思涵'))), ['I04']);
  assert.deepEqual(ids(r.handlingIssues(as('方怡安'))), [], '已解決的不列');
});

test('專案經理：需要更新的事', () => {
  const need = (name) => r.updatesNeeded(as(name), today).map((x) => [x.what, x.text]);
  assert.deepEqual(need('張雅筑'), [['課程製作', '18 天沒更新進度']]);
  assert.deepEqual(need('黃詩涵'), [['機器人設定', '11 天沒更新進度']]);
  assert.deepEqual(need('周怡君'), [['門市主管簽核', '里程碑已過 11 天，請確認是否完成']]);
  assert.deepEqual(need('許家豪'), [['專案資料', '還沒填：PJM 回報狀態、預算、預估完工花費']]);
  assert.equal(need('李冠廷')[0][0], '回報狀態');
  assert.deepEqual(need('林子晴'), []);
  assert.match(view.renderUpdates([], 'U11'), /都更新了/);
});

test('專案經理：沒有紀錄與等待確認的工作，剛好 7 天不算', () => {
  const task = (history, over) => ({ id: 'T', name: '工作', type: '任務', start: today - 20, end: today + 5, actual: 0.5, lateDays: 0, owner: '甲', history, ...over });
  const texts = (t) =>
    r.updatesNeeded({ projects: [{ id: 'A', name: '甲', missing: [], reminders: [], tasks: [t] }] }, today).map((x) => x.text);
  assert.deepEqual(texts(task([])), ['應該開始了，還沒有進度紀錄']);
  assert.deepEqual(texts(task([{ date: today, developer: 0.6, confirmed: null }])), ['開發者已填進度，等你確認']);
  assert.deepEqual(texts(task([{ date: today - 7, confirmed: 0.5 }])), []);
  assert.deepEqual(texts(task([{ date: today - 8, confirmed: 0.5 }])), ['8 天沒更新進度']);
  assert.deepEqual(texts(task([], { start: today + 1 })), []);
  assert.deepEqual(texts(task([], { actual: 1 })), []);
});

test('專案經理：和其他專案互相等待，寫出兩邊的專案名稱', () => {
  const list = r.waitingBetweenProjects(as('周怡君'), today);
  assert.equal(list.length, 1);
  assert.match(renderDependencies(list, null), /「會員 App 2\.0」的「會員與點數服務」完成後，「門市自助結帳試點」的「試點營運」才能進行/);
  assert.deepEqual(r.waitingBetweenProjects(as('張雅筑'), today), []);
});

test('專案成員：自己的工作分組正確，並列出誰在等', () => {
  const t = r.myTasks(as('羅俊賢'), today);
  assert.deepEqual([t.late, t.doing, t.next, t.done].map(ids), [['P06-2.1.1'], ['P06-2.1.2'], [], []]);
  const html = view.renderTasks(t, today, 'U32');
  assert.match(html, /已逾期 11 天[\s\S]*在等你的<\/span> 「點數兌換頁」（孫于婷）/);
  const c = r.myTasks(as('蔡承恩'), today);
  assert.deepEqual([ids(c.doing), ids(c.next)], [['P01-4'], ['P01-6']]);
  assert.deepEqual(ids(r.myTasks(as('孫于婷'), today).done), ['P06-1.2', 'P06-2.2.1']);
});

test('每位成員的每一項工作都剛好出現在一組', () => {
  for (const u of extras.users) {
    const t = r.myTasks(scopeFor(u, healthy, extras), today);
    const shown = Object.values(t).flat();
    if (u.role !== '專案成員') continue;
    const all = projects.flatMap((p) => p.tasks).filter((x) => x.owner === u.name);
    assert.deepEqual(ids(shown).sort(), ids(all).sort(), u.name);
  }
});

test('專案成員：工作量合計與主管提醒', () => {
  const load = r.myLoad(as('羅俊賢'), today);
  assert.equal(load.total, 1.2);
  assert.match(view.renderLoad(load, '湯振邦'), /120%[\s\S]*找部門主管湯振邦/);
  const free = r.myLoad(as('葉欣怡'), today);
  assert.equal(free.total, 0);
  assert.doesNotMatch(view.renderLoad(free, '杜冠宇'), /部門主管/);
});

test('專案成員：只列自己負責、還沒結案的問題與風險', () => {
  assert.deepEqual(ids(r.ownedItems(as('羅俊賢'))), ['I01', 'R07'], '看不到專案的問題不列');
  assert.deepEqual(ids(r.ownedItems(as('何思妤'))), ['R01']);
});

test('三種角色的畫面都完整，成員沒有金額，夾帶語法當成文字', () => {
  const draw = (s) => [
    view.renderPeople(r.departmentPeople(s, extras.users, today)),
    view.renderMine(s.projects, today, s.user.id),
    view.renderUpdates(r.updatesNeeded(s, today), s.user.id),
    renderDependencies(r.waitingBetweenProjects(s, today), null),
    view.renderTasks(r.myTasks(s, today), today, s.user.id),
    view.renderLoad(r.myLoad(s, today), '主管'),
    view.renderOwned(r.ownedItems(s), today, s.user.id),
  ].join('');
  for (const u of extras.users) {
    const html = draw(scopeFor(u, healthy, extras));
    assert.doesNotMatch(html, /undefined|null|NaN|\[object/, u.name);
    if (u.role === '專案成員') assert.doesNotMatch(html, /\d 萬/, u.name);
  }
  const bad = '<img src=x>';
  const s = as('羅俊賢');
  const evil = {
    ...s, user: { ...s.user, name: bad },
    projects: s.projects.map((p) => ({
      ...p, name: bad, reportedStatus: bad, missing: [bad],
      tasks: p.tasks.map((t) => ({ ...t, name: bad, owner: bad })),
      risks: p.risks.map((x) => ({ ...x, description: bad, status: bad, severity: bad })),
    })),
    issues: s.issues.map((i) => ({ ...i, description: bad, status: bad, severity: bad })),
  };
  assert.ok(!(draw(evil) + view.renderLoad(r.myLoad(s, today), bad) + view.renderPeople([{ name: bad, total: 0, now: [{ name: bad, ratio: 1 }], next: [{ name: bad, ratio: 1, start: today }] }])).includes('<img'));
});

test('專案成員：彙總列就算填了負責人，也不當成個人工作', () => {
  const s = as('羅俊賢');
  const filled = { ...s, projects: s.projects.map((p) => ({ ...p, tasks: p.tasks.map((t) => (t.type === '彙總' || !t.owner ? { ...t, owner: s.user.name } : t)) })) };
  const before = Object.values(r.myTasks(s, today)).flat();
  const after = Object.values(r.myTasks(filled, today)).flat();
  assert.ok(filled.projects.some((p) => p.tasks.some((t) => t.type === '彙總')), '測試資料要有彙總列');
  assert.deepEqual(ids(after), ids(before));
});

test('工作量數字：到紅色等級才標紅，和橫條一致', () => {
  const html = (total) => view.renderPeople([{ name: '甲', total, now: [], next: [] }]) + view.renderLoad({ total, now: [], next: [] }, '乙');
  assert.equal(html(1.2).match(/late-text/g).length, 2);
  assert.doesNotMatch(html(1.1), /late-text/);
  assert.match(html(1.1), /gap-fill yellow[\s\S]*超過 100%/);
  assert.doesNotMatch(html(1), /gap-fill (yellow|red)|超過 100%/);
});

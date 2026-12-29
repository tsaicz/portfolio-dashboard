// 高階主管與 PMO 的首頁：版面不同，內容正確，能查的資料範圍相同
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { extras, projects, today } from './helpers.js';
import { ROLES, scopeFor } from '../js/access.js';
import { CONFIG } from '../js/config.js';
import { consequence } from '../js/describe.js';
import { withHealth } from '../js/health.js';
import { LAYOUTS } from '../js/layouts.js';
import * as o from '../js/overview.js';
import * as view from '../js/home-view.js';

const healthy = withHealth(projects, extras.allocations, today);
const as = (name) => scopeFor(extras.users.find((u) => u.name === name), healthy, extras);
const nameOf = (id) => extras.users.find((u) => u.id === id)?.name ?? '未設定';
const departmentName = (id) => extras.departments.find((d) => d.id === id)?.name ?? '未設定';
const boss = as('沈維倫');
const pmo = as('江若寧');
const ids = (list) => list.map((x) => x.id);

test('每種角色都有版面，用到的區塊都存在且不重複，每個區塊都有人用', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const existing = [...html.matchAll(/data-section="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(existing).size, existing.length);
  assert.deepEqual(Object.keys(LAYOUTS), Object.keys(ROLES));
  for (const { sections, intro } of Object.values(LAYOUTS)) {
    assert.ok(intro);
    assert.equal(new Set(sections).size, sections.length);
    for (const s of sections) assert.ok(existing.includes(s), s);
  }
  const used = new Set(Object.values(LAYOUTS).flatMap((l) => l.sections));
  assert.deepEqual([...used].sort(), [...existing].sort());
});

test('兩種首頁不同，但能查的資料範圍相同', () => {
  assert.notDeepEqual(LAYOUTS.高階主管.sections, LAYOUTS.PMO.sections);
  assert.deepEqual(ids(boss.projects), ids(pmo.projects));
  assert.ok(!LAYOUTS.高階主管.sections.includes('list'));
  assert.ok(LAYOUTS.PMO.sections.includes('list'));
});

test('等待決定：自己要決定的分開列，期限近的在前，已決定的不列', () => {
  const d = o.pendingDecisions(boss);
  assert.deepEqual(ids(d.mine), ['C01', 'C04']);
  assert.deepEqual(ids(d.others), ['C03', 'C02', 'C05']);
  assert.deepEqual(ids(o.pendingDecisions(pmo).mine), []);
  assert.deepEqual(ids(o.pendingDecisions(as('溫紹庭')).mine), []);
  const html = view.renderDecisionGroups(d, today, nameOf, 'U01');
  assert.match(html, /等你決定 <span class="muted">2 項[\s\S]*追加預算[\s\S]*起因：外包商要求/);
  assert.match(html, /等其他人決定 <span class="muted">3 項[\s\S]*杜冠宇[\s\S]*已逾期 1 天/);
  assert.match(view.renderDecisionGroups({ mine: [], others: [] }, today, nameOf), /目前沒有等你決定的事/);
});

test('高嚴重度風險與里程碑', () => {
  assert.deepEqual(ids(o.highRisks(boss)), ['R09', 'R02', 'R07', 'R05']);
  const closed = { ...boss, projects: boss.projects.map((p) => ({ ...p, risks: p.risks.map((r) => ({ ...r, status: '已關閉' })) })) };
  assert.deepEqual(o.highRisks(closed), []);
  const m = o.milestoneItems(boss, today);
  assert.deepEqual(m.overdue.map((x) => x.title), ['門市主管簽核']);
  assert.deepEqual(m.upcoming.map((x) => x.title), ['正式上線', '範圍確認']);
  assert.doesNotMatch(view.renderMilestones(m, today, nameOf, CONFIG), />任務<|>問題</);
});

test('不處理的後果：只寫資料推得出來的事，成員看不到金額', () => {
  const say = (scope) => o.attention(scope, today).map(consequence);
  assert.deepEqual(say(boss), [
    '「點數兌換頁」無法如期完成，也可能拖到「門市自助結帳試點」',
    '計畫完工日 2027-02-12 可能受影響',
    '完工時預計多花 42 萬',
  ]);
  assert.deepEqual(say(as('簡志明')), ['完工花費會超過預算']);
});

test('今天該追的事：對象與內容正確', () => {
  const c = o.chaseList(pmo, extras, today);
  assert.deepEqual(ids(c.stale), ['P05', 'P03']);
  assert.deepEqual(ids(c.conflict), ['P06']);
  assert.deepEqual(ids(c.missing), ['P08']);
  assert.deepEqual(c.overloaded.map((x) => [nameOf(x.userId), x.total, nameOf(x.headId)]), [
    ['羅俊賢', 1.2, '湯振邦'],
    ['蔡承恩', 1.1, '湯振邦'],
  ]);
  const html = view.renderChase(c, nameOf, 'U02');
  assert.match(html, /18 天沒更新<\/span><span><span class="muted">找<\/span> 張雅筑/);
  assert.match(html, /會員 App 2\.0 100%、客服聊天機器人 20%|客服聊天機器人 20%、會員 App 2\.0 100%/);
  const calm = view.renderChase({ stale: [], conflict: [], missing: [], overloaded: [] }, nameOf);
  assert.match(calm, /都有按時更新[\s\S]*沒有人超過 100%/);
});

test('跨部門問題：同部門自行處理的與已解決的不列', () => {
  const list = o.crossDepartmentIssues(pmo);
  assert.deepEqual(ids(list), ['I02', 'I05', 'I01', 'I03', 'I07', 'I08']);
  const html = view.renderCross(list, today, nameOf, departmentName, 'U02');
  assert.match(html, /提出<\/span> 資訊部[\s\S]*處理<\/span> 營運部/);
});

test('每一位使用者的專屬區塊都能完整產生，並把夾帶語法當成文字', () => {
  const draw = (s, name, dept) => [
    view.renderDecisionGroups(o.pendingDecisions(s), today, name, s.user.id),
    view.renderHighRisks(o.highRisks(s), today, name, s.user.id),
    view.renderMilestones(o.milestoneItems(s, today), today, name, CONFIG),
    view.renderChase(o.chaseList(s, extras, today), name, s.user.id),
    view.renderCross(o.crossDepartmentIssues(s), today, name, dept, s.user.id),
  ].join('');
  for (const u of extras.users) {
    assert.doesNotMatch(draw(scopeFor(u, healthy, extras), nameOf, departmentName), /undefined|null|NaN|\[object/, u.name);
  }
  const bad = '<img src=x>';
  const evil = {
    ...boss,
    projects: boss.projects.map((p) => ({ ...p, name: bad, manager: bad, reportedStatus: bad, missing: [bad], risks: p.risks.map((r) => ({ ...r, description: bad, response: bad, status: bad })) })),
    issues: boss.issues.map((i) => ({ ...i, description: bad, status: bad })),
    decisions: boss.decisions.map((d) => ({ ...d, question: bad })),
  };
  assert.ok(!draw(evil, () => bad, () => bad).includes('<img'));
});

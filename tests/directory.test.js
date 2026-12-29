// 專案目錄的搜尋與篩選，以及頁面之間的連結
import test from 'node:test';
import assert from 'node:assert/strict';
import { extras, projects, today } from './helpers.js';
import { scopeFor } from '../js/access.js';
import { withHealth } from '../js/health.js';
import { pageUrl, projectUrl } from '../js/links.js';
import { directoryRows, searchOptions, searchRows } from '../js/search.js';
import { ALL_STAGES, stageOf } from '../js/rules.js';
import { renderDirectory, renderOptions } from '../js/directory-view.js';
import { renderNav } from '../js/shell-view.js';
import { renderRows } from '../js/home-view.js';

const healthy = withHealth(projects, extras.allocations, today);
const rowsOf = (name) =>
  directoryRows(scopeFor(extras.users.find((u) => u.name === name), healthy, extras), extras.departments);
const rows = rowsOf('沈維倫');
const find = (wanted, list = rows) => searchRows(list, wanted).map((r) => r.project.id);

test('搜尋：名稱、編號、專案經理、主責與參與部門', () => {
  assert.equal(find({}).length, 8);
  assert.deepEqual(find({ q: '官網' }), ['P01']);
  assert.deepEqual(find({ q: 'p06' }), ['P06']);
  assert.deepEqual(find({ q: '周怡君' }), ['P07']);
  assert.deepEqual(find({ q: '通路部' }), ['P06', 'P07']);
  assert.deepEqual(find({ q: '不存在' }), []);
});

test('搜尋：忽略大小寫、全形與前後空白，多個詞要全部符合', () => {
  assert.deepEqual(find({ q: '  ａｐｐ ' }), ['P06']);
  assert.deepEqual(find({ q: 'APP 李冠廷' }), ['P06']);
  assert.deepEqual(find({ q: '資訊部　財務' }), ['P02', 'P04', 'P07', 'P08']);
  assert.deepEqual(find({ q: 'app 周怡君' }), []);
});

test('篩選：部門含參與、專案經理、燈號、階段，可以同時使用', () => {
  assert.deepEqual(find({ department: '通路部' }), ['P06', 'P07']);
  assert.deepEqual(find({ manager: '吳建宏' }), ['P04']);
  assert.deepEqual(find({ light: '黃' }), ['P03', 'P05', 'P08']);
  assert.deepEqual(find({ stage: '製作中' }), ['P02', 'P06']);
  assert.deepEqual(find({ department: '財務部', light: '紅' }), ['P02', 'P04', 'P07']);
  assert.deepEqual(find({ department: '財務部', light: '紅', q: '系統' }), ['P02', 'P04']);
});

test('階段的分界', () => {
  assert.deepEqual(
    [0, 0.001, 0.25, 0.251, 0.5, 0.501, 0.75, 0.751, 0.999, 1].map(stageOf),
    ['未開始', '剛啟動', '剛啟動', '製作中', '製作中', '大致成形', '大致成形', '收尾', '收尾', '完成'],
  );
  assert.equal(ALL_STAGES.length, 6);
});

test('選項只列出看得到的內容，且依階段先後排列', () => {
  const o = searchOptions(rows);
  assert.equal(o.department.length, 8);
  assert.equal(o.manager.length, 8);
  assert.deepEqual(o.stage, ['剛啟動', '製作中', '大致成形']);
  assert.deepEqual(searchOptions(rowsOf('夏詠晴')).manager, ['張雅筑']);
});

test('搜尋不到範圍外的專案', () => {
  assert.deepEqual(find({ q: 'P04' }, rowsOf('張雅筑')), []);
  assert.deepEqual(find({}, rowsOf('張雅筑')), ['P05']);
});

test('連結用相對路徑並保留視角，特殊字元會編碼', () => {
  assert.equal(projectUrl('P06', 'U32'), 'project.html?id=P06&user=U32');
  assert.equal(projectUrl('P06'), 'project.html?id=P06');
  assert.equal(pageUrl('projects.html', { user: '' }), 'projects.html');
  assert.equal(projectUrl('a&b"', 'U1'), 'project.html?id=a%26b%22&user=U1');
  assert.match(renderNav('projects.html', 'U32'), /href="projects\.html\?user=U32" aria-current="page"/);
  assert.match(renderRows(healthy, 'U32'), /project\.html\?id=P01&amp;user=U32/);
});

test('目錄畫面：主責、參與、階段與主要原因', () => {
  const html = renderDirectory(searchRows(rows, { q: 'P06' }), 'U01');
  assert.match(html, /會員 App 2\.0/);
  assert.match(html, /參與：行銷部、資訊部、通路部|參與：資訊部、行銷部、通路部/);
  assert.match(html, /已晚 11 天/);
  assert.equal(renderDirectory(rows).match(/<tr/g).length, 8);
  const bad = '<img src=x>';
  const evil = [{ project: { ...rows[0].project, id: bad, name: bad, manager: bad }, lead: bad, supporting: [bad], stage: '完成' }];
  assert.ok(!(renderDirectory(evil, bad) + renderOptions('全部', [bad])).includes('<img'));
});

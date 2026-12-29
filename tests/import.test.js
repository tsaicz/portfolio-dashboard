// 匯入與匯出：認檔案、指出錯誤位置、匯出後再匯入結果相同
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { data, extras, projects, today } from './helpers.js';
import { scopeFor } from '../js/access.js';
import { parseCsv, toCsv } from '../js/csv.js';
import { parseDate } from '../js/dates.js';
import { fullExport, portfolioCsv, trackingCsv } from '../js/export.js';
import { withHealth } from '../js/health.js';
import { checkImport, decodeText, fileName, readImported } from '../js/import.js';
import { evaluatePortfolio } from '../js/rules.js';
import { trackingItems } from '../js/tracking.js';
import { renderErrors, renderFiles, renderReady } from '../js/data-view.js';

const read = (f) => readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8');
const CORE = ['projects.csv', 'wbs.csv', 'weekly_progress.csv', 'risks.csv'];
const core = (changes = {}) =>
  CORE.map((name) => {
    const text = read(name);
    if (!changes[name]) return { name, text };
    const [from, to] = changes[name];
    assert.ok(text.includes(from), from);
    return { name, text: text.replace(from, () => to) };
  });
const errorsOf = (changes) => checkImport(core(changes)).errors;
const healthy = withHealth(projects, extras.allocations, today);
const as = (name) => scopeFor(extras.users.find((u) => u.name === name), healthy, extras);

test('原始的 4 個檔案可以匯入，燈號與進度和原本完全相同', () => {
  const { errors, texts, counts } = checkImport(core());
  assert.deepEqual(errors, []);
  assert.deepEqual(counts, { projects: 8, tasks: 70, updates: data.updates.length, risks: 10 });
  const got = readImported(texts);
  assert.deepEqual(evaluatePortfolio(got.data, today), projects);
});

test('只匯入 4 個檔案時，補上部門與一個可以看全部的視角', () => {
  const { data: d, extras: e } = readImported(checkImport(core()).texts);
  assert.equal(e.users.length, 1);
  const scope = scopeFor(e.users[0], withHealth(evaluatePortfolio(d, today), e.allocations, today), e);
  assert.equal(scope.projects.length, 8);
  assert.equal(scope.projectDepartments.length, 8);
  assert.ok(scope.projects.every((p) => p.health.resource === null), '沒有人力資料就是無資料');
});

test('完整匯出再匯入，資料一筆不差', () => {
  const files = fullExport(data, extras);
  assert.equal(files.length, 13);
  const { errors, texts } = checkImport(files);
  assert.deepEqual(errors, []);
  const got = readImported(texts);
  assert.deepEqual(got.data, data);
  assert.deepEqual(got.extras, extras);
});

test('改過檔名也認得；檔案不對時說明原因', () => {
  const renamed = core().map((f, i) => ({ ...f, name: `資料 (${i}).csv` }));
  assert.deepEqual(checkImport(renamed).errors, []);
  assert.deepEqual(checkImport(core().slice(0, 3)).errors, ['還缺少 risks.csv']);
  assert.match(checkImport([...core(), { name: '別的.csv', text: '甲,乙\n1,2\n' }]).errors[0], /認不出 別的\.csv/);
  assert.match(checkImport([...core(), { name: 'copy.csv', text: read('risks.csv') }]).errors[0], /請只選一個/);
  assert.match(checkImport([{ name: 'a.xlsx', text: 'PK' }]).errors[0], /另存成 CSV/);
  assert.deepEqual(errorsOf({ 'risks.csv': ['嚴重度', '等級'] }), ['risks.csv 缺少「嚴重度」欄位']);
});

test('每一種錯誤都指出檔案、列與欄位', () => {
  const cases = [
    ['projects.csv', ['2026-10-19,2027-01-22', '十月,2027-01-22'], /projects\.csv 第 2 列的「計畫開始」應該是像/],
    ['projects.csv', ['1200000', '很多'], /第 2 列的「預算」應該是數字/],
    ['projects.csv', ['1200000', '-5'], /第 2 列的「預算」不能是負數/],
    ['projects.csv', ['P02,', 'P01,'], /第 3 列的「專案編號」重複了，「P01」/],
    ['projects.csv', ['林子晴,正常', '林子晴,很好'], /第 2 列的「PJM回報狀態」是「很好」，只能填「正常」、「有風險」、「延誤」/],
    ['projects.csv', ['2026-10-19,2027-01-22', '2026-10-19,2026-01-22'], /第 2 列的「計畫完成」早於「計畫開始」/],
    ['projects.csv', ['官網改版', ''], /第 2 列的「專案名稱」沒有填/],
    ['wbs.csv', ['P01-1,P01,', 'P01-1,P99,'], /wbs\.csv 第 2 列的「專案編號」是「P99」，但 projects\.csv 裡沒有/],
    ['wbs.csv', ['20,P01-1,', '20,P02-1.1,'], /第 3 列的「前置任務1」是「P02-1\.1」，同一個專案裡沒有/],
    ['wbs.csv', ['20,P01-1,', '20,P01-2,'], /第 3 列的「前置任務1」不能是自己/],
    ['wbs.csv', ['2026-11-27,20,', '2026-11-27,,'], /第 3 列的「權重」沒有填/],
    ['wbs.csv', ['視覺設計,任務', '視覺設計,工作'], /第 3 列的「類型」是「工作」/],
    ['weekly_progress.csv', ['P01-4,0.9,0.9', 'P01-4,90,0.9'], /weekly_progress\.csv 第 2 列的「開發者填報」是「90」，要填 0 到 1/],
    ['weekly_progress.csv', ['P01-4,0.9', 'P01-44,0.9'], /第 2 列的「任務代碼」是「P01-44」，但 wbs\.csv/],
    ['risks.csv', ['改用自有圖片替換', '改用自有圖片,再替換'], /risks\.csv 第 2 列的內容比欄位多/],
  ];
  for (const [file, change, expected] of cases) {
    const errors = errorsOf({ [file]: change });
    assert.ok(errors.length >= 1 && expected.test(errors[0]), `${change[1]} → ${errors[0]}`);
  }
  const both = errorsOf({ 'projects.csv': ['1200000', '很多'], 'risks.csv': ['改用自有圖片替換', '改,替換'] });
  assert.equal(both.length, 2, '一次列出所有檔案的問題');
});

test('空的專案檔會被擋下', () => {
  const header = (f) => ({ name: f, text: `${read(f).split(/\r?\n/)[0]}\n` });
  assert.deepEqual(checkImport(CORE.map(header)).errors, ['projects.csv 裡沒有任何專案']);
});

test('V2 檔案的編號也會檢查', () => {
  const files = fullExport(data, extras);
  const change = (name, from, to) => checkImport(files.map((f) => (f.name === name ? { ...f, text: f.text.replace(from, to) } : f))).errors;
  assert.match(change('issues.csv', 'P06-2.1.1,點數', 'P06-2.1.1,點數')[0] ?? '', /^$/);
  assert.match(change('issues.csv', 'I01,P06', 'I01,P66')[0], /issues\.csv 第 2 列的「專案編號」是「P66」/);
  assert.match(change('project_dependencies.csv', 'P06-2.1.1', 'P06-9')[0], /project_dependencies\.csv 第 2 列的「前置任務」/);
  assert.match(change('risk_followups.csv', 'R01', 'R91')[0], /「風險編號」是「R91」，但 risks\.csv/);
  assert.match(change('users.csv', '高階主管', '老闆')[0], /「角色」是「老闆」/);
});

test('Excel 常見的變化：斜線日期、千分位、Big5 編碼', () => {
  assert.deepEqual(errorsOf({ 'projects.csv': ['2026-10-19,2027-01-22,1200000', '2026/10/19,2027/1/22,"1,200,000"'] }), []);
  const { texts } = checkImport(core({ 'projects.csv': ['2026-10-19,2027-01-22,1200000', '2026/10/19,2027/1/22,"1,200,000"'] }));
  assert.deepEqual(readImported(texts).data.projects, data.projects);
  assert.match(errorsOf({ 'projects.csv': ['1200000', '"12,00"'] })[0], /應該是數字/);
  assert.equal(decodeText(new Uint8Array([0xb1, 0x4d, 0xae, 0xd7])), '專案');
  assert.equal(decodeText(new TextEncoder().encode('專案')), '專案');
});

test('匯出：逗號、引號、換行與公式開頭的文字都安全，讀回來相同', () => {
  const values = ['一,二', '他說"好"', '第一行\n第二行', '=1+1', '-5 度', '@人', "'引號", '一般'];
  const text = toCsv(['內容', '數字'], values.map((v) => [v, -3]));
  assert.ok(text.startsWith('\uFEFF'));
  assert.match(text, /'=1\+1,-3/);
  const { rows } = parseCsv(text);
  assert.deepEqual(rows.map((r) => r.values.內容), values);
  assert.ok(rows.every((r) => r.values.數字 === '-3'));
});

test('總表與追蹤清單只含看得到的內容；成員沒有金額與決策', () => {
  const boss = parseCsv(portfolioCsv(as('沈維倫')));
  assert.equal(boss.rows.length, 8);
  assert.equal(boss.rows[0].values.專案名稱, '會員 App 2.0');
  const p04 = boss.rows.find((r) => r.values.專案編號 === 'P04').values;
  assert.deepEqual([p04.核定預算, p04.預算差異, p04.最終燈號], ['2800000', '420000', '紅']);
  const scope = as('簡志明');
  const member = portfolioCsv(scope);
  assert.doesNotMatch(member, /預算差異|2800000|322/);
  assert.equal(parseCsv(member).rows.length, scope.projects.length);
  assert.doesNotMatch(trackingCsv(trackingItems(scope, extras, today)), /決策,C/);
  assert.equal(parseCsv(trackingCsv(trackingItems(as('沈維倫'), extras, today))).rows.length, 24);
  assert.equal(scope.canExportAll, false);
  assert.equal(as('江若寧').canExportAll, true);
});

test('畫面：錯誤最多列 20 個，夾帶語法當成文字', () => {
  const html = renderErrors(Array.from({ length: 25 }, () => '<img src=x>'));
  assert.equal(html.match(/<li>/g).length, 20);
  assert.match(html, /還有 5 個/);
  assert.ok(!html.includes('<img'));
  assert.match(renderReady({ projects: 8 }), /projects\.csv・8 筆/);
  assert.equal(renderFiles(fullExport(data, extras)).match(/data-file/g).length, 13);
  assert.equal(fileName('issues'), 'issues.csv');
  assert.equal(parseDate('2026/1/5'), null, '日期核心維持原本的規則');
});

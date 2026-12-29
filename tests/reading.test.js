import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv } from '../js/csv.js';
import { parseDate, formatDate, localToday } from '../js/dates.js';
import { readDataset } from '../js/model.js';

test('CSV：處理開頭標記、引號內的逗號與換行、空白列，並保留行號', () => {
  const { columns, rows } = parseCsv('\uFEFF名稱,說明\r\n甲,"一,二"\r\n\r\n乙,"他說""好""\n第二行"\r\n丙,\r\n');
  assert.deepEqual(columns, ['名稱', '說明']);
  assert.deepEqual(rows, [
    { line: 2, values: { 名稱: '甲', 說明: '一,二' } },
    { line: 4, values: { 名稱: '乙', 說明: '他說"好"\n第二行' } },
    { line: 6, values: { 名稱: '丙', 說明: '' } },
  ]);
});

test('日期：可來回轉換，並擋掉不存在的日期', () => {
  assert.equal(formatDate(parseDate('2028-02-29')), '2028-02-29');
  assert.equal(parseDate('2027-01-01') - parseDate('2026-12-29'), 3);
  for (const bad of ['2026-02-30', '2026-13-01', '2026/12/29', '']) assert.equal(parseDate(bad), null);
  assert.equal(formatDate(localToday(new Date(2026, 11, 29, 0, 5))), '2026-12-29');
  assert.equal(formatDate(localToday(new Date(2026, 11, 29, 23, 55))), '2026-12-29');
});

const texts = (over) => ({
  projects: '專案編號,專案名稱,部門,負責人PJM,PJM回報狀態,計畫開始,計畫完成,預算,已花費,預估完工花費\nA,甲,部,人,正常,2026-01-01,2026-02-01,1,1,1\n',
  tasks: '任務代碼,專案編號,WBS編號,任務名稱,類型,任務負責人,計畫開始,計畫完成,權重,前置任務1,前置任務2,實際開始,實際完成\n',
  updates: '更新日,任務代碼,開發者填報,PJM確認,PJM調整原因\n',
  risks: '風險編號,專案編號,風險說明,嚴重度,狀態,因應方式\n',
  ...over,
});

test('讀不懂的內容會指出檔案、列與欄位', () => {
  const base = texts();
  assert.equal(readDataset(base).projects[0].budget, 1);
  assert.throws(() => readDataset(texts({ projects: base.projects.replace('2026-02-01', '二月') })),
    /projects\.csv 第 2 列的「計畫完成」應該是像 2026-12-29 這樣的日期，目前是「二月」/);
  assert.throws(() => readDataset(texts({ updates: base.updates + '2026-01-01,A-1,很多,1,\n' })),
    /weekly_progress\.csv 第 2 列的「開發者填報」應該是數字/);
  assert.throws(() => readDataset(texts({ risks: '風險編號\n' })), /risks\.csv 缺少「專案編號」欄位/);
});

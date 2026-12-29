// 用 8 個虛構專案核對 data/expected_results.csv 的正確答案
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CSV_FILES, readDataset, shiftDataset } from '../js/model.js';
import { evaluatePortfolio } from '../js/rules.js';
import { parseCsv } from '../js/csv.js';
import { parseDate } from '../js/dates.js';
import { DEMO_BASE_DATE } from '../js/config.js';

const read = (file) => readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8');
const data = readDataset(
  Object.fromEntries(Object.entries(CSV_FILES).map(([key, file]) => [key, read(file)])),
);
const base = parseDate(DEMO_BASE_DATE);
const expected = parseCsv(read('expected_results.csv')).rows.map((r) => r.values);
const results = evaluatePortfolio(data, base);
const split = (s) => s.split('、').filter(Boolean);

test('筆數完整', () => {
  assert.equal(expected.length, 8);
  assert.deepEqual(results.map((p) => p.id), expected.map((e) => e['專案編號']));
  assert.equal(data.tasks.length, 70);
  assert.equal(data.updates.length, 55);
  assert.equal(data.risks.length, 10);
});

for (const e of expected) {
  const p = results.find((r) => r.id === e['專案編號']);
  test(`${p.id} ${p.name} 與正確答案相同`, () => {
    assert.equal(p.light, e['系統燈號']);
    assert.deepEqual(p.reasons.map((r) => r.label), split(e['判定原因']));
    assert.deepEqual(p.reminders, split(e['提醒']));
    assert.equal(+p.planned.toFixed(6), +e['預計進度']);
    assert.equal(+p.actual.toFixed(6), +e['實際進度']);
  });
}

test('平移到不同的今天，結果都不變', () => {
  const summary = (list) =>
    list.map((p) => [p.id, p.light, p.reasons, p.reminders, p.planned, p.actual]);
  for (const today of ['2026-12-28', '2026-12-30', '2027-03-01', '2028-02-29', '2031-07-06']) {
    const day = parseDate(today);
    const moved = shiftDataset(data, day - base);
    assert.deepEqual(summary(evaluatePortfolio(moved, day)), summary(results), today);
  }
  assert.equal(data.projects[0].start, parseDate('2026-10-19'), '原始資料不可被更動');
});

test('彙總列依子任務權重計算', () => {
  const p06 = results.find((p) => p.id === 'P06');
  const backend = p06.tasks.find((t) => t.id === 'P06-2.1');
  assert.ok(Math.abs(backend.actual - (18 * 0.7 + 12 * 0.65) / 30) < 1e-9);
});

test('任務層級的提醒與卡住關係', () => {
  const p06 = results.find((p) => p.id === 'P06');
  const service = p06.tasks.find((t) => t.id === 'P06-2.1.1');
  assert.deepEqual(service.reminders, ['認知差距大']);
  assert.deepEqual(service.blocking, ['P06-2.2.2']);
  assert.equal(service.lateDays, 11);
  const flagged = results.flatMap((p) =>
    p.tasks.filter((t) => t.reminders?.length).map((t) => t.id),
  );
  assert.deepEqual(flagged, ['P02-2.1.2', 'P06-2.1.1']);
});

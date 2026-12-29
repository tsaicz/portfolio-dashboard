// 門檻邊界與特殊情況。第 100 天當作「今天」。
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePortfolio, plannedProgress } from '../js/rules.js';
import { CONFIG } from '../js/config.js';

const TODAY = 100;
const task = (over = {}) => ({
  id: 'A-1', projectId: 'A', wbs: '1', name: '任務', type: '任務',
  start: 1, end: 200, weight: 100, predecessors: [], ...over,
});
const update = (taskId, confirmed, date = TODAY, developer = confirmed) => ({
  taskId, confirmed, date, developer, reason: '',
});
// 預設：預計 50%、實際 50%、今天剛更新、沒有超支，也就是綠燈
function run({ project = {}, tasks = [task()], updates = [update('A-1', 0.5)], config } = {}) {
  const p = {
    id: 'A', manager: '甲', reportedStatus: '有風險', start: 1, end: 200,
    budget: 100, forecast: 100, ...project,
  };
  return evaluatePortfolio({ projects: [p], tasks, updates, risks: [] }, TODAY, config)[0];
}
const codes = (p) => p.reasons.map((r) => r.code);

test('一切正常是綠燈', () => {
  const p = run();
  assert.equal(p.light, '綠');
  assert.deepEqual(p.reasons, []);
  assert.deepEqual(p.reminders, []);
});

test('預計進度限制在 0 到 1，且含開始當天', () => {
  assert.equal(plannedProgress({ start: 101, end: 110 }, TODAY), 0);
  assert.equal(plannedProgress({ start: 100, end: 109 }, TODAY), 0.1);
  assert.equal(plannedProgress({ start: 91, end: 100 }, TODAY), 1);
  assert.equal(plannedProgress({ start: 1, end: 50 }, TODAY), 1);
});

test('落後：達 5 個百分點黃燈，達 15 個百分點紅燈', () => {
  const at = (actual) => run({ updates: [update('A-1', actual)] }).light;
  assert.equal(at(0.451), '綠');
  assert.equal(at(0.45), '黃');
  assert.equal(at(0.351), '黃');
  assert.equal(at(0.35), '紅'); // 0.5 − 0.35 在電腦中略有誤差，靠四捨五入處理
});

test('超支：多一點就黃燈，達 10% 紅燈', () => {
  const at = (forecast) => run({ project: { forecast } }).light;
  assert.equal(at(99), '綠');
  assert.equal(at(100), '綠');
  assert.equal(at(101), '黃');
  assert.equal(at(109.9), '黃');
  assert.equal(at(110), '紅');
  assert.equal(run({ project: { budget: 0, forecast: 0 } }).light, '綠');
  assert.equal(run({ project: { budget: 0, forecast: 5 } }).light, '紅');
});

test('里程碑：晚 7 天黃燈，晚 8 天紅燈，完成後不算', () => {
  const at = (end, done) =>
    run({
      tasks: [task(), task({ id: 'A-2', type: '里程碑', start: end, end, weight: 0 })],
      updates: [update('A-1', 0.5), ...(done ? [update('A-2', 1)] : [])],
    });
  assert.equal(at(100).light, '綠');
  assert.deepEqual([at(93).light, codes(at(93))], ['黃', ['late']]);
  assert.deepEqual([at(92).light, codes(at(92))], ['紅', ['milestone']]);
  assert.equal(at(80, true).light, '綠');
});

test('逾期任務：有未完成的後續任務才是紅燈', () => {
  const at = (nextDone) =>
    run({
      tasks: [
        task(),
        task({ id: 'A-2', start: 90, end: 99, weight: 0 }),
        task({ id: 'A-3', start: 150, end: 160, weight: 0, predecessors: ['A-2'] }),
      ],
      updates: [update('A-1', 0.5), update('A-2', 0.9), ...(nextDone ? [update('A-3', 1)] : [])],
    });
  assert.deepEqual([at(false).light, codes(at(false))], ['紅', ['blocked']]);
  assert.deepEqual([at(true).light, codes(at(true))], ['黃', ['late']]);
});

test('沒更新：超過 7 天提醒，超過 14 天黃燈', () => {
  const at = (days) => run({ updates: [update('A-1', 0.5, TODAY - days)] });
  assert.deepEqual(at(7).reminders, []);
  assert.deepEqual([at(8).light, at(8).reminders], ['綠', ['待更新']]);
  assert.equal(at(14).light, '綠');
  assert.deepEqual([at(15).light, codes(at(15))], ['黃', ['stale']]);
});

test('從沒更新過的專案，從計畫開始日起算', () => {
  const at = (start) => run({ project: { start }, tasks: [task({ start: 95, end: 1000 })], updates: [] });
  assert.equal(at(95).light, '綠');
  assert.deepEqual(codes(at(80)), ['stale']);
  assert.equal(at(120).daysSinceUpdate, 0);
});

test('全部完成的專案不因太久沒更新而變黃燈', () => {
  const p = run({ updates: [update('A-1', 1, TODAY - 60)] });
  assert.equal(p.finished, true);
  assert.deepEqual([p.light, p.reminders], ['綠', []]);
});

test('四種重要資料，缺任何一種都是黃燈', () => {
  for (const missing of [{ manager: '' }, { reportedStatus: '' }, { budget: null }, { forecast: null }]) {
    const p = run({ project: missing });
    assert.deepEqual([p.light, codes(p)], ['黃', ['incomplete']], JSON.stringify(missing));
  }
});

test('只採用 PJM 確認過的最近一筆；沒有紀錄就是 0', () => {
  const p = run({ updates: [update('A-1', null, TODAY, 0.9), update('A-1', 0.5, TODAY - 7)] });
  assert.equal(p.actual, 0.5);
  assert.equal(p.daysSinceUpdate, 0);
  assert.equal(run({ updates: [] }).actual, 0);
});

test('停滯：連續三次相同才算', () => {
  const at = (...values) =>
    run({ updates: values.map((v, i) => update('A-1', v, TODAY - 7 * i)) }).reminders;
  assert.deepEqual(at(0.5, 0.5), []);
  assert.deepEqual(at(0.5, 0.5, 0.4), []);
  assert.deepEqual(at(0.5, 0.5, 0.5), ['有任務停滯']);
  assert.deepEqual(at(1, 1, 1), []);
});

test('認知差距：剛好 20 個百分點不提醒，超過才提醒', () => {
  const at = (dev) => run({ updates: [update('A-1', 0.5, TODAY, dev)] }).tasks[0].reminders;
  assert.deepEqual(at(0.7), []);
  assert.deepEqual(at(0.71), ['認知差距大']);
  assert.deepEqual(at(0.29), ['認知差距大']);
});

test('回報正常但系統是紅燈，才提醒矛盾', () => {
  const at = (reportedStatus, forecast) => run({ project: { reportedStatus, forecast } }).reminders;
  assert.deepEqual(at('正常', 120), ['回報與數字矛盾']);
  assert.deepEqual(at('正常', 105), []);
  assert.deepEqual(at('延誤', 120), []);
});

test('改設定就會改變結果', () => {
  const at = (config) => run({ project: { forecast: 105 }, config: { ...CONFIG, ...config } }).light;
  assert.equal(at({}), '黃');
  assert.equal(at({ overrunRed: 0.05 }), '紅');
});

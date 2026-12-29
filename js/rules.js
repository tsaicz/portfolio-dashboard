// 進度、燈號與提醒的判斷。規則以 HANDOFF.md 為準，門檻在 config.js。
import { CONFIG, STAGES } from './config.js';

export const SUMMARY = '彙總';
export const MILESTONE = '里程碑';

// 風險、問題與決策是否還沒結案
export const isOpen = (item) => !['已解決', '已決', '已關閉'].includes(item.status);

// 由好到壞
const LEVELS = ['綠', '黃', '紅'];
export const worst = (levels) => LEVELS.findLast((l) => levels.includes(l)) ?? null;

// PJM 回報狀態對應的燈號；沒填就不列入
export const REPORTED_LIGHT = Object.freeze({ 正常: '綠', 有風險: '黃', 延誤: '紅' });

// 比較前先四捨五入到小數第 6 位
const round6 = (n) => Math.round(n * 1e6) / 1e6;

export const ALL_STAGES = ['未開始', ...STAGES.map(([, name]) => name).reverse(), '完成'];
export function stageOf(actual) {
  if (actual >= 1) return '完成';
  return STAGES.find(([above]) => actual > above)?.[1] ?? '未開始';
}

export function plannedProgress(task, today) {
  const ratio = (today - task.start + 1) / (task.end - task.start + 1);
  return Math.min(1, Math.max(0, ratio));
}

function weighted(tasks, key) {
  const total = tasks.reduce((sum, t) => sum + (t.weight ?? 0), 0);
  if (!total) return 0;
  return tasks.reduce((sum, t) => sum + (t.weight ?? 0) * t[key], 0) / total;
}

function evaluateTask(task, updates, today, config) {
  // 新的在前；同一天有多筆時，檔案中較後面的算較新
  const history = updates
    .filter((u) => u.taskId === task.id)
    .reverse()
    .sort((a, b) => b.date - a.date);
  const confirmed = history.filter((u) => u.confirmed !== null);
  const latest = confirmed[0];
  const actual = latest ? latest.confirmed : 0;
  const recent = confirmed.slice(0, config.stagnantRecords);

  const reminders = [];
  if (
    actual > 0 &&
    actual < 1 &&
    recent.length === config.stagnantRecords &&
    recent.every((u) => u.confirmed === actual)
  ) {
    reminders.push('停滯');
  }
  if (
    latest &&
    latest.developer !== null &&
    round6(Math.abs(latest.developer - latest.confirmed)) > config.perceptionGap
  ) {
    reminders.push('認知差距大');
  }

  return {
    ...task,
    history,
    actual,
    planned: plannedProgress(task, today),
    lateDays: actual < 1 ? Math.max(0, today - task.end) : 0,
    reminders,
  };
}

function evaluateProject(project, data, today, config) {
  const rows = data.tasks.filter((t) => t.projectId === project.id);
  const work = rows
    .filter((t) => t.type !== SUMMARY)
    .map((t) => evaluateTask(t, data.updates, today, config));
  for (const t of work) {
    t.blocking = t.lateDays
      ? work.filter((u) => u.actual < 1 && u.predecessors.includes(t.id)).map((u) => u.id)
      : [];
  }

  const byId = new Map(work.map((t) => [t.id, t]));
  const tasks = rows.map((row) => {
    if (row.type !== SUMMARY) return byId.get(row.id);
    const children = work.filter((t) => t.wbs.startsWith(`${row.wbs}.`));
    return {
      ...row,
      actual: weighted(children, 'actual'),
      planned: weighted(children, 'planned'),
    };
  });

  const planned = weighted(work, 'planned');
  const actual = weighted(work, 'actual');
  const behind = round6(planned - actual);
  const { budget, forecast } = project;
  const overrun =
    budget === null || forecast === null || forecast === budget
      ? 0
      : round6(forecast / budget - 1);

  const finished = work.length > 0 && work.every((t) => t.actual >= 1);
  const dates = work.flatMap((t) => t.history.map((u) => u.date));
  const lastUpdate = dates.length ? Math.max(...dates) : null;
  // 從沒更新過的專案，從計畫開始日起算；全部完成的專案不必再更新
  const daysSinceUpdate = finished ? 0 : Math.max(0, today - (lastUpdate ?? project.start));

  const milestoneLate = work.some(
    (t) => t.type === MILESTONE && t.lateDays > config.milestoneLateRedDays,
  );
  const blocked = work.some((t) => t.blocking.length > 0);
  const anyLate = work.some((t) => t.lateDays > 0);
  const missing = [
    [project.manager, '負責人'],
    [project.reportedStatus, 'PJM 回報狀態'],
    [budget, '預算'],
    [forecast, '預估完工花費'],
  ]
    .filter(([value]) => value === null || value === '' || value === undefined)
    .map(([, label]) => label);

  const reasons = [];
  const add = (code, label, level) => level && reasons.push({ code, label, level });
  const grade = (value, isRed, isYellow) => (isRed(value) ? '紅' : isYellow(value) ? '黃' : null);
  add('milestone', '里程碑延誤', milestoneLate && '紅');
  add('behind', '進度落後', grade(behind, (v) => v >= config.behindRed, (v) => v >= config.behindYellow));
  add('blocked', '延誤任務卡住後續', blocked && '紅');
  add('overrun', '預估超支', grade(overrun, (v) => v >= config.overrunRed, (v) => v > 0));
  add('stale', '太久沒更新', daysSinceUpdate > config.staleYellowDays && '黃');
  add('incomplete', '資料不全', missing.length > 0 && '黃');
  // 前兩種紅燈原因已經說明了逾期，不重複列
  add('late', '有任務逾期', anyLate && !milestoneLate && !blocked && '黃');

  const light = reasons.some((r) => r.level === '紅') ? '紅' : reasons.length ? '黃' : '綠';

  const reminders = [];
  if (project.reportedStatus === '正常' && light === '紅') reminders.push('回報與數字矛盾');
  if (daysSinceUpdate > config.staleReminderDays) reminders.push('待更新');
  if (work.some((t) => t.reminders.includes('停滯'))) reminders.push('有任務停滯');

  return {
    ...project,
    light,
    // 最終健康度：回報與系統取較嚴重的一個，兩者都保留
    overall: worst([light, REPORTED_LIGHT[project.reportedStatus]]),
    reasons,
    reminders,
    planned,
    actual,
    behind,
    overrun,
    finished,
    missing,
    lastUpdate,
    daysSinceUpdate,
    tasks,
    risks: data.risks.filter((r) => r.projectId === project.id),
  };
}

export function evaluatePortfolio(data, today, config = CONFIG) {
  return data.projects.map((p) => evaluateProject(p, data, today, config));
}

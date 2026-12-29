// 專案詳細頁要顯示的內容。只使用 scopeFor 的結果；看不到的專案回傳 null。
import { lightHistory } from './history.js';
import { SUMMARY } from './rules.js';

export function projectDetail(scope, id, today) {
  const project = scope.projects.find((p) => p.id === id);
  if (!project) return null;
  const mine = (x) => x.projectId === id;
  const issues = scope.issues.filter(mine);
  const decisions = scope.decisions.filter(mine);
  const followup = new Map(scope.riskFollowups.map((f) => [f.riskId, f]));
  const own = { 專案: [id], 問題: issues.map((i) => i.id), 決策: decisions.map((d) => d.id) };
  const titles = new Map([
    [id, project.name],
    ...issues.map((i) => [i.id, i.description]),
    ...decisions.map((d) => [d.id, d.question]),
  ]);
  return {
    project,
    departments: scope.projectDepartments.filter(mine),
    risks: project.risks.map((r) => ({
      ...r, ownerId: followup.get(r.id)?.ownerId, due: followup.get(r.id)?.due ?? null,
    })),
    issues,
    decisions,
    dependencies: scope.dependencies
      .filter((d) => d.from.projectId === id || d.to.projectId === id)
      .map((d) => ({ ...d, ...dependencyState(d, today) })),
    logs: scope.logs
      .filter((l) => own[l.targetType]?.includes(l.targetId))
      .map((l) => ({ ...l, title: titles.get(l.targetId) }))
      .sort((a, b) => b.date - a.date),
  };
}

// 前面的工作來不來得及讓後面的工作準時開始
export function dependencyState({ from, to }, today) {
  if (from.actual >= 1) return { level: '綠', state: '前面的工作已完成' };
  if (from.end < today) return { level: '紅', state: `前面的工作已晚 ${today - from.end} 天` };
  if (from.end > to.start) {
    return { level: '黃', state: '前面的工作排定完成日，晚於後面的工作開始日' };
  }
  return { level: '綠', state: '日期沒有衝突' };
}

export function taskState(task, tasks, today) {
  if (task.type === SUMMARY) return null;
  if (task.actual >= 1) return { label: '已完成', late: false };
  if (task.lateDays > 0) return { label: `已逾期 ${task.lateDays} 天`, late: true };
  if (task.actual > 0) return { label: '進行中', late: false };
  const waiting = task.predecessors
    .map((id) => tasks.find((t) => t.id === id))
    .filter((t) => t && t.actual < 1)
    .map((t) => t.name);
  if (waiting.length) return { label: `等「${waiting.join('」「')}」完成`, late: false };
  if (task.start <= today) return { label: '該開始了，還沒有進度', late: false };
  return { label: '還沒開始', late: false };
}

// 每週一個點，最後一點是今天
export function historyDays(from, today) {
  const days = [];
  for (let d = from; d < today; d += 7) days.push(d);
  return [...days, today];
}

export const projectHistory = (data, logs, id, from, today) =>
  lightHistory(data, logs, id, historyDays(from, today)).reverse();

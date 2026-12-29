// 週報的內容。畫面、列印與複製的文字都用同一份結果，數字才會一致。
// 各段直接沿用首頁的計算，不另外算一次。
import { CONFIG } from './config.js';
import { consequence, describeReason } from './describe.js';
import { MILESTONE, SUMMARY } from './rules.js';
import * as overview from './overview.js';
import { mainIssue, sortProjects } from './portfolio.js';

// past 是 7 天前的專案狀況；匯入的資料沒有過去紀錄，傳 null
export function buildReport(scope, today, past, nameOf, config = CONFIG) {
  const from = today - config.recentDays + 1;
  const inWeek = (d) => d !== null && d >= from && d <= today;
  const names = new Map(scope.projects.map((p) => [p.id, p.name]));
  const seenPast = past?.filter((p) => names.has(p.id)) ?? null;
  const before = new Map(seenPast?.map((p) => [p.id, p.overall]));
  const reasonOf = (p) => {
    const code = mainIssue(p) ?? p.reasons[0]?.code;
    return code ? describeReason(p, code) : '沒有異常';
  };
  const decisions = overview.pendingDecisions(scope);
  const milestones = overview.milestoneItems(scope, today, config);

  return {
    from,
    today,
    user: scope.user,
    counts: overview.kpis(scope.projects),
    past: seenPast && overview.kpis(seenPast),
    changes: seenPast === null ? null : scope.projects
      .filter((p) => before.has(p.id) && before.get(p.id) !== p.overall)
      .map((p) => ({ name: p.name, before: before.get(p.id), after: p.overall, reason: reasonOf(p) })),
    attention: overview.attention(scope, today, config).map((item) => ({
      name: item.project.name,
      reason: describeReason(item.project, item.code),
      consequence: consequence(item),
      owner: item.issue ? nameOf(item.issue.ownerId) : item.project.manager || '未填',
      due: item.issue?.due ?? null,
      response: item.risk?.response ?? null,
    })),
    decisions: [...decisions.mine, ...decisions.others]
      .sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity))
      .map((d) => ({ question: d.question, project: d.projectName, decider: nameOf(d.deciderId), due: d.due })),
    // 這週完成的工作、解決的問題、做出的決定
    done: [
      ...scope.projects.flatMap((p) =>
        p.tasks
          .filter((t) => t.type !== SUMMARY && t.actual >= 1 && inWeek(t.actualEnd))
          .map((t) => ({ day: t.actualEnd, project: p.name, text: `${t.type === MILESTONE ? '達成里程碑' : '完成'}「${t.name}」` })),
      ),
      ...scope.issues.filter((i) => inWeek(i.resolvedOn)).map((i) => ({ day: i.resolvedOn, project: names.get(i.projectId), text: `解決問題：${i.description}` })),
      ...scope.decisions.filter((d) => inWeek(d.decidedOn)).map((d) => ({ day: d.decidedOn, project: names.get(d.projectId), text: `已決定：${d.outcome || d.question}` })),
    ].sort((a, b) => a.day - b.day),
    milestones: [...milestones.overdue, ...milestones.upcoming].map((m) => ({ name: m.title, project: m.project, owner: m.owner, due: m.due })),
    budget: scope.canSeeBudget ? overview.budgetOverview(scope.projects) : null,
    projects: sortProjects(scope.projects).map((p) => ({
      name: p.name, light: p.overall, manager: p.manager, actual: p.actual, planned: p.planned, end: p.end, reason: reasonOf(p),
    })),
    canSeeDecisions: scope.canSeeDecisions,
    upcomingDays: config.upcomingDays,
  };
}

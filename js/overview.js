// 首頁各區塊要顯示的內容。輸入是 scopeFor 的結果，所以只會用到看得到的資料。
import { CONFIG } from './config.js';
import { DIMENSIONS, workloads } from './health.js';
import { LIGHTS, topIssues, topRisk } from './portfolio.js';
import { MILESTONE, SUMMARY } from './rules.js';

const SEVERITY = ['高', '中', '低'];
const isOpen = (item) => !['已解決', '已決', '已關閉'].includes(item.status);
const byDue = (a, b) => (a.due ?? Infinity) - (b.due ?? Infinity);

// 已完成的專案另外算，不重複計入燈號
export function kpis(projects) {
  const active = projects.filter((p) => !p.finished);
  const count = (light) => active.filter((p) => p.overall === light).length;
  return {
    total: projects.length,
    紅: count('紅'),
    黃: count('黃'),
    綠: count('綠'),
    finished: projects.length - active.length,
  };
}

function tally(levels) {
  return Object.fromEntries(
    [...LIGHTS, null].map((l) => [l ?? '無', levels.filter((x) => x === l).length]),
  );
}

// 跨部門專案會在每個參與部門各算一次
export function departmentLights(scope, departments) {
  const light = new Map(scope.projects.map((p) => [p.id, p.overall]));
  return departments
    .map((d) => ({
      name: d.name,
      counts: tally(
        scope.projectDepartments
          .filter((x) => x.departmentId === d.id && light.has(x.projectId))
          .map((x) => light.get(x.projectId)),
      ),
    }))
    .filter((d) => LIGHTS.some((l) => d.counts[l]))
    .sort((a, b) => b.counts.紅 - a.counts.紅 || b.counts.黃 - a.counts.黃);
}

export function dimensionLights(projects) {
  return Object.entries(DIMENSIONS).map(([key, name]) => ({
    name,
    counts: tally(projects.map((p) => p.health[key])),
  }));
}

export function progressGaps(projects) {
  return [...projects]
    .sort((a, b) => b.behind - a.behind)
    .map((p) => ({
      id: p.id,
      name: p.name,
      behind: p.behind,
      level: p.reasons.find((r) => r.code === 'behind')?.level ?? null,
    }));
}

export function attention(scope, today, config = CONFIG) {
  return topIssues(scope.projects, config).map(({ project, code }) => {
    const mine = (x) => x.projectId === project.id && isOpen(x);
    const issue =
      scope.issues
        .filter(mine)
        .sort((a, b) => SEVERITY.indexOf(a.severity) - SEVERITY.indexOf(b.severity) || byDue(a, b))[0] ??
      null;
    return {
      project,
      code,
      issue,
      decision: scope.decisions.filter(mine).sort(byDue)[0] ?? null,
      risk: topRisk(project),
      departments: scope.projectDepartments.filter((d) => d.projectId === project.id).length,
      // 這個專案逾期的工作，正在拖住哪些其他專案
      affects: [
        ...new Set(
          scope.dependencies
            .filter((d) => d.from.projectId === project.id && d.from.actual < 1 && d.from.end < today)
            .map((d) => d.to.projectName),
        ),
      ],
    };
  });
}

// 已逾期、快到期、以及未來一段時間的里程碑
export function dueItems(scope, today, config = CONFIG) {
  const names = new Map(scope.projects.map((p) => [p.id, p.name]));
  const work = scope.projects.flatMap((p) =>
    p.tasks
      .filter((t) => t.type !== SUMMARY && t.actual < 1)
      .map((t) => ({ kind: t.type, title: t.name, project: p.name, owner: t.owner, due: t.end })),
  );
  const riskById = new Map(scope.projects.flatMap((p) => p.risks.map((r) => [r.id, [p, r]])));
  const follow = [
    ...scope.issues.filter(isOpen).map((i) => ({
      kind: '問題', title: i.description, project: names.get(i.projectId), ownerId: i.ownerId, due: i.due,
    })),
    ...scope.decisions.filter(isOpen).map((d) => ({
      kind: '決策', title: d.question, project: names.get(d.projectId), ownerId: d.deciderId, due: d.due,
    })),
    ...scope.riskFollowups
      .map((f) => [f, ...riskById.get(f.riskId)])
      .filter(([, , risk]) => isOpen(risk))
      .map(([f, p, risk]) => ({
        kind: '風險', title: risk.description, project: p.name, ownerId: f.ownerId, due: f.due,
      })),
  ].filter((x) => x.due !== null);

  const all = [...work, ...follow].sort(byDue);
  const soon = today + config.dueSoonDays;
  return {
    overdue: all.filter((x) => x.due < today),
    soon: all.filter((x) => x.due >= today && x.due <= soon),
    milestones: all.filter(
      (x) => x.kind === MILESTONE && x.due > soon && x.due <= today + config.upcomingDays,
    ),
  };
}

// 只加總預算與預估都有填的專案，否則差異會失真
export function budgetOverview(projects) {
  const known = projects.filter((p) => p.budget !== null && p.forecast !== null);
  const sum = (key) => known.reduce((total, p) => total + (p[key] ?? 0), 0);
  const budget = sum('budget');
  const forecast = sum('forecast');
  return {
    budget,
    spent: sum('spent'),
    forecast,
    variance: forecast - budget,
    missing: projects.filter((p) => !known.includes(p)).map((p) => p.name),
    rows: known
      .map((p) => ({ name: p.name, budget: p.budget, spent: p.spent, forecast: p.forecast, variance: p.forecast - p.budget }))
      .sort((a, b) => b.variance - a.variance),
  };
}

export function recentLogs(scope, today, config = CONFIG) {
  const titles = {
    專案: new Map(scope.projects.map((p) => [p.id, p.name])),
    問題: new Map(scope.issues.map((i) => [i.id, i.description])),
    決策: new Map(scope.decisions.map((d) => [d.id, d.question])),
  };
  return scope.logs
    .filter((l) => l.date >= today - config.recentDays && l.date <= today)
    .map((l) => ({ ...l, title: titles[l.targetType]?.get(l.targetId) ?? l.targetId }))
    .sort((a, b) => b.date - a.date);
}

// 等待決定的事：自己要決定的，和等別人決定的
export function pendingDecisions(scope) {
  const names = new Map(scope.projects.map((p) => [p.id, p.name]));
  const reasons = new Map(scope.issues.map((i) => [i.id, i.description]));
  const open = scope.decisions
    .filter(isOpen)
    .sort(byDue)
    .map((d) => ({ ...d, projectName: names.get(d.projectId), because: reasons.get(d.issueId) ?? null }));
  return {
    mine: open.filter((d) => d.deciderId === scope.user.id),
    others: open.filter((d) => d.deciderId !== scope.user.id),
  };
}

export function highRisks(scope) {
  const follow = new Map(scope.riskFollowups.map((f) => [f.riskId, f]));
  return scope.projects
    .flatMap((p) =>
      p.risks
        .filter((r) => r.severity === '高' && isOpen(r))
        .map((r) => ({
          ...r, projectName: p.name, ownerId: follow.get(r.id)?.ownerId, due: follow.get(r.id)?.due ?? null,
        })),
    )
    .sort(byDue);
}

export function milestoneItems(scope, today, config = CONFIG) {
  const { overdue, soon, milestones } = dueItems(scope, today, config);
  const only = (list) => list.filter((x) => x.kind === MILESTONE);
  return { overdue: only(overdue), upcoming: [...only(soon), ...milestones] };
}

// 提出和處理的部門不同，而且還沒解決
export function crossDepartmentIssues(scope) {
  const names = new Map(scope.projects.map((p) => [p.id, p.name]));
  return scope.issues
    .filter((i) => isOpen(i) && i.raisedBy !== i.handledBy)
    .sort(byDue)
    .map((i) => ({ ...i, projectName: names.get(i.projectId) }));
}

// 該去追的事，以及該找誰
export function chaseList(scope, { users, departments }, today, config = CONFIG) {
  const has = (reminder) => scope.projects.filter((p) => p.reminders.includes(reminder));
  const userOf = new Map(users.map((u) => [u.id, u]));
  const headOf = new Map(departments.map((d) => [d.id, d.headId]));
  const names = new Map(scope.projects.map((p) => [p.id, p.name]));
  const overloaded = [...workloads(scope.allocations, today)]
    .filter(([, total]) => total > config.resourceYellow)
    .sort((a, b) => b[1] - a[1])
    .map(([userId, total]) => ({
      userId,
      total,
      headId: headOf.get(userOf.get(userId)?.departmentId),
      parts: scope.allocations
        .filter((a) => a.userId === userId && a.start <= today && today <= a.end)
        .map((a) => ({ name: names.get(a.projectId), ratio: a.ratio })),
    }));
  return {
    stale: has('待更新').sort((a, b) => b.daysSinceUpdate - a.daysSinceUpdate),
    conflict: has('回報與數字矛盾'),
    missing: scope.projects.filter((p) => p.missing.length),
    overloaded,
  };
}

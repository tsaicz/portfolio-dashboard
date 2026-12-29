// 部門主管、專案經理、專案成員首頁的專屬內容。輸入是 scopeFor 的結果。
import { CONFIG } from './config.js';
import { workloads } from './health.js';
import { dependencyState } from './project.js';
import { MILESTONE, SUMMARY } from './rules.js';

const isOpen = (item) => !['已解決', '已決', '已關閉'].includes(item.status);
const byDue = (a, b) => (a.due ?? Infinity) - (b.due ?? Infinity);
const projectNames = (scope) => new Map(scope.projects.map((p) => [p.id, p.name]));

// 一個人目前與之後的投入。scope 要看得到這個人的全部分配，合計才正確
function loadOf(userId, scope, today) {
  const names = projectNames(scope);
  const mine = scope.allocations
    .filter((a) => a.userId === userId)
    .map((a) => ({ name: names.get(a.projectId) ?? '其他專案', ratio: a.ratio, start: a.start, end: a.end }));
  return {
    total: workloads(scope.allocations, today).get(userId) ?? 0,
    now: mine.filter((a) => a.start <= today && today <= a.end),
    next: mine.filter((a) => a.start > today).sort((a, b) => a.start - b.start),
  };
}

// 部門主管：部門每個人（不含主管自己）的工作量，忙的在前
export function departmentPeople(scope, users, today) {
  return users
    .filter((u) => u.departmentId === scope.user.departmentId && u.id !== scope.user.id)
    .map((u) => ({ id: u.id, name: u.name, ...loadOf(u.id, scope, today) }))
    .sort((a, b) => b.total - a.total);
}

export const myLoad = (scope, today) => loadOf(scope.user.id, scope, today);

// 部門主管：還沒解決、由自己部門處理的問題
export function handlingIssues(scope) {
  const names = projectNames(scope);
  return scope.issues
    .filter((i) => isOpen(i) && i.handledBy === scope.user.departmentId)
    .sort(byDue)
    .map((i) => ({ ...i, projectName: names.get(i.projectId) }));
}

// 專案經理：需要更新或確認的事
export function updatesNeeded(scope, today, config = CONFIG) {
  return scope.projects.flatMap((p) => {
    const item = (what, text, owner = null) => ({ projectId: p.id, projectName: p.name, what, text, owner });
    const list = [];
    if (p.missing.length) list.push(item('專案資料', `還沒填：${p.missing.join('、')}`));
    if (p.reminders.includes('回報與數字矛盾')) {
      list.push(item('回報狀態', `你回報「${p.reportedStatus}」，但系統是紅燈，請確認或說明`));
    }
    for (const t of p.tasks) {
      if (!t.history || t.actual >= 1 || t.start > today) continue;
      const [latest] = t.history;
      if (t.type === MILESTONE) {
        if (t.lateDays) list.push(item(t.name, `里程碑已過 ${t.lateDays} 天，請確認是否完成`, t.owner));
      } else if (!latest) {
        list.push(item(t.name, '應該開始了，還沒有進度紀錄', t.owner));
      } else if (latest.confirmed === null) {
        list.push(item(t.name, '開發者已填進度，等你確認', t.owner));
      } else if (today - latest.date > config.staleReminderDays) {
        list.push(item(t.name, `${today - latest.date} 天沒更新進度`, t.owner));
      }
    }
    return list;
  });
}

// 專案經理：和其他專案互相等待，而且前面的工作還沒完成
export const waitingBetweenProjects = (scope, today) =>
  scope.dependencies
    .filter((d) => d.from.actual < 1)
    .map((d) => ({ ...d, ...dependencyState(d, today) }));

// 專案成員：自己的工作，分成逾期、進行中、接下來、已完成
export function myTasks(scope, today) {
  const all = scope.projects
    .flatMap((p) =>
      p.tasks
        .filter((t) => t.type !== SUMMARY && t.owner === scope.user.name)
        .map((t) => ({
          ...t,
          projectId: p.id,
          projectName: p.name,
          due: t.end,
          siblings: p.tasks,
          followers: p.tasks
            .filter((x) => x.predecessors?.includes(t.id) && x.actual < 1)
            .map((x) => ({ name: x.name, owner: x.owner })),
        })),
    )
    .sort((a, b) => a.end - b.end || a.start - b.start);
  const open = all.filter((t) => t.actual < 1);
  const started = (t) => t.actual > 0 || t.start <= today;
  return {
    late: open.filter((t) => t.lateDays > 0),
    doing: open.filter((t) => !t.lateDays && started(t)),
    next: open.filter((t) => !t.lateDays && !started(t)),
    done: all.filter((t) => t.actual >= 1),
  };
}

// 專案成員：自己負責、還沒結案的問題與風險
export function ownedItems(scope) {
  const names = projectNames(scope);
  const risks = new Map(scope.projects.flatMap((p) => p.risks.map((r) => [r.id, { ...r, projectId: p.id }])));
  const mine = (x) => x.ownerId === scope.user.id;
  return [
    ...scope.issues.filter((i) => mine(i) && isOpen(i)).map((i) => ({ ...i, kind: '問題' })),
    ...scope.riskFollowups
      .filter(mine)
      .map((f) => ({ ...risks.get(f.riskId), due: f.due, kind: '風險' }))
      .filter(isOpen),
  ]
    .map((x) => ({ ...x, projectName: names.get(x.projectId) }))
    .sort(byDue);
}

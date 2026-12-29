// 角色與可見範圍的規則，全部集中在這裡。畫面只能使用 scopeFor 回傳的內容。
// 展示版注意：資料檔本身是公開的，這裡只是示範規則，不是真正的權限管制。

const ALL = 'all'; // 全公司
const DEPARTMENT = 'department'; // 自己部門主責或參與的專案
const MANAGED = 'managed'; // 自己負責的專案
const ASSIGNED = 'assigned'; // 有分配任務或人力的專案
const SELF = 'self'; // 只有自己

export const ROLES = Object.freeze({
  高階主管: { projects: ALL, people: ALL, budget: true, decisions: true },
  PMO: { projects: ALL, people: ALL, budget: true, decisions: true },
  部門主管: { projects: DEPARTMENT, people: DEPARTMENT, budget: true, decisions: true },
  專案經理: { projects: MANAGED, people: MANAGED, budget: true, decisions: true },
  專案成員: { projects: ASSIGNED, people: SELF, budget: false, decisions: false },
});

const BUDGET_FIELDS = ['預算', '已花費', '預估完工花費'];

function canSeeProject(rule, user, project, extras) {
  switch (rule.projects) {
    case ALL:
      return true;
    case DEPARTMENT:
      return extras.projectDepartments.some(
        (d) => d.projectId === project.id && d.departmentId === user.departmentId,
      );
    case MANAGED:
      return project.manager === user.name;
    case ASSIGNED:
      return (
        project.tasks.some((t) => t.owner === user.name) ||
        extras.allocations.some((a) => a.projectId === project.id && a.userId === user.id)
      );
    default:
      return false;
  }
}

const hideBudget = (p) => ({
  ...p, budget: null, spent: null, forecast: null, overrun: null, budgetHidden: true,
});

// projects 是 evaluatePortfolio 的結果；extras 是 readExtras 的結果
export function scopeFor(user, projects, extras) {
  const rule = ROLES[user?.role] ?? {}; // 不認得的角色什麼都看不到
  const seen = projects.filter((p) => canSeeProject(rule, user, p, extras));
  const ids = new Set(seen.map((p) => p.id));
  const inScope = (item) => ids.has(item.projectId);

  const departmentOf = new Map(extras.users.map((u) => [u.id, u.departmentId]));
  const allocations = extras.allocations.filter((a) => {
    switch (rule.people) {
      case ALL:
        return true;
      case DEPARTMENT: // 含部門同仁支援其他部門的專案，才看得出工作量
        return departmentOf.get(a.userId) === user.departmentId;
      case MANAGED:
        return inScope(a);
      case SELF:
        return a.userId === user.id;
      default:
        return false;
    }
  });

  const issues = extras.issues.filter(inScope);
  const decisions = rule.decisions ? extras.decisions.filter(inScope) : [];
  const riskIds = new Set(seen.flatMap((p) => p.risks.map((r) => r.id)));

  // 跨專案依賴只要有一端看得到就列出；另一端只提供名稱、日期與進度
  const taskIndex = new Map(projects.flatMap((p) => p.tasks.map((t) => [t.id, [p, t]])));
  const end = (taskId) => {
    const [p, t] = taskIndex.get(taskId);
    return {
      projectId: p.id, projectName: p.name, taskId, taskName: t.name,
      start: t.start, end: t.end, actual: t.actual,
    };
  };
  const dependencies = extras.dependencies
    .map((d) => ({ note: d.note, from: end(d.from), to: end(d.to) }))
    .filter((d) => ids.has(d.from.projectId) || ids.has(d.to.projectId));

  const visible = {
    專案: ids,
    問題: new Set(issues.map((i) => i.id)),
    決策: new Set(decisions.map((d) => d.id)),
    風險: riskIds,
  };
  const logs = extras.logs.filter(
    (l) => visible[l.targetType]?.has(l.targetId) && (rule.budget || !BUDGET_FIELDS.includes(l.field)),
  );

  return {
    user,
    canSeeBudget: rule.budget === true,
    canSeeDecisions: rule.decisions === true,
    canExportAll: rule.projects === ALL,
    people: rule.people, // 人力看得到的範圍
    loadsAreComplete: rule.people !== MANAGED, // 專案經理只看得到自己專案的部分
    projects: rule.budget ? seen : seen.map(hideBudget),
    projectDepartments: extras.projectDepartments.filter(inScope),
    allocations,
    riskFollowups: extras.riskFollowups.filter((r) => riskIds.has(r.riskId)),
    issues,
    decisions,
    dependencies,
    logs,
  };
}

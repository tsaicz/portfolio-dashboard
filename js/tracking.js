// 風險、問題與決策的集中清單。只使用 scopeFor 的結果。
import { CONFIG } from './config.js';
import { isOpen } from './rules.js';

export const KINDS = ['風險', '問題', '決策'];
const normalize = (text) => String(text).normalize('NFKC').toLowerCase();

// 三種資料整理成相同欄位。處理部門：問題用登記的處理部門，其他用負責人的部門
export function trackingItems(scope, { users, departments }, today, config = CONFIG) {
  const projects = new Map(scope.projects.map((p) => [p.id, p]));
  const people = new Map(users.map((u) => [u.id, u]));
  const departmentNames = new Map(departments.map((d) => [d.id, d.name]));
  const followups = new Map(scope.riskFollowups.map((f) => [f.riskId, f]));
  const issues = new Map(scope.issues.map((i) => [i.id, i]));
  const departmentName = (id) => departmentNames.get(id) ?? '';

  const build = (kind, x, more) => {
    const project = projects.get(x.projectId);
    const ownerId = more.ownerId || null;
    const due = more.due ?? null;
    const closed = !isOpen(x);
    const department = departmentName(more.departmentId ?? people.get(ownerId)?.departmentId);
    const owner = people.get(ownerId)?.name ?? '';
    const missing = closed ? [] : [!owner && (kind === '決策' ? '決策者' : '負責人'), due === null && '期限'].filter(Boolean);
    const left = due === null ? null : due - today;
    return {
      kind, id: x.id, title: more.title, projectId: x.projectId, projectName: project.name,
      severity: x.severity ?? null, status: x.status, closed, owner, department, due, missing,
      timing: closed ? '' : left === null ? '' : left < 0 ? 'late' : left <= config.dueSoonDays ? 'soon' : 'later',
      closedOn: more.closedOn ?? null,
      updatedOn: more.updatedOn ?? null,
      updatedBy: people.get(more.updatedBy)?.name ?? '',
      response: more.response ?? null,
      outcome: more.outcome || null,
      raisedBy: departmentName(more.raisedBy),
      task: project.tasks.find((t) => t.id === more.taskId)?.name ?? null,
      because: more.because ?? null,
      decisions: more.decisions ?? [],
      logs: scope.logs
        .filter((l) => l.targetType === kind && l.targetId === x.id)
        .sort((a, b) => b.date - a.date)
        .map((l) => ({ ...l, title: l.field })),
      text: normalize([x.id, more.title, project.name, owner, department].join(' ')),
    };
  };

  return [
    ...scope.projects.flatMap((p) =>
      p.risks.map((r) => {
        const f = followups.get(r.id);
        return build('風險', r, {
          title: r.description, ownerId: f?.ownerId, due: f?.due, response: r.response,
          updatedOn: f?.updatedOn, updatedBy: f?.updatedBy,
        });
      }),
    ),
    ...scope.issues.map((i) =>
      build('問題', i, {
        title: i.description, ownerId: i.ownerId, due: i.due, departmentId: i.handledBy, raisedBy: i.raisedBy,
        taskId: i.taskId, closedOn: i.resolvedOn, updatedOn: i.updatedOn, updatedBy: i.updatedBy,
        decisions: scope.decisions.filter((d) => d.issueId === i.id).map((d) => ({ question: d.question, status: d.status })),
      }),
    ),
    ...scope.decisions.map((d) =>
      build('決策', d, {
        title: d.question, ownerId: d.deciderId, due: d.due, because: issues.get(d.issueId)?.description,
        outcome: d.outcome, closedOn: d.decidedOn, updatedOn: d.updatedOn, updatedBy: d.updatedBy,
      }),
    ),
  ].sort(
    (a, b) =>
      a.closed - b.closed ||
      (a.closed ? (b.closedOn ?? 0) - (a.closedOn ?? 0) : (a.due ?? Infinity) - (b.due ?? Infinity)),
  );
}

export const STATUSES = { open: '還沒結案', closed: '已結案', all: '全部狀態' };
export const TIMINGS = { '': '全部', late: '已逾期', soon: `${CONFIG.dueSoonDays} 天內`, missing: '資料沒填' };

const inTiming = (item, timing) =>
  !timing || (timing === 'missing' ? item.missing.length > 0 : item.timing === timing);

// 空字串代表不限；狀態沒指定時只列還沒結案的
export function filterTracking(items, { q = '', kind = '', project = '', department = '', status = 'open', timing = '' } = {}) {
  const words = normalize(q).split(/\s+/).filter(Boolean);
  return items.filter(
    (x) =>
      words.every((w) => x.text.includes(w)) &&
      (!kind || x.kind === kind) &&
      (!project || x.projectId === project) &&
      (!department || x.department === department) &&
      (status === 'all' || x.closed === (status === 'closed')) &&
      inTiming(x, timing),
  );
}

// 期限按鈕旁的數量：套用其他條件之後，各有幾項
export function timingCounts(items, wanted) {
  return Object.fromEntries(
    Object.keys(TIMINGS).map((timing) => [timing, filterTracking(items, { ...wanted, timing }).length]),
  );
}

export function trackingOptions(items) {
  const unique = (list) => [...new Set(list.filter(Boolean))];
  return {
    kind: KINDS.filter((k) => items.some((x) => x.kind === k)),
    department: unique(items.map((x) => x.department)),
    project: [...new Map(items.map((x) => [x.projectId, x.projectName]))].sort(([a], [b]) => a.localeCompare(b)),
  };
}

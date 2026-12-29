// 人力與預算頁的計算。只使用 scopeFor 的結果。
import { CONFIG } from './config.js';
import { workloads } from './health.js';

export const WEEKS = 8; // 今天加上之後七週

// 今天，以及接下來每個星期一
export function loadDays(today, weeks = WEEKS) {
  const monday = today - ((today + 3) % 7); // 第 0 天是星期四
  return [today, ...Array.from({ length: weeks - 1 }, (_, i) => monday + 7 * (i + 1))];
}

export const loadLevel = (total, config = CONFIG) =>
  total >= config.resourceRed ? '紅' : total > config.resourceYellow ? '黃' : total > 0 ? '綠' : null;

const PLANNED_ROLES = ['專案經理', '專案成員'];

// 第一格是今天，和首頁、部門主管頁的數字相同；之後每格取那一週裡最高的一天
export function peopleLoads(scope, { users, departments }, today, config = CONFIG) {
  const days = loadDays(today);
  const names = new Map(scope.projects.map((p) => [p.id, p.name]));
  const departmentNames = new Map(departments.map((d) => [d.id, d.name]));
  const totals = new Map();
  for (let d = today; d < days.at(-1) + 7; d++) totals.set(d, workloads(scope.allocations, d));
  const allocated = new Set(scope.allocations.map((a) => a.userId));
  const inRange = (u) =>
    scope.people === 'all' ||
    (scope.people === 'department' && u.departmentId === scope.user.departmentId) ||
    u.id === scope.user.id;

  const people = users
    .filter((u) => allocated.has(u.id) || (scope.loadsAreComplete && PLANNED_ROLES.includes(u.role) && inRange(u)))
    .map((u) => {
      const at = (d) => totals.get(d).get(u.id) ?? 0;
      const loads = days.map((d, i) =>
        i === 0 ? at(d) : Math.max(...Array.from({ length: 7 }, (_, n) => at(d + n))),
      );
      return {
        id: u.id, name: u.name, department: departmentNames.get(u.departmentId) ?? '', loads,
        now: scope.allocations
          .filter((a) => a.userId === u.id && a.start <= today && today <= a.end)
          .map((a) => ({ name: names.get(a.projectId) ?? '其他專案', ratio: a.ratio })),
      };
    })
    .sort((a, b) => b.loads[0] - a.loads[0] || Math.max(...b.loads) - Math.max(...a.loads));

  const over = (n) => n > config.resourceYellow;
  return {
    days,
    people,
    overNow: people.filter((p) => over(p.loads[0])),
    // 現在沒有超過，但之後會
    overSoon: people
      .filter((p) => !over(p.loads[0]) && p.loads.some(over))
      .map((p) => ({ ...p, from: days[p.loads.findIndex(over)] })),
    free: people.filter((p) => p.loads[0] === 0),
  };
}

export function departmentLoads(people, config = CONFIG) {
  const groups = new Map(people.map((p) => [p.department, []]));
  for (const p of people) groups.get(p.department).push(p);
  return [...groups]
    .map(([name, list]) => ({
      name: name || '未填部門',
      people: list.length,
      average: list.reduce((sum, p) => sum + p.loads[0], 0) / list.length,
      over: list.filter((p) => p.loads[0] > config.resourceYellow).length,
    }))
    .sort((a, b) => b.average - a.average);
}

// 每個專案花了多少、預計要花多少，都換算成占預算的比例，才能和進度對照
export function budgetRows(projects) {
  const share = (value, budget) => (value === null || !budget ? null : value / budget);
  return projects
    .map((p) => ({
      project: p,
      spentShare: share(p.spent, p.budget),
      forecastShare: share(p.forecast, p.budget),
      variance: p.budget === null || p.forecast === null ? null : p.forecast - p.budget,
      remaining: p.budget === null || p.spent === null ? null : p.budget - p.spent,
      level: p.reasons.find((r) => r.code === 'overrun')?.level ?? null,
    }))
    .sort((a, b) => (b.variance ?? -Infinity) - (a.variance ?? -Infinity));
}

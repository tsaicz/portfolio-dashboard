// 六項健康度指標。只供呈現，不影響專案燈號。沒有資料時是 null，不當成綠燈。
import { CONFIG } from './config.js';
import { MILESTONE, worst } from './rules.js';

export const DIMENSIONS = Object.freeze({
  schedule: '時程',
  budget: '預算',
  milestone: '里程碑',
  resource: '資源',
  scope: '範圍',
  freshness: '更新',
});

const round6 = (n) => Math.round(n * 1e6) / 1e6;

// 每個人在這一天的投入合計（跨全部專案）
export function workloads(allocations, day) {
  const total = new Map();
  for (const a of allocations) {
    if (a.start <= day && day <= a.end) {
      total.set(a.userId, round6((total.get(a.userId) ?? 0) + a.ratio));
    }
  }
  return total;
}

function resourceLevel(project, allocations, loads, day, config) {
  const people = allocations.filter(
    (a) => a.projectId === project.id && a.start <= day && day <= a.end,
  );
  if (!people.length) return null;
  const highest = Math.max(...people.map((a) => loads.get(a.userId)));
  if (highest >= config.resourceRed) return '紅';
  return highest > config.resourceYellow ? '黃' : '綠';
}

export function withHealth(projects, allocations, day, config = CONFIG) {
  const loads = workloads(allocations, day);
  return projects.map((p) => {
    const from = (...codes) =>
      worst(['綠', ...p.reasons.filter((r) => codes.includes(r.code)).map((r) => r.level)]);
    const milestones = p.tasks.filter((t) => t.type === MILESTONE);
    const milestoneLate = milestones.some((t) => t.lateDays > 0) ? '黃' : '綠';
    return {
      ...p,
      health: {
        schedule: from('behind', 'blocked', 'late'),
        budget: p.budget === null || p.forecast === null ? null : from('overrun'),
        milestone: milestones.length ? worst([milestoneLate, from('milestone')]) : null,
        resource: resourceLevel(p, allocations, loads, day, config),
        scope: null, // 目前沒有範圍變更的資料
        freshness: from('stale'),
      },
    };
  });
}

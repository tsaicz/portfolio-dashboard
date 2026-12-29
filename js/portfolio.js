// 專案的整理：燈號統計、優先順序、篩選。燈號一律用最終健康度（overall）。
// 輸入是 evaluatePortfolio 的結果。
import { CONFIG } from './config.js';

export const LIGHTS = ['紅', '黃', '綠'];

export function countLights(projects) {
  return Object.fromEntries(
    LIGHTS.map((light) => [light, projects.filter((p) => p.overall === light).length]),
  );
}

// 紅燈專案最優先的那一個紅燈原因；不是紅燈就沒有
export function mainIssue(project, config = CONFIG) {
  if (project.overall !== '紅') return null;
  const red = project.reasons.filter((r) => r.level === '紅').map((r) => r.code);
  return config.priorityOrder.find((code) => red.includes(code)) ?? 'reported';
}

// 紅、黃、綠；紅燈再依問題影響；最後比計畫完工日，越近越前面
export function sortProjects(projects, config = CONFIG) {
  const issueRank = (p) => config.priorityOrder.indexOf(mainIssue(p, config));
  return [...projects].sort(
    (a, b) =>
      LIGHTS.indexOf(a.overall) - LIGHTS.indexOf(b.overall) ||
      issueRank(a) - issueRank(b) ||
      a.end - b.end,
  );
}

export function topIssues(projects, config = CONFIG) {
  return sortProjects(projects, config)
    .filter((p) => p.overall === '紅')
    .slice(0, config.topCount)
    .map((project) => ({ project, code: mainIssue(project, config) }));
}

export function departments(projects) {
  return [...new Set(projects.map((p) => p.department))];
}

// null 代表不限
export function filterProjects(projects, { department = null, light = null } = {}) {
  return projects.filter(
    (p) =>
      (department === null || p.department === department) && (light === null || p.overall === light),
  );
}

const SEVERITY = ['高', '中', '低'];

// 還沒關閉的風險中，嚴重度最高的一項
export function topRisk(project) {
  const rank = (r) => (SEVERITY.includes(r.severity) ? SEVERITY.indexOf(r.severity) : SEVERITY.length);
  return (
    project.risks.filter((r) => r.status !== '已關閉').sort((a, b) => rank(a) - rank(b))[0] ?? null
  );
}

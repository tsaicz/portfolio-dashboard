// 專案目錄的搜尋與篩選。輸入取自 scopeFor 的結果，只會找看得到的專案。
import { ALL_STAGES, stageOf } from './rules.js';

// 忽略大小寫、全形半形
const normalize = (text) => String(text).normalize('NFKC').toLowerCase();

export function directoryRows(scope, departments) {
  const nameOf = new Map(departments.map((d) => [d.id, d.name]));
  return scope.projects.map((project) => {
    const of = (part) =>
      scope.projectDepartments
        .filter((d) => d.projectId === project.id && d.part === part)
        .map((d) => nameOf.get(d.departmentId));
    const supporting = of('參與');
    return {
      project,
      lead: project.department,
      supporting,
      stage: stageOf(project.actual),
      text: normalize([project.id, project.name, project.manager, project.department, ...supporting].join(' ')),
    };
  });
}

// 空字串代表不限。搜尋可輸入多個詞，要全部符合
export function searchRows(rows, { q = '', department = '', manager = '', light = '', stage = '' } = {}) {
  const words = normalize(q).split(/\s+/).filter(Boolean);
  return rows.filter(
    (r) =>
      words.every((w) => r.text.includes(w)) &&
      (!department || r.lead === department || r.supporting.includes(department)) &&
      (!manager || r.project.manager === manager) &&
      (!light || r.project.overall === light) &&
      (!stage || r.stage === stage),
  );
}

// 只列出目前資料裡真的有的選項
export function searchOptions(rows) {
  const unique = (list) => [...new Set(list.filter(Boolean))];
  return {
    department: unique(rows.flatMap((r) => [r.lead, ...r.supporting])),
    manager: unique(rows.map((r) => r.project.manager)),
    stage: ALL_STAGES.filter((s) => rows.some((r) => r.stage === s)),
  };
}

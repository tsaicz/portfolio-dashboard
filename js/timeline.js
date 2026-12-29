// 時程頁（甘特圖）要顯示的內容：時間範圍、每一條的位置、跨專案的先後關係。
// 只使用 scopeFor 的結果。這裡只計算，不產生畫面。
import { formatDate, parseDate } from './dates.js';
import { dependencyState } from './project.js';
import { MILESTONE, SUMMARY } from './rules.js';

const addMonths = (day, count) => {
  const [year, month] = formatDate(day).split('-').map(Number);
  const index = year * 12 + month - 1 + count;
  return parseDate(`${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-01`);
};

// 時間軸從最早的月初到最晚的月底，並一定包含今天
export function timelineAxis(projects, today) {
  const tasks = projects.flatMap((p) => p.tasks);
  const days = [...projects, ...tasks]
    .flatMap((x) => [x.start, x.end, x.actualStart, x.actualEnd])
    .filter((d) => d !== null && d !== undefined);
  const start = addMonths(Math.min(today, ...days), 0);
  const end = addMonths(Math.max(today, ...days), 1);
  const months = [];
  for (let day = start; day < end; day = addMonths(day, 1)) {
    const [year, month] = formatDate(day).split('-').map(Number);
    months.push({ day, year, month });
  }
  return { start, end, today, months };
}

// 0 到 1，某一天「開始時」在時間軸上的位置
export const position = (axis, day) => (day - axis.start) / (axis.end - axis.start);

// 彙總列與專案沒有自己的實際日期，從底下的工作推算
function actualDates(item, children) {
  if (!children) return [item.actualStart, item.actualEnd];
  const starts = children.map((t) => t.actualStart).filter((d) => d !== null);
  const ends = children.map((t) => t.actualEnd).filter((d) => d !== null);
  return [starts.length ? Math.min(...starts) : null, ends.length ? Math.max(...ends) : null];
}

// 計畫、實際、逾期三段，都含頭尾兩天。沒有的那一段是 null
export function spans(item, today, children = null) {
  const done = item.actual >= 1;
  const [from, to] = actualDates(item, children);
  const until = done ? (to ?? Math.min(today, item.end)) : today;
  const late = until > item.end ? [item.end + 1, until] : null;
  const actual =
    from !== null && from <= until && from <= item.end ? [from, Math.min(until, item.end)] : null;
  return { plan: [item.start, item.end], actual, late: late && [Math.max(late[0], done && from !== null ? from : late[0]), late[1]] };
}

const work = (p) => p.tasks.filter((t) => t.type !== SUMMARY);

const milestoneOf = (t, today) => ({
  name: t.name,
  day: t.actual >= 1 ? (t.actualEnd ?? t.end) : t.end,
  state: t.actual >= 1 ? 'done' : t.end < today ? 'late' : 'open',
});

export const TASK_FILTERS = { open: '還沒完成', late: '已逾期' };

// 每個專案一列，底下是工作。show 空白代表全部工作
export function timelineRows(projects, scope, today, show = '') {
  const waiting = scope.dependencies.filter((d) => d.from.actual < 1);
  return projects
    .map((p) => {
      const wanted = work(p).filter(
        (t) => !show || (t.actual < 1 && (show === 'open' || t.lateDays > 0)),
      );
      const keep = new Set(wanted.map((t) => t.id));
      const childrenOf = (row) => work(p).filter((t) => t.wbs.startsWith(`${row.wbs}.`));
      return {
        project: p,
        lateCount: work(p).filter((t) => t.lateDays > 0).length,
        spans: spans(p, today, work(p)),
        milestones: work(p).filter((t) => t.type === MILESTONE).map((t) => milestoneOf(t, today)),
        tasks: p.tasks
          .filter((t) => (t.type === SUMMARY ? childrenOf(t).some((c) => keep.has(c.id)) : keep.has(t.id)))
          .map((t) => ({
            task: t,
            depth: t.wbs.split('.').length - 1,
            spans: spans(t, today, t.type === SUMMARY ? childrenOf(t) : null),
            milestone: t.type === MILESTONE ? milestoneOf(t, today) : null,
            waitsFor: waiting.filter((d) => d.to.taskId === t.id).map((d) => d.from),
            waitedBy: waiting.filter((d) => d.from.taskId === t.id).map((d) => d.to),
          })),
      };
    })
    .filter((row) => !show || row.tasks.length);
}

export const SORTS = {
  light: '先看嚴重的',
  department: '依主責部門',
  end: '依計畫完工日',
};

// projects 已依嚴重程度排好；其他排法同順位時維持這個順序
export function orderProjects(projects, order) {
  if (order === 'end') return [...projects].sort((a, b) => a.end - b.end);
  if (order === 'department') {
    const names = [...new Set(projects.map((p) => p.department))];
    return [...projects].sort((a, b) => names.indexOf(a.department) - names.indexOf(b.department));
  }
  return projects;
}

const LEVELS = ['紅', '黃', '綠'];

// 專案之間的先後關係，有問題的在前
export function crossDependencies(scope, today) {
  return scope.dependencies
    .map((d) => ({ ...d, ...dependencyState(d, today) }))
    .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.to.start - b.to.start);
}

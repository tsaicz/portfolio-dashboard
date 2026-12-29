// 匯出成 CSV。總表與追蹤清單只含目前視角看得到的內容。
import { toCsv } from './csv.js';
import { formatDate } from './dates.js';
import { describeReason } from './describe.js';
import { CSV_FILES, EXTRA_FILES, flatTasks, writeTable } from './model.js';
import { sortProjects } from './portfolio.js';
import { stageOf } from './rules.js';

const round = (n) => Math.round(n * 1000) / 1000;
const day = (d) => (d === null ? '' : formatDate(d));

export function portfolioCsv(scope) {
  const columns = [
    ['專案編號', (p) => p.id],
    ['專案名稱', (p) => p.name],
    ['主責部門', (p) => p.department],
    ['專案經理', (p) => p.manager],
    ['最終燈號', (p) => p.overall],
    ['負責人回報', (p) => p.reportedStatus],
    ['系統燈號', (p) => p.light],
    ['原因', (p) => p.reasons.map((r) => describeReason(p, r.code)).join('；')],
    ['階段', (p) => stageOf(p.actual)],
    ['實際進度', (p) => round(p.actual)],
    ['預計進度', (p) => round(p.planned)],
    ['計畫開始', (p) => day(p.start)],
    ['計畫完工', (p) => day(p.end)],
    ...(scope.canSeeBudget
      ? [
          ['核定預算', (p) => p.budget],
          ['實際支出', (p) => p.spent],
          ['預估完工成本', (p) => p.forecast],
          ['預算差異', (p) => (p.budget === null || p.forecast === null ? null : p.forecast - p.budget)],
        ]
      : []),
  ];
  return toCsv(columns.map(([name]) => name), sortProjects(scope.projects).map((p) => columns.map(([, get]) => get(p))));
}

// items 是 trackingItems 的結果
export function trackingCsv(items) {
  const columns = [
    ['類型', (x) => x.kind],
    ['編號', (x) => x.id],
    ['內容', (x) => x.title],
    ['專案', (x) => x.projectName],
    ['嚴重度', (x) => x.severity],
    ['狀態', (x) => x.status],
    ['負責人或決策者', (x) => x.owner],
    ['處理部門', (x) => x.department],
    ['期限', (x) => day(x.due)],
    ['結案日', (x) => day(x.closedOn)],
    ['因應方式或決定', (x) => x.outcome ?? x.response],
  ];
  return toCsv(columns.map(([name]) => name), items.map((x) => columns.map(([, get]) => get(x))));
}

// 可以再匯入的完整資料，一個檔案一份；沒有內容的檔案不列
export function fullExport(data, extras) {
  const all = { ...data, tasks: flatTasks(data.tasks), ...extras };
  return Object.entries({ ...CSV_FILES, ...EXTRA_FILES })
    .filter(([key]) => key in CSV_FILES || all[key].length)
    .map(([key, file]) => ({ key, name: file.split('/').pop(), required: key in CSV_FILES, text: writeTable(key, all[key]) }));
}

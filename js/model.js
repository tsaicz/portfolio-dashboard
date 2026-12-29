// 把四個 CSV 的文字轉成程式使用的資料。這裡只負責讀取，不判斷燈號。
import { parseCsv } from './csv.js';
import { parseDate } from './dates.js';

const text = (v) => v;
const number = (v) => {
  if (v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error('應該是數字');
  return n;
};
const date = (v) => {
  if (v === '') return null;
  const d = parseDate(v);
  if (d === null) throw new Error('應該是像 2026-12-29 這樣的日期');
  return d;
};

const TABLES = {
  projects: {
    file: 'projects.csv',
    fields: {
      id: ['專案編號', text],
      name: ['專案名稱', text],
      department: ['部門', text],
      manager: ['負責人PJM', text],
      reportedStatus: ['PJM回報狀態', text],
      start: ['計畫開始', date],
      end: ['計畫完成', date],
      budget: ['預算', number],
      spent: ['已花費', number],
      forecast: ['預估完工花費', number],
    },
  },
  tasks: {
    file: 'wbs.csv',
    fields: {
      id: ['任務代碼', text],
      projectId: ['專案編號', text],
      wbs: ['WBS編號', text],
      name: ['任務名稱', text],
      type: ['類型', text],
      owner: ['任務負責人', text],
      start: ['計畫開始', date],
      end: ['計畫完成', date],
      weight: ['權重', number],
      pre1: ['前置任務1', text],
      pre2: ['前置任務2', text],
      actualStart: ['實際開始', date],
      actualEnd: ['實際完成', date],
    },
  },
  updates: {
    file: 'weekly_progress.csv',
    fields: {
      date: ['更新日', date],
      taskId: ['任務代碼', text],
      developer: ['開發者填報', number],
      confirmed: ['PJM確認', number],
      reason: ['PJM調整原因', text],
    },
  },
  risks: {
    file: 'risks.csv',
    fields: {
      id: ['風險編號', text],
      projectId: ['專案編號', text],
      description: ['風險說明', text],
      severity: ['嚴重度', text],
      status: ['狀態', text],
      response: ['因應方式', text],
    },
  },
};

export const CSV_FILES = Object.fromEntries(
  Object.entries(TABLES).map(([key, t]) => [key, t.file]),
);

const DATE_FIELDS = Object.fromEntries(
  Object.entries(TABLES).map(([key, t]) => [
    key,
    Object.keys(t.fields).filter((f) => t.fields[f][1] === date),
  ]),
);

function readTable({ file, fields }, source) {
  const { columns, rows } = parseCsv(source);
  for (const [column] of Object.values(fields)) {
    if (!columns.includes(column)) throw new Error(`${file} 缺少「${column}」欄位`);
  }
  return rows.map(({ line, values }) => {
    const item = {};
    for (const [key, [column, convert]] of Object.entries(fields)) {
      try {
        item[key] = convert(values[column]);
      } catch (e) {
        throw new Error(
          `${file} 第 ${line} 列的「${column}」${e.message}，目前是「${values[column]}」`,
        );
      }
    }
    return item;
  });
}

// texts：{ projects, tasks, updates, risks }，各為一個 CSV 的完整文字
export function readDataset(texts) {
  const data = Object.fromEntries(
    Object.entries(TABLES).map(([key, table]) => [key, readTable(table, texts[key])]),
  );
  data.tasks = data.tasks.map(({ pre1, pre2, ...t }) => ({
    ...t,
    predecessors: [pre1, pre2].filter(Boolean),
  }));
  return data;
}

// 示範模式用：全部日期一起平移，回傳新的資料，不更動原本的
export function shiftDataset(data, days) {
  return Object.fromEntries(
    Object.entries(data).map(([key, items]) => [
      key,
      items.map((item) => {
        const moved = { ...item };
        for (const f of DATE_FIELDS[key]) if (moved[f] !== null) moved[f] += days;
        return moved;
      }),
    ]),
  );
}

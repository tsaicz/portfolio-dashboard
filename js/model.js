// 把 CSV 的文字轉成程式使用的資料。TABLES 是原有的四個檔案，EXTRA_TABLES 是 V2 新增的。
// 這裡只負責讀取，不判斷燈號。
import { parseCsv, toCsv } from './csv.js';
import { formatDate, parseDate } from './dates.js';

const text = (v) => v;
const number = (v) => {
  if (v === '') return null;
  const n = Number(v.replace(/^(-?\d{1,3})((?:,\d{3})+)(\.\d+)?$/, (all) => all.replaceAll(',', '')));
  if (!Number.isFinite(n)) throw new Error('應該是數字');
  return n;
};
const date = (v) => {
  if (v === '') return null;
  // Excel 存檔時常把日期改成 2026/1/5
  const d = parseDate(v.replace(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/, (_, y, m, day) => `${y}-${m.padStart(2, '0')}-${day.padStart(2, '0')}`));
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

// 建立與更新的紀錄，重要的新資料都有
const AUDIT = {
  createdBy: ['建立者', text],
  createdOn: ['建立日', date],
  updatedBy: ['更新者', text],
  updatedOn: ['更新日', date],
  source: ['資料來源', text],
};

const EXTRA_TABLES = {
  departments: {
    file: 'v2/departments.csv',
    fields: { id: ['部門代碼', text], name: ['部門名稱', text], headId: ['主管代碼', text] },
  },
  users: {
    file: 'v2/users.csv',
    fields: {
      id: ['使用者代碼', text],
      name: ['姓名', text],
      departmentId: ['部門代碼', text],
      role: ['角色', text],
    },
  },
  projectDepartments: {
    file: 'v2/project_departments.csv',
    fields: {
      projectId: ['專案編號', text],
      departmentId: ['部門代碼', text],
      part: ['參與方式', text],
    },
  },
  allocations: {
    file: 'v2/allocations.csv',
    fields: {
      userId: ['使用者代碼', text],
      projectId: ['專案編號', text],
      ratio: ['投入比例', number],
      start: ['開始日', date],
      end: ['結束日', date],
    },
  },
  dependencies: {
    file: 'v2/project_dependencies.csv',
    fields: { from: ['前置任務', text], to: ['後續任務', text], note: ['說明', text] },
  },
  riskFollowups: {
    file: 'v2/risk_followups.csv',
    fields: { riskId: ['風險編號', text], ownerId: ['負責人代碼', text], due: ['處理期限', date], ...AUDIT },
  },
  issues: {
    file: 'v2/issues.csv',
    fields: {
      id: ['問題編號', text],
      projectId: ['專案編號', text],
      taskId: ['相關任務', text],
      description: ['問題說明', text],
      severity: ['嚴重度', text],
      status: ['狀態', text],
      raisedBy: ['提出部門', text],
      handledBy: ['處理部門', text],
      ownerId: ['負責人代碼', text],
      due: ['處理期限', date],
      resolvedOn: ['解決日', date],
      ...AUDIT,
    },
  },
  decisions: {
    file: 'v2/decisions.csv',
    fields: {
      id: ['決策編號', text],
      projectId: ['專案編號', text],
      issueId: ['相關問題', text],
      question: ['待決事項', text],
      status: ['狀態', text],
      deciderId: ['決策者代碼', text],
      due: ['決策期限', date],
      outcome: ['決定內容', text],
      decidedOn: ['決定日', date],
      ...AUDIT,
    },
  },
  logs: {
    file: 'v2/update_logs.csv',
    fields: {
      id: ['紀錄編號', text],
      date: ['日期', date],
      userId: ['使用者代碼', text],
      targetType: ['對象類型', text],
      targetId: ['對象編號', text],
      field: ['欄位', text],
      before: ['原值', text],
      after: ['新值', text],
      reason: ['原因', text],
    },
  },
};

const ALL_TABLES = { ...TABLES, ...EXTRA_TABLES };
const filesOf = (tables) =>
  Object.fromEntries(Object.entries(tables).map(([key, t]) => [key, t.file]));
export const CSV_FILES = filesOf(TABLES);
export const EXTRA_FILES = filesOf(EXTRA_TABLES);

const DATE_FIELDS = Object.fromEntries(
  Object.entries(ALL_TABLES).map(([key, t]) => [
    key,
    Object.keys(t.fields).filter((f) => t.fields[f][1] === date),
  ]),
);

// 讀一個檔案，收集全部錯誤。lines 是每一筆在檔案中的列號
export function checkTable(key, source) {
  const { file, fields } = ALL_TABLES[key];
  const { columns, rows, overflow } = parseCsv(source);
  const missing = Object.values(fields).filter(([column]) => !columns.includes(column));
  if (missing.length) {
    return { items: [], lines: [], errors: missing.map(([column]) => `${file} 缺少「${column}」欄位`) };
  }
  const errors = overflow.map((line) => `${file} 第 ${line} 列的內容比欄位多，文字裡如果有逗號，前後要加雙引號`);
  const items = rows.map(({ line, values }) => {
    const item = {};
    for (const [name, [column, convert]] of Object.entries(fields)) {
      try {
        item[name] = convert(values[column]);
      } catch (e) {
        item[name] = null;
        errors.push(`${file} 第 ${line} 列的「${column}」${e.message}，目前是「${values[column]}」`);
      }
    }
    return item;
  });
  return { items, lines: rows.map((r) => r.line), errors };
}

function readTable(key, source) {
  const { items, errors } = checkTable(key, source);
  if (errors.length) throw new Error(errors[0]);
  return items;
}

// 寫成可以再匯入的 CSV
export function writeTable(key, items) {
  const fields = Object.entries(ALL_TABLES[key].fields);
  return toCsv(
    fields.map(([, [column]]) => column),
    items.map((item) =>
      fields.map(([name, [, convert]]) =>
        convert === date && item[name] !== null ? formatDate(item[name]) : item[name],
      ),
    ),
  );
}

export const columnOf = (key, field) => ALL_TABLES[key].fields[field][0];

// 依欄位名稱認出是哪一種檔案，改過檔名也認得
export function tableOf(source) {
  const { columns } = parseCsv(source);
  return (
    Object.keys(ALL_TABLES).find((key) =>
      Object.values(ALL_TABLES[key].fields).every(([column]) => columns.includes(column)),
    ) ?? null
  );
}

// texts：{ projects, tasks, updates, risks }，各為一個 CSV 的完整文字
export function readDataset(texts) {
  const data = Object.fromEntries(
    Object.keys(TABLES).map((key) => [key, readTable(key, texts[key])]),
  );
  data.tasks = data.tasks.map(({ pre1, pre2, ...t }) => ({
    ...t,
    predecessors: [pre1, pre2].filter(Boolean),
  }));
  return data;
}

// readDataset 的相反，供匯出用
export const flatTasks = (tasks) =>
  tasks.map((t) => ({ ...t, pre1: t.predecessors[0] ?? '', pre2: t.predecessors[1] ?? '' }));

// V2 新增的資料，內容與 readDataset 分開，原有計算不受影響
export function readExtras(texts) {
  return Object.fromEntries(
    Object.keys(EXTRA_TABLES).map((key) => [key, readTable(key, texts[key])]),
  );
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

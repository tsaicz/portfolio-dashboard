// 匯入 CSV：認出檔案、檢查內容，並用白話指出哪個檔案哪一列有問題。
// 只處理文字，不碰畫面，也不會把資料傳出去。
import { ROLES } from './access.js';
import { CSV_FILES, EXTRA_FILES, checkTable, columnOf, readDataset, readExtras, tableOf, writeTable } from './model.js';
import { MILESTONE, REPORTED_LIGHT, SUMMARY } from './rules.js';

const FILES = { ...CSV_FILES, ...EXTRA_FILES };
const shortName = (file) => file.split('/').pop();
export const fileName = (key) => shortName(FILES[key]);
export const REQUIRED = Object.keys(CSV_FILES);

// Excel 在繁體中文 Windows 存的 CSV 常是 Big5
export function decodeText(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('big5').decode(bytes);
  }
}

const SEVERITY = ['高', '中', '低'];
// required：必填。refs：編號要存在於哪個檔案。choices：只能填這些（空白由 required 決定）
// ratio：0 到 1。positive：不能是負數。order：前面的日期不能晚於後面
const RULES = {
  projects: {
    required: ['id', 'name', 'start', 'end'], choices: { reportedStatus: Object.keys(REPORTED_LIGHT) },
    positive: ['budget', 'spent', 'forecast'], order: [['start', 'end']],
  },
  tasks: {
    required: ['id', 'projectId', 'wbs', 'name', 'type', 'start', 'end'], refs: { projectId: 'projects' },
    choices: { type: [SUMMARY, '任務', MILESTONE] }, positive: ['weight'],
    order: [['start', 'end'], ['actualStart', 'actualEnd']],
  },
  updates: { required: ['date', 'taskId'], refs: { taskId: 'tasks' }, ratio: ['developer', 'confirmed'] },
  risks: { required: ['id', 'projectId', 'description', 'severity', 'status'], refs: { projectId: 'projects' }, choices: { severity: SEVERITY } },
  departments: { required: ['id', 'name'] },
  users: { required: ['id', 'name', 'role'], refs: { departmentId: 'departments' }, choices: { role: Object.keys(ROLES) } },
  projectDepartments: {
    required: ['projectId', 'departmentId', 'part'], refs: { projectId: 'projects', departmentId: 'departments' }, choices: { part: ['主責', '參與'] },
  },
  allocations: {
    required: ['userId', 'projectId', 'ratio', 'start', 'end'], refs: { userId: 'users', projectId: 'projects' }, positive: ['ratio'], order: [['start', 'end']],
  },
  dependencies: { required: ['from', 'to'], refs: { from: 'tasks', to: 'tasks' } },
  riskFollowups: { required: ['riskId'], refs: { riskId: 'risks', ownerId: 'users' } },
  issues: {
    required: ['id', 'projectId', 'description', 'severity', 'status'], choices: { severity: SEVERITY },
    refs: { projectId: 'projects', ownerId: 'users', raisedBy: 'departments', handledBy: 'departments' },
  },
  decisions: { required: ['id', 'projectId', 'question', 'status'], refs: { projectId: 'projects', issueId: 'issues', deciderId: 'users' } },
  logs: { required: ['id', 'date', 'targetType', 'targetId', 'field'], refs: { userId: 'users' } },
};

const blank = (v) => v === undefined || v === null || v === ''; // 有些檔案沒有編號欄

function checkContent(tables) {
  const errors = [];
  const idsOf = Object.fromEntries(
    Object.keys(FILES).map((key) => [key, new Set((tables[key]?.items ?? []).map((x) => x.id))]),
  );
  for (const [key, { items, lines }] of Object.entries(tables)) {
    const rule = RULES[key];
    const seen = new Set();
    items.forEach((item, i) => {
      const say = (field, problem) =>
        errors.push(`${fileName(key)} 第 ${lines[i]} 列的「${columnOf(key, field)}」${problem}`);
      for (const f of rule.required) if (blank(item[f])) say(f, '沒有填');
      if (!blank(item.id)) {
        if (seen.has(item.id)) say('id', `重複了，「${item.id}」已經用過`);
        seen.add(item.id);
      }
      for (const [f, target] of Object.entries(rule.refs ?? {})) {
        if (!blank(item[f]) && !idsOf[target].has(item[f])) say(f, `是「${item[f]}」，但 ${fileName(target)} 裡沒有這個編號`);
      }
      for (const [f, allowed] of Object.entries(rule.choices ?? {})) {
        if (!blank(item[f]) && !allowed.includes(item[f])) say(f, `是「${item[f]}」，只能填${allowed.map((a) => `「${a}」`).join('、')}`);
      }
      for (const f of rule.ratio ?? []) {
        if (item[f] !== null && (item[f] < 0 || item[f] > 1)) say(f, `是「${item[f]}」，要填 0 到 1，例如 60% 填 0.6`);
      }
      for (const f of rule.positive ?? []) if (item[f] !== null && item[f] < 0) say(f, '不能是負數');
      for (const [from, to] of rule.order ?? []) {
        if (item[from] !== null && item[to] !== null && item[from] > item[to]) say(to, `早於「${columnOf(key, from)}」`);
      }
    });
  }

  // 任務之間的關係
  const { items: tasks, lines } = tables.tasks;
  const projectOf = new Map(tasks.map((t) => [t.id, t.projectId]));
  tasks.forEach((t, i) => {
    const say = (field, problem) =>
      errors.push(`${fileName('tasks')} 第 ${lines[i]} 列的「${columnOf('tasks', field)}」${problem}`);
    if (t.type === '任務' && t.weight === null) say('weight', '沒有填，任務要有權重才能計算專案進度');
    for (const f of ['pre1', 'pre2']) {
      if (!t[f]) continue;
      if (t[f] === t.id) say(f, '不能是自己');
      else if (projectOf.get(t[f]) !== t.projectId) say(f, `是「${t[f]}」，同一個專案裡沒有這個任務`);
    }
  });
  return errors;
}

// files：[{ name, text }]。成功時 texts 可以交給 readImported；有任何錯誤就不能使用
export function checkImport(files) {
  const errors = [];
  const texts = {};
  for (const { name, text } of files) {
    if (/\.(xlsx?|ods)$/i.test(name)) {
      errors.push(`${name} 是試算表檔案，請先在試算表裡另存成 CSV，一個工作表存一個檔案`);
      continue;
    }
    const byName = Object.keys(FILES).find((key) => fileName(key) === name.toLowerCase());
    const key = tableOf(text) ?? byName;
    if (!key) errors.push(`認不出 ${name} 是哪一種資料，請用這一頁下載的範例檔當格式`);
    else if (texts[key] !== undefined) errors.push(`${name} 和另一個檔案都是 ${fileName(key)} 的內容，請只選一個`);
    else texts[key] = text;
  }
  for (const key of REQUIRED) {
    if (texts[key] === undefined) errors.push(`還缺少 ${fileName(key)}`);
  }
  const tables = Object.fromEntries(Object.entries(texts).map(([key, text]) => [key, checkTable(key, text)]));
  errors.push(...Object.values(tables).flatMap((t) => t.errors));
  // 格式都讀得懂之後，再檢查內容是否合理，避免同一個錯誤報好幾次
  if (!errors.length) {
    if (!tables.projects.items.length) errors.push('projects.csv 裡沒有任何專案');
    errors.push(...checkContent(tables));
  }
  const counts = Object.fromEntries(Object.entries(tables).map(([key, t]) => [key, t.items.length]));
  return { errors, texts, counts };
}

// 沒有匯入 V2 資料時補上最少的內容，讓每一頁都能使用
export function readImported(texts) {
  const data = readDataset(texts);
  const extras = readExtras(
    Object.fromEntries(Object.keys(EXTRA_FILES).map((key) => [key, texts[key] ?? writeTable(key, [])])),
  );
  if (!extras.departments.length) {
    const names = [...new Set(data.projects.map((p) => p.department).filter(Boolean))];
    extras.departments = names.map((name) => ({ id: name, name, headId: '' }));
  }
  if (!extras.projectDepartments.length) {
    const idOf = new Map(extras.departments.map((d) => [d.name, d.id]));
    extras.projectDepartments = data.projects
      .filter((p) => idOf.has(p.department))
      .map((p) => ({ projectId: p.id, departmentId: idOf.get(p.department), part: '主責' }));
  }
  if (!extras.users.length) {
    extras.users = [{ id: 'ALL', name: '看全部資料', departmentId: '', role: 'PMO' }];
  }
  return { data, extras };
}

// 只存在目前這個瀏覽器分頁，關掉分頁就會清除
const STORE = 'portfolio-dashboard-import';
export const storage = {
  load() {
    const saved = sessionStorage.getItem(STORE);
    return saved ? JSON.parse(saved) : null;
  },
  save(texts) {
    sessionStorage.setItem(STORE, JSON.stringify(texts));
  },
  clear() {
    sessionStorage.removeItem(STORE);
  },
};

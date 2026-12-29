// 匯入與匯出頁的 HTML
import { esc, muted } from './html.js';
import { fileName } from './import.js';

const SHOWN = 20;
const NAMES = {
  projects: '專案', tasks: '工作與里程碑', updates: '每週進度', risks: '風險', departments: '部門', users: '使用者與角色',
  projectDepartments: '主責與參與部門', allocations: '人力分配', dependencies: '專案之間的等待', riskFollowups: '風險負責人與期限',
  issues: '問題', decisions: '決策', logs: '更新紀錄',
};

export function renderErrors(errors) {
  const rest = errors.length - SHOWN;
  return `<h3>找到 ${errors.length} 個問題，還沒有匯入</h3>
    <p>修正檔案後再選一次。原本的畫面沒有改變。</p>
    <ul class="problems">${errors.slice(0, SHOWN).map((e) => `<li>${esc(e)}</li>`).join('')}</ul>
    ${rest > 0 ? `<p class="muted">還有 ${rest} 個，先修正上面的再試。</p>` : ''}`;
}

export function renderReady(counts) {
  return `<h3>檢查完成，可以使用</h3>
    <ul class="ready">${Object.entries(counts).map(([key, n]) => `<li>${NAMES[key]} ${muted(`${fileName(key)}・${n} 筆`)}</li>`).join('')}</ul>
    <button id="apply" type="button" class="primary">改看這份資料</button>`;
}

export function renderFiles(files) {
  const row = (f) => `<li><button type="button" data-file="${esc(f.name)}">下載 ${esc(f.name)}</button> ${NAMES[f.key]}</li>`;
  const more = files.filter((f) => !f.required);
  return `<h3>必要的 4 個檔案</h3><ul class="files">${files.filter((f) => f.required).map(row).join('')}</ul>
    ${more.length ? `<details><summary>其他 ${more.length} 個檔案（可以不匯入）</summary><ul class="files">${more.map(row).join('')}</ul></details>` : ''}`;
}

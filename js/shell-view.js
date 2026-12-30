// 每一頁共用的頁首：網站名稱、導覽、示範視角、最近更新。
import { ROLES } from './access.js';
import { formatDate } from './dates.js';
import { money } from './describe.js';
import { esc } from './html.js';
import { pageUrl } from './links.js';

export const PAGES = [
  ['index.html', '總覽'],
  ['projects.html', '專案目錄'],
  ['timeline.html', '時程'],
  ['tracking.html', '風險與問題'],
  ['resources.html', '人力與預算'],
  ['report.html', '週報'],
  ['data.html', '匯入與匯出'],
  ['about.html', '作品說明'],
];

export function renderNav(current, user) {
  return PAGES.map(
    ([page, label]) =>
      `<a href="${esc(pageUrl(page, { user }))}"${page === current ? ' aria-current="page"' : ''}>${label}</a>`,
  ).join('');
}

export function renderHeader() {
  return `<div class="top-inner">
      <div class="brand"><strong>專案組合儀表板</strong> <span class="muted">截至 <span id="today"></span></span></div>
      <nav id="nav" aria-label="主要頁面"></nav>
      <div class="tools">
        <label for="user">示範視角</label>
        <select id="user"></select>
        <details id="notice" class="notice">
          <summary>最近更新 <span id="notice-count" class="count"></span></summary>
          <ul id="notices" class="card"></ul>
        </details>
      </div>
    </div>
    <div id="banner" class="banner" hidden><p>目前顯示你匯入的資料，只留在這個瀏覽器分頁，關掉分頁就會清除。</p>
      <button id="leave" type="button">換回示範資料</button></div>`;
}

export function renderUserOptions(users) {
  return Object.keys(ROLES)
    .map((role) => {
      const people = users.filter((u) => u.role === role);
      const options = people
        .map((u) => `<option value="${esc(u.id)}">${esc(u.role)}：${esc(u.name)}</option>`)
        .join('');
      return people.length ? `<optgroup label="${esc(role)}">${options}</optgroup>` : '';
    })
    .join('');
}

export function renderNotifications(logs, nameOf, empty = '最近 7 天沒有更新。') {
  if (!logs.length) return `<li class="muted">${empty}</li>`;
  const show = (log, value) =>
    log.field === '預估完工花費' && value !== '' ? money(Number(value)) : value || '空白';
  return logs
    .map(
      (l) => `<li><span class="muted">${formatDate(l.date)}</span>
        <strong>${esc(l.title)}</strong>
        <span>${esc(nameOf(l.userId))}把${esc(l.field)}從「${esc(show(l, l.before))}」改成「${esc(show(l, l.after))}」</span>
        <span class="muted">原因：${esc(l.reason)}</span></li>`,
    )
    .join('');
}

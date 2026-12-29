// 專案詳細頁的 HTML
import { formatDate } from './dates.js';
import { describeHealth, describeReason, money, percent, ruleOf } from './describe.js';
import { DIMENSIONS } from './health.js';
import { signedMoney } from './home-view.js';
import { badge, due, esc, icon, muted, progress } from './html.js';
import { taskState } from './project.js';
import { MILESTONE, REPORTED_LIGHT, SUMMARY, stageOf } from './rules.js';

const date = (day) => `<span class="date">${formatDate(day)}</span>`;
const period = (from, to) => (from === to ? date(from) : `${date(from)} 至 ${date(to)}`);

export function renderIntro({ project: p, departments }, departmentName) {
  const of = (part) =>
    departments.filter((d) => d.part === part).map((d) => departmentName(d.departmentId)).join('、');
  const row = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  return `<div class="title-row"><h1>${esc(p.name)}</h1>${badge(p.overall)}</div>
    <dl class="facts">
      ${row('專案編號', esc(p.id))}
      ${row('主責部門', esc(p.department || '未填'))}
      ${row('參與部門', esc(of('參與') || '沒有'))}
      ${row('專案經理', esc(p.manager || '未填'))}
      ${row('階段', stageOf(p.actual))}
      ${row('計畫期間', period(p.start, p.end))}
    </dl>
    <div class="intro-progress">${progress(p)}</div>`;
}

export function renderWhy(p) {
  const reported = REPORTED_LIGHT[p.reportedStatus];
  const ordered = [...p.reasons].sort((a, b) => (b.level === '紅') - (a.level === '紅'));
  const notes = p.reminders.filter((r) => r !== '回報與數字矛盾');
  return `<ul class="verdicts">
      <li>${muted('負責人回報')}<span>${esc(p.reportedStatus || '未填')}</span>${reported ? badge(reported) : muted('不列入')}</li>
      <li>${muted('系統計算')}<span>${p.reasons.length ? `找到 ${p.reasons.length} 個原因` : '沒有異常'}</span>${badge(p.light)}</li>
      <li><strong>最終燈號</strong>${muted('取較嚴重的一個')}${badge(p.overall)}</li>
    </ul>
    ${p.reminders.includes('回報與數字矛盾') ? '<p><span class="note">負責人回報「正常」，與系統燈號矛盾</span></p>' : ''}
    ${ordered.length
      ? `<ul class="reasons">${ordered
          .map((r) => `<li>${icon(r.level)}<div><strong>${esc(describeReason(p, r.code))}</strong>${muted(`規則：${esc(ruleOf(r.code))}`)}</div></li>`)
          .join('')}</ul>`
      : ''}
    ${notes.length ? `<p>${muted('提醒，不影響燈號：')} ${notes.map((n) => `<span class="note">${esc(n)}</span>`).join('')}</p>` : ''}`;
}

export function renderHealth(p) {
  return Object.entries(DIMENSIONS)
    .map(([key, name]) => {
      const level = p.health[key];
      return `<li><span class="health-name">${esc(name)}</span>
        <span>${level ? badge(level) : muted('無資料')}</span>
        <span class="health-text">${esc(describeHealth(p, key))}</span></li>`;
    })
    .join('');
}

export function renderHistory(points) {
  return points
    .map(
      (h, i) => `<tr><th scope="row">${formatDate(h.day)}${i === 0 ? muted(' 今天') : ''}</th>
        <td>${badge(h.overall)}</td>
        <td>${h.reasons.map((r) => esc(r.label)).join('、') || muted('沒有異常')}</td>
        <td>${esc(h.reportedStatus || '未填')}</td>
        <td class="num">${percent(h.actual)}</td><td class="num">${percent(h.planned)}</td></tr>`,
    )
    .join('');
}

function taskHistory(t) {
  if (!t.history?.length) return '';
  const value = (v) => (v === null ? '未填' : percent(v));
  return `<details><summary>${t.history.length} 次更新</summary><ul class="updates">${t.history
    .map(
      (u) => `<li>${muted(formatDate(u.date))}
        <span>開發者 ${value(u.developer)}，PJM 確認 ${value(u.confirmed)}</span>
        ${u.reason ? `<span>調整原因：${esc(u.reason)}</span>` : ''}</li>`,
    )
    .join('')}</ul></details>`;
}

const TASK_NOTES = { 停滯: '兩週沒有進展', 認知差距大: '開發者與 PJM 認知差距大' };

export function renderTasks(p, today, user) {
  return p.tasks
    .map((t) => {
      const depth = t.wbs.split('.').length - 1;
      const summary = t.type === SUMMARY;
      const state = taskState(t, p.tasks, today);
      const blocked = (t.blocking ?? []).map((id) => p.tasks.find((x) => x.id === id).name);
      const status = state
        ? `<span class="${state.late ? 'late-text' : ''}">${esc(state.label)}</span>
          ${blocked.length ? `<span class="late-text">卡住「${blocked.map(esc).join('」「')}」</span>` : ''}
          ${t.reminders.map((r) => `<span class="note">${esc(TASK_NOTES[r] ?? r)}</span>`).join('')}`
        : '';
      const actualDates = t.actualStart
        ? muted(`實際 ${t.actualEnd ? period(t.actualStart, t.actualEnd) : `${date(t.actualStart)} 開始`}`)
        : '';
      return `<tr role="row" class="${summary ? 'summary' : ''}">
        <th role="rowheader" scope="row" class="t-name" style="--depth:${depth}">${muted(esc(t.wbs))} ${esc(t.name)}
          ${t.type === MILESTONE ? '<span class="tag">里程碑</span>' : ''}
          ${t.owner && t.owner === user.name ? '<span class="note">你的工作</span>' : ''}</th>
        <td role="cell" class="t-owner">${esc(t.owner || '')}</td>
        <td role="cell" class="t-dates">${period(t.start, t.end)}${actualDates}</td>
        <td role="cell" class="c-progress">${t.type === MILESTONE ? '' : `${bar(t)}${taskHistory(t)}`}</td>
        <td role="cell" class="t-state">${status}</td>
      </tr>`;
    })
    .join('');
}

function bar(t) {
  return `<div class="bar" aria-hidden="true"><span class="bar-fill" style="width:${t.actual * 100}%"></span>
      <span class="bar-plan" style="left:${t.planned * 100}%"></span></div>
    <span class="figures">實際 ${percent(t.actual)}${muted(`預計 ${percent(t.planned)}`)}</span>`;
}

function items(list, empty, render) {
  return list.length ? `<ul class="items">${list.map((x) => `<li>${render(x)}</li>`).join('')}</ul>` : `<p class="muted">${empty}</p>`;
}
const closed = (status) => ['已解決', '已決', '已關閉'].includes(status);
const deadline = (x, today) =>
  closed(x.status) ? '' : `<span>${muted('期限')} ${due(x.due, today)}</span>`;

export function renderIssues(list, today, nameOf, departmentName) {
  return items(list, '沒有登記問題。', (i) => `<strong>${esc(i.description)}</strong>
    <span class="meta"><span>${esc(i.status)}</span><span>嚴重度${esc(i.severity)}</span><span>${muted('負責人')} ${esc(nameOf(i.ownerId))}</span>${deadline(i, today)}</span>
    ${muted(`由${esc(departmentName(i.raisedBy))}提出，${esc(departmentName(i.handledBy))}處理${i.resolvedOn ? `，${formatDate(i.resolvedOn)} 解決` : ''}`)}`);
}

export function renderRisks(list, today, nameOf) {
  return items(list, '沒有登記風險。', (r) => `<strong>${esc(r.description)}</strong>
    <span class="meta"><span>${esc(r.status)}</span><span>嚴重度${esc(r.severity)}</span><span>${muted('負責人')} ${esc(nameOf(r.ownerId))}</span>${deadline(r, today)}</span>
    ${muted(`因應方式：${esc(r.response || '未填')}`)}`);
}

export function renderDecisions(scope, list, today, nameOf) {
  if (!scope.canSeeDecisions) return '<p class="muted">專案成員看不到決策。</p>';
  return items(list, '沒有等待決定的事。', (d) => `<strong>${esc(d.question)}</strong>
    <span class="meta"><span>${esc(d.status)}</span><span>${muted('決策者')} ${esc(nameOf(d.deciderId))}</span>${deadline(d, today)}</span>
    ${d.outcome ? `<span>${esc(d.outcome)}</span>${muted(`${formatDate(d.decidedOn)} 決定`)}` : ''}`);
}

export function renderDependencies(list, projectId) {
  const side = (x) =>
    `${x.projectId === projectId ? '' : `「${esc(x.projectName)}」的`}「${esc(x.taskName)}」`;
  return items(list, '沒有和其他專案互相等待的工作。', (d) => `<strong>${side(d.from)}完成後，${side(d.to)}才能進行</strong>
    <span class="meta">${badge(d.level)}<span>${esc(d.state)}</span></span>
    ${muted(`${esc(d.note)}。前面排定 ${formatDate(d.from.end)} 完成，後面排定 ${formatDate(d.to.start)} 開始。`)}`);
}

export function renderMoney(scope, p) {
  if (!scope.canSeeBudget) return '<p class="muted">專案成員看不到金額。</p>';
  const value = (n) => (n === null ? '未填' : money(n));
  const row = (label, text) => `<div><dt>${label}</dt><dd>${text}</dd></div>`;
  const variance = p.budget === null || p.forecast === null ? null : p.forecast - p.budget;
  return `<dl class="figures-row">
    ${row('核定預算', value(p.budget))}
    ${row('實際支出', value(p.spent))}
    ${row('預估完工成本', value(p.forecast))}
    ${row('預算差異', variance === null ? '無法計算' : `<span class="${variance > 0 ? 'over' : ''}">${signedMoney(variance)}</span>`)}
  </dl>`;
}

export const renderMissing = (user) => `<h1>找不到這個專案</h1>
  <p>專案不存在，或目前的示範視角看不到它。可以在上方換一個視角，或回到<a href="${esc(`projects.html?user=${encodeURIComponent(user)}`)}">專案目錄</a>。</p>`;

// 首頁的 HTML。只負責呈現，不做判斷；所有資料文字都經過 esc 處理。
import { formatDate } from './dates.js';
import { describeReason, percent } from './describe.js';
import { LIGHTS, countLights, departments, topIssues, topRisk } from './portfolio.js';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);

const LIGHT = {
  紅: { cls: 'red', hint: '要馬上處理', shape: '<path d="M8 1l7 7-7 7-7-7z"/>' },
  黃: { cls: 'yellow', hint: '需要留意', shape: '<path d="M8 1.5l7 13H1z"/>' },
  綠: { cls: 'green', hint: '照計畫進行', shape: '<circle cx="8" cy="8" r="6.5"/>' },
};
// 三種燈號的形狀也不同，分不清顏色的人也看得懂
const icon = (light) =>
  `<svg class="icon ${LIGHT[light].cls}" viewBox="0 0 16 16" aria-hidden="true">${LIGHT[light].shape}</svg>`;
const badge = (light) => `<span class="badge">${icon(light)}${light}燈</span>`;

export function renderStats(projects) {
  const counts = countLights(projects);
  return LIGHTS.map(
    (light) => `<li class="stat">
      <span class="stat-label">${icon(light)}${light}燈</span>
      <span class="stat-value">${counts[light]}</span>
      <span class="muted">${LIGHT[light].hint}</span>
    </li>`,
  ).join('');
}

export function renderTopIssues(projects) {
  const items = topIssues(projects);
  if (!items.length) return '<li class="empty">目前沒有紅燈專案。</li>';
  return items
    .map(({ project: p, code }) => {
      const others = p.reasons.filter((r) => r.code !== code);
      const risk = topRisk(p);
      return `<li class="issue">
        <h3>${esc(p.name)}</h3>
        <p class="issue-main">${esc(describeReason(p, code))}</p>
        ${others.length ? `<p>另外，${others.map((r) => esc(describeReason(p, r.code))).join('；')}</p>` : ''}
        <dl>
          <div><dt>找誰</dt><dd>${esc(p.manager || '未填')}（${esc(p.department || '未填部門')}）</dd></div>
          <div><dt>計畫完工</dt><dd>${formatDate(p.end)}</dd></div>
          ${risk ? `<div><dt>相關風險</dt><dd>${esc(risk.description)}</dd></div>
          <div><dt>因應方式</dt><dd>${esc(risk.response || '未填')}</dd></div>` : ''}
        </dl>
      </li>`;
    })
    .join('');
}

export function renderDepartmentOptions(projects) {
  return `<option value="*">全部部門</option>${departments(projects)
    .map((d) => `<option value="=${esc(d)}">${esc(d || '未填部門')}</option>`)
    .join('')}`;
}

function progress(p) {
  return `<div class="bar" aria-hidden="true">
      <span class="bar-fill" style="width:${p.actual * 100}%"></span>
      <span class="bar-plan" style="left:${p.planned * 100}%"></span>
    </div>
    <span class="figures">實際 ${percent(p.actual)}<span class="muted">預計 ${percent(p.planned)}</span></span>`;
}

export function renderRows(projects) {
  return projects
    .map((p) => {
      const conflict = p.reminders.includes('回報與數字矛盾');
      const notes = p.reminders.filter((r) => r !== '回報與數字矛盾');
      // 造成紅燈的原因排在前面
      const ordered = [...p.reasons].sort((a, b) => (b.level === '紅') - (a.level === '紅'));
      const reasons = ordered.map((r) => `<li>${esc(describeReason(p, r.code))}</li>`).join('');
      return `<tr role="row">
        <td role="cell" class="c-light">${badge(p.light)}</td>
        <th role="rowheader" scope="row" class="c-name">${esc(p.name)}
          <span class="muted">${esc(p.department || '未填部門')}・${esc(p.manager || '未填負責人')}</span></th>
        <td role="cell" class="c-why">${reasons ? `<ul>${reasons}</ul>` : '<span class="muted">沒有異常</span>'}
          ${notes.map((n) => `<span class="note">${esc(n)}</span>`).join('')}</td>
        <td role="cell" class="c-progress">${progress(p)}</td>
        <td role="cell" class="c-report"><span class="cell-label">PJM 回報</span>${esc(p.reportedStatus || '未填')}
          ${conflict ? '<span class="note">與燈號矛盾</span>' : ''}</td>
        <td role="cell" class="c-end"><span class="cell-label">計畫完工</span>${formatDate(p.end)}</td>
      </tr>`;
    })
    .join('');
}

export const renderCount = (shown, total) =>
  shown === total ? `共 ${total} 個專案` : `符合條件的有 ${shown} 個，共 ${total} 個專案`;

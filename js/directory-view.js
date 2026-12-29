// 專案目錄的 HTML
import { formatDate } from './dates.js';
import { describeReason } from './describe.js';
import { badge, esc, muted, progress } from './html.js';
import { projectUrl } from './links.js';
import { mainIssue } from './portfolio.js';

export const renderOptions = (all, values) =>
  `<option value="">${all}</option>${values.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('')}`;

export function renderDirectory(rows, user) {
  return rows
    .map(({ project: p, lead, supporting, stage }) => {
      const code = mainIssue(p) ?? p.reasons[0]?.code;
      return `<tr role="row">
        <td role="cell" class="c-light">${badge(p.overall)}</td>
        <th role="rowheader" scope="row" class="c-name"><a href="${esc(projectUrl(p.id, user))}">${esc(p.name)}</a>
          ${muted(esc(p.id))}
          ${code ? `<span class="why">${esc(describeReason(p, code))}</span>` : ''}</th>
        <td role="cell" class="c-dept"><span class="cell-label">部門</span>${esc(lead || '未填')}
          ${supporting.length ? muted(`參與：${supporting.map(esc).join('、')}`) : ''}</td>
        <td role="cell" class="c-manager"><span class="cell-label">專案經理</span>${esc(p.manager || '未填')}</td>
        <td role="cell" class="c-stage"><span class="cell-label">階段</span>${stage}</td>
        <td role="cell" class="c-progress">${progress(p)}</td>
        <td role="cell" class="c-end"><span class="cell-label">計畫完工</span>${formatDate(p.end)}</td>
      </tr>`;
    })
    .join('');
}

// 風險、問題與決策頁的 HTML
import { formatDate } from './dates.js';
import { due, esc, muted } from './html.js';
import { projectLink } from './home-view.js';
import { TIMINGS } from './tracking.js';

export const renderProjectOptions = (projects) =>
  `<option value="">全部專案</option>${projects.map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join('')}`;

export const renderTimings = (counts, current) =>
  Object.entries(TIMINGS)
    .map(
      ([value, label]) =>
        `<label><input type="radio" name="timing" value="${value}"${value === current ? ' checked' : ''}><span>${label} ${counts[value]}</span></label>`,
    )
    .join('');

function history(logs, nameOf) {
  if (!logs.length) return '';
  return `<details><summary>${logs.length} 次更新</summary><ul class="updates">${logs
    .map(
      (l) => `<li>${muted(formatDate(l.date))}
        <span>${esc(nameOf(l.userId))}把${esc(l.field)}從「${esc(l.before || '空白')}」改成「${esc(l.after || '空白')}」</span>
        ${l.reason ? `<span>原因：${esc(l.reason)}</span>` : ''}</li>`,
    )
    .join('')}</ul></details>`;
}

function details(x) {
  return [
    x.response !== null && `因應方式：${esc(x.response || '未填')}`,
    x.because && `起因：${esc(x.because)}`,
    x.raisedBy && x.raisedBy !== x.department && `${esc(x.raisedBy)}提出，${esc(x.department || '未設定部門')}處理`,
    x.task && `相關工作：${esc(x.task)}`,
    ...x.decisions.map((d) => `${d.status === '待決' ? '等待決定' : '已決定'}：${esc(d.question)}`),
  ]
    .filter(Boolean)
    .map(muted)
    .join('');
}

export function renderTracking(items, today, nameOf, user) {
  const missing = (label) => `<span class="note warn">還沒填${label}</span>`;
  return items
    .map((x) => {
      const person = x.kind === '決策' ? '決策者' : '負責人';
      const end = x.closed
        ? `${x.closedOn === null ? '已結案' : `${formatDate(x.closedOn)} ${x.kind === '決策' ? '決定' : '解決'}`}`
        : x.due === null ? missing('期限') : due(x.due, today);
      return `<tr role="row">
        <td role="cell" class="k-kind"><span class="tag">${x.kind}</span></td>
        <th role="rowheader" scope="row" class="c-name k-title"><strong>${esc(x.title)}</strong>
          <span class="k-project">${projectLink(x.projectId, x.projectName, user)}</span>
          ${x.outcome ? `<span class="k-outcome">決定：${esc(x.outcome)}</span>` : ''}
          ${details(x)}${history(x.logs, nameOf)}</th>
        <td role="cell" class="k-severity"><span class="cell-label">嚴重度</span>${x.severity ? esc(x.severity) : muted('不適用')}</td>
        <td role="cell" class="k-status"><span class="cell-label">狀態</span>${esc(x.status || '未填')}</td>
        <td role="cell" class="k-owner"><span class="cell-label">${person}</span>${x.owner ? esc(x.owner) : missing(person)}
          ${x.department ? muted(esc(x.department)) : ''}</td>
        <td role="cell" class="k-due"><span class="cell-label">${x.closed ? '結案日' : '期限'}</span>${end}</td>
      </tr>`;
    })
    .join('');
}

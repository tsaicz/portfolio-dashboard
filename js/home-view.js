// 首頁的 HTML。只負責呈現，不做判斷。
import { ROLES } from './access.js';
import { formatDate } from './dates.js';
import { describeReason, money, percent } from './describe.js';
import { LIGHT, badge, esc, icon } from './html.js';
import { LIGHTS, departments } from './portfolio.js';

const muted = (text) => `<span class="muted">${text}</span>`;
const signedMoney = (n) => (n === 0 ? '0' : `${n > 0 ? '+' : '−'}${money(Math.abs(n))}`);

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

export function renderNotifications(logs, nameOf) {
  if (!logs.length) return '<li class="muted">最近 7 天沒有更新。</li>';
  const show = (log, value) =>
    log.field === '預估完工花費' && value !== '' ? money(Number(value)) : value || '空白';
  return logs
    .map(
      (l) => `<li>${muted(formatDate(l.date))}
        <strong>${esc(l.title)}</strong>
        <span>${esc(nameOf(l.userId))}把${esc(l.field)}從「${esc(show(l, l.before))}」改成「${esc(show(l, l.after))}」</span>
        ${muted(`原因：${esc(l.reason)}`)}</li>`,
    )
    .join('');
}

export function renderKpis(now, past) {
  const compare = (key) => {
    const diff = now[key] - past[key];
    if (!diff) return '和 7 天前相同';
    return `比 7 天前${diff > 0 ? '多' : '少'} ${Math.abs(diff)} 個`;
  };
  const tile = (key, label, cls = '') => `<li class="card kpi ${cls}">
      <span class="kpi-label">${label}</span>
      <span class="kpi-value">${now[key]}</span>
      ${muted(compare(key))}</li>`;
  const light = (l) => tile(l, `${icon(l)}${LIGHT[l].name}`, LIGHT[l].cls);
  return tile('total', '專案總數', 'total') + light('綠') + light('黃') + light('紅') + tile('finished', '已完成');
}

export function renderLightRows(rows) {
  return rows
    .map(({ name, counts }) => {
      const parts = [...LIGHTS, '無'].filter((l) => counts[l]);
      const words = parts.map((l) => `${l === '無' ? '無資料' : `${l}燈`} ${counts[l]}`).join('、');
      return `<li class="light-row"><span>${esc(name)}</span>
        <span class="segments" aria-hidden="true">${parts
          .map((l) => `<span class="segment ${l === '無' ? 'none' : LIGHT[l].cls}" style="flex-grow:${counts[l]}">${counts[l]}</span>`)
          .join('')}</span>
        <span class="sr-only">${words}</span></li>`;
    })
    .join('');
}

const GAP_SCALE = 0.25; // 橫條滿格代表落後 25 個百分點
export function renderGaps(rows) {
  return rows
    .map(({ name, behind, level }) => {
      const width = Math.min(1, Math.max(0, behind) / GAP_SCALE) * 100;
      const points = Math.round(Math.abs(behind) * 1000) / 10;
      const label = points === 0 ? '相同' : `${behind > 0 ? '落後' : '超前'} ${points}`;
      return `<li class="gap-row"><span>${esc(name)}</span>
        <span class="gap-track" aria-hidden="true"><span class="gap-fill ${level ? LIGHT[level].cls : ''}" style="width:${width}%"></span></span>
        <span class="num">${label}</span></li>`;
    })
    .join('');
}

const due = (day, today) => {
  if (day === null) return '未設定';
  const left = day - today;
  const words = left < 0 ? `已逾期 ${-left} 天` : left === 0 ? '今天' : `還有 ${left} 天`;
  return `${formatDate(day)} <span class="${left < 0 ? 'late' : 'muted'}">${words}</span>`;
};

export const attentionTitle = (count) =>
  count ? `本週最該處理的 ${count} 件事` : '本週最該處理的事';

export function renderAttention(items, today, nameOf) {
  if (!items.length) return '<li class="card empty">你看得到的專案中，目前沒有紅燈。</li>';
  const row = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  return items
    .map(({ project: p, code, issue, decision, risk, departments: count, affects }) => {
      const others = p.reasons.filter((r) => r.code !== code);
      const impact = [
        issue && `嚴重度${issue.severity}`,
        `牽涉 ${count} 個部門`,
        affects.length && `拖到${affects.map((n) => `「${n}」`).join('、')}`,
      ].filter(Boolean);
      return `<li class="card issue">
        <h3>${esc(p.name)}</h3>
        <p class="issue-main">${esc(describeReason(p, code))}</p>
        ${others.length ? `<p>另外，${others.map((r) => esc(describeReason(p, r.code))).join('；')}</p>` : ''}
        ${p.reminders.includes('回報與數字矛盾') ? '<p><span class="note">負責人回報「正常」，與燈號矛盾</span></p>' : ''}
        <dl>
          ${issue ? row('問題', esc(issue.description)) : ''}
          ${row('影響', esc(impact.join('，')))}
          ${row('負責人', esc(issue ? nameOf(issue.ownerId) : p.manager || '未填'))}
          ${row('處理期限', due(issue?.due ?? null, today))}
          ${risk ? row('因應方式', esc(risk.response || '未填')) : ''}
          ${decision ? row('等待決定', `${esc(decision.question)}<br>${muted(`由${esc(nameOf(decision.deciderId))}決定，期限 ${decision.due === null ? '未設定' : formatDate(decision.due)}`)}`) : ''}
        </dl>
      </li>`;
    })
    .join('');
}

const SHOWN = 4; // 每一組先列幾項，其餘收合
function renderDueGroup(title, items, today, nameOf, empty) {
  const row = (x) => `<li class="due-row"><span class="tag">${esc(x.kind)}</span>
      <span class="due-title">${esc(x.title)}${muted(`${esc(x.project)}・${esc(x.owner ?? nameOf(x.ownerId))}`)}</span>
      <span class="due-date">${due(x.due, today)}</span></li>`;
  const rest = items.slice(SHOWN);
  return `<h3>${title} <span class="muted">${items.length} 項</span></h3>
    ${items.length ? `<ul>${items.slice(0, SHOWN).map(row).join('')}</ul>` : `<p class="muted">${empty}</p>`}
    ${rest.length ? `<details><summary>再看 ${rest.length} 項</summary><ul>${rest.map(row).join('')}</ul></details>` : ''}`;
}

export function renderDue({ overdue, soon, milestones }, today, nameOf, config) {
  return (
    renderDueGroup('已逾期', overdue, today, nameOf, '沒有逾期的事項。') +
    renderDueGroup(`${config.dueSoonDays} 天內到期`, soon, today, nameOf, '沒有快到期的事項。') +
    renderDueGroup(`之後到 ${config.upcomingDays} 天內的里程碑`, milestones, today, nameOf, '沒有里程碑。')
  );
}

export function renderBudget(scope, b) {
  if (!scope.canSeeBudget) return '<p class="muted">專案成員看不到金額。</p>';
  if (!b.rows.length) return '<p class="muted">還沒有專案填寫預算。</p>';
  const share = b.budget > 0 ? `（${b.variance > 0 ? '+' : ''}${percent(b.variance / b.budget)}）` : '';
  const figure = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  const cls = (n) => (n > 0 ? 'over' : '');
  return `<dl class="figures-row">
      ${figure('核定預算', money(b.budget))}
      ${figure('實際支出', money(b.spent))}
      ${figure('預估完工成本', money(b.forecast))}
      ${figure('預算差異', `<span class="${cls(b.variance)}">${signedMoney(b.variance)}${share}</span>`)}
    </dl>
    ${b.missing.length ? `<p class="muted">不含還沒填預算的：${b.missing.map(esc).join('、')}</p>` : ''}
    <div class="scroll" tabindex="0" role="region" aria-label="各專案預算"><table class="budget">
      <thead><tr><th scope="col">專案</th><th scope="col">預算</th><th scope="col">已支出</th><th scope="col">預估</th><th scope="col">差異</th></tr></thead>
      <tbody>${b.rows
        .map((r) => `<tr><th scope="row">${esc(r.name)}</th><td>${money(r.budget)}</td><td>${r.spent === null ? '未填' : money(r.spent)}</td><td>${money(r.forecast)}</td><td class="${cls(r.variance)}">${signedMoney(r.variance)}</td></tr>`)
        .join('')}</tbody></table></div>`;
}

export function renderDepartmentOptions(projects) {
  return `<option value="*">全部部門</option>${departments(projects)
    .map((d) => `<option value="=${esc(d)}">${esc(d || '未填部門')}</option>`)
    .join('')}`;
}

function progress(p) {
  const points = Math.round(Math.abs(p.behind) * 1000) / 10;
  const gap = points === 0 ? '與預計相同' : `${p.behind > 0 ? '落後' : '超前'} ${points} 個百分點`;
  return `<div class="bar" aria-hidden="true">
      <span class="bar-fill" style="width:${p.actual * 100}%"></span>
      <span class="bar-plan" style="left:${p.planned * 100}%"></span>
    </div>
    <span class="figures">實際 ${percent(p.actual)}${muted(`預計 ${percent(p.planned)}`)}</span>
    <span class="figures">${gap}</span>`;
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
        <td role="cell" class="c-light">${badge(p.overall)}</td>
        <th role="rowheader" scope="row" class="c-name">${esc(p.name)}
          ${muted(`${esc(p.department || '未填部門')}・${esc(p.manager || '未填負責人')}`)}</th>
        <td role="cell" class="c-why">${reasons ? `<ul>${reasons}</ul>` : muted('沒有異常')}
          ${notes.map((n) => `<span class="note">${esc(n)}</span>`).join('')}</td>
        <td role="cell" class="c-progress">${progress(p)}</td>
        <td role="cell" class="c-report"><span>${muted('負責人')} ${esc(p.reportedStatus || '未填')}</span>
          <span>${muted('系統')} ${p.light}燈</span>
          ${conflict ? '<span class="note">與燈號矛盾</span>' : ''}</td>
        <td role="cell" class="c-end"><span class="cell-label">計畫完工</span>${formatDate(p.end)}</td>
      </tr>`;
    })
    .join('');
}

export const renderCount = (shown, total) =>
  shown === total ? `共 ${total} 個專案` : `符合條件的有 ${shown} 個，共 ${total} 個專案`;

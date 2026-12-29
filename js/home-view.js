// 首頁的 HTML。只負責呈現，不做判斷。
import { formatDate } from './dates.js';
import { consequence, describeReason, money, percent } from './describe.js';
import { LIGHT, badge, due, esc, icon, muted, progress } from './html.js';
import { projectUrl } from './links.js';
import { departments } from './portfolio.js';

export const signedMoney = (n) => (n === 0 ? '0' : `${n > 0 ? '+' : '−'}${money(Math.abs(n))}`);
export const projectLink = (id, name, user) => `<a href="${esc(projectUrl(id, user))}">${esc(name)}</a>`;

export function renderKpis(now, past) {
  const compare = (key) => {
    if (!past) return '';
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

const GAP_SCALE = 0.25; // 橫條滿格代表落後 25 個百分點
export function renderGaps(rows, user) {
  return rows
    .map(({ id, name, behind, level }) => {
      const width = Math.min(1, Math.max(0, behind) / GAP_SCALE) * 100;
      const points = Math.round(Math.abs(behind) * 1000) / 10;
      const label = points === 0 ? '相同' : `${behind > 0 ? '落後' : '超前'} ${points}`;
      return `<li class="gap-row"><span>${projectLink(id, name, user)}</span>
        <span class="gap-track" aria-hidden="true"><span class="gap-fill ${level ? LIGHT[level].cls : ''}" style="width:${width}%"></span></span>
        <span class="num">${label}</span></li>`;
    })
    .join('');
}

export const attentionTitle = (count) =>
  count ? `本週最該處理的 ${count} 件事` : '本週最該處理的事';

export function renderAttention(items, today, nameOf, user) {
  if (!items.length) return '<li class="card empty">你看得到的專案中，目前沒有紅燈。</li>';
  const row = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  return items
    .map((item) => {
      const { project: p, code, issue, decision, risk, departments: count } = item;
      const others = p.reasons.filter((r) => r.code !== code);
      const impact = [
        issue && `嚴重度${issue.severity}`,
        `牽涉 ${count} 個部門`,
      ].filter(Boolean);
      return `<li class="card issue">
        <h3>${projectLink(p.id, p.name, user)}</h3>
        <p class="issue-main">${esc(describeReason(p, code))}</p>
        ${others.length ? `<p>另外，${others.map((r) => esc(describeReason(p, r.code))).join('；')}</p>` : ''}
        ${p.reminders.includes('回報與數字矛盾') ? '<p><span class="note">負責人回報「正常」，與燈號矛盾</span></p>' : ''}
        <dl>
          ${issue ? row('問題', esc(issue.description)) : ''}
          ${row('影響', esc(impact.join('，')))}
          ${row('不處理的話', esc(consequence(item)))}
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

// detail：是否列出每個專案
export function renderBudget(scope, b, detail = true) {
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
    ${detail ? budgetTable(b, cls) : ''}`;
}

function budgetTable(b, cls) {
  return `<div class="scroll" tabindex="0" role="region" aria-label="各專案預算"><table class="budget">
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

export function renderRows(projects, user) {
  return projects
    .map((p) => {
      const conflict = p.reminders.includes('回報與數字矛盾');
      const notes = p.reminders.filter((r) => r !== '回報與數字矛盾');
      // 造成紅燈的原因排在前面
      const ordered = [...p.reasons].sort((a, b) => (b.level === '紅') - (a.level === '紅'));
      const reasons = ordered.map((r) => `<li>${esc(describeReason(p, r.code))}</li>`).join('');
      return `<tr role="row">
        <td role="cell" class="c-light">${badge(p.overall)}</td>
        <th role="rowheader" scope="row" class="c-name">${projectLink(p.id, p.name, user)}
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

export const itemList = (rows, empty) =>
  rows.length ? `<ul class="items">${rows.map((r) => `<li>${r}</li>`).join('')}</ul>` : `<p class="muted">${empty}</p>`;
const group = (title, count, body, unit = '項') =>
  `<h3>${title} <span class="muted">${count} ${unit}</span></h3>${body}`;

export function renderDecisionGroups({ mine, others }, today, nameOf, user) {
  const item = (showDecider) => (d) => `<strong>${esc(d.question)}</strong>
    <span>${projectLink(d.projectId, d.projectName, user)}</span>
    ${d.because ? muted(`起因：${esc(d.because)}`) : ''}
    <span class="meta">${showDecider ? `<span>${muted('決策者')} ${esc(nameOf(d.deciderId))}</span>` : ''}<span>${muted('期限')} ${due(d.due, today)}</span></span>`;
  return (
    group('等你決定', mine.length, itemList(mine.map(item(false)), '目前沒有等你決定的事。')) +
    group('等其他人決定', others.length, itemList(others.map(item(true)), '沒有等其他人決定的事。'))
  );
}

export function renderHighRisks(risks, today, nameOf, user) {
  return itemList(
    risks.map((r) => `<strong>${esc(r.description)}</strong>
      <span>${projectLink(r.projectId, r.projectName, user)}</span>
      ${muted(`因應方式：${esc(r.response || '未填')}`)}
      <span class="meta"><span>${esc(r.status)}</span><span>${muted('負責人')} ${esc(nameOf(r.ownerId))}</span><span>${muted('期限')} ${due(r.due, today)}</span></span>`),
    '沒有高嚴重度的風險。',
  );
}

export function renderMilestones({ overdue, upcoming }, today, nameOf, config) {
  return (
    renderDueGroup('已逾期', overdue, today, nameOf, '沒有逾期的里程碑。') +
    renderDueGroup(`${config.upcomingDays} 天內`, upcoming, today, nameOf, '沒有里程碑。')
  );
}

export function renderCross(issues, today, nameOf, departmentName, user, empty = '沒有未解決的跨部門問題。') {
  return itemList(
    issues.map((i) => `<strong>${esc(i.description)}</strong>
      <span>${projectLink(i.projectId, i.projectName, user)}</span>
      <span class="meta"><span>${muted('提出')} ${esc(departmentName(i.raisedBy))}</span><span>${muted('處理')} ${esc(departmentName(i.handledBy))}</span></span>
      <span class="meta"><span>${esc(i.status)}</span><span>${muted('負責人')} ${esc(nameOf(i.ownerId))}</span><span>${muted('期限')} ${due(i.due, today)}</span></span>`),
    empty,
  );
}

export function renderChase({ stale, conflict, missing, overloaded, hasLoads = true }, nameOf, user) {
  const ask = (name) => `<span>${muted('找')} ${esc(name || '未填')}</span>`;
  const project = (p, text) => `<strong>${projectLink(p.id, p.name, user)}</strong><span>${text}</span>${ask(p.manager)}`;
  const card = (title, unit, rows, empty) =>
    `<li class="card pad">${group(title, rows.length, itemList(rows, empty), unit)}</li>`;
  return [
    card('太久沒更新', '個', stale.map((p) => project(p, esc(p.lastUpdate === null ? '還沒有任何進度紀錄' : `${p.daysSinceUpdate} 天沒更新`))), '都有按時更新。'),
    card('回報與燈號矛盾', '個', conflict.map((p) => project(p, `回報「${esc(p.reportedStatus)}」，系統是${p.light}燈`)), '回報與燈號一致。'),
    card('資料沒填', '個', missing.map((p) => project(p, `缺${p.missing.map(esc).join('、')}`)), '重要資料都有填。'),
    card('工作量超過 100%', '人', overloaded.map((o) => `<strong>${esc(nameOf(o.userId))} ${percent(o.total)}</strong>
      <span>${o.parts.map((x) => `${esc(x.name ?? '其他專案')} ${percent(x.ratio)}`).join('、')}</span>${ask(nameOf(o.headId))}`), hasLoads ? '沒有人超過 100%。' : '沒有人力資料，無法判斷。'),
  ].join('');
}

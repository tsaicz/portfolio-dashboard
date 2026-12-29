// 時程頁的 HTML。位置一律用百分比，手機和電腦共用同一份內容。
import { formatDate } from './dates.js';
import { percent } from './describe.js';
import { badge, esc, muted } from './html.js';
import { projectLink } from './home-view.js';
import { taskState } from './project.js';
import { SUMMARY } from './rules.js';
import { position } from './timeline.js';

const pct = (n) => `${Math.round(n * 1e5) / 1e3}%`;
const short = (day) => formatDate(day).slice(5);
const period = (from, to) => (from === to ? short(from) : `${short(from)} 至 ${short(to)}`);

function segment(axis, cls, span) {
  if (!span) return '';
  const left = position(axis, span[0]);
  return `<span class="g-bar ${cls}" style="left:${pct(left)};width:${pct(position(axis, span[1] + 1) - left)}"></span>`;
}

const diamond = (axis, m) =>
  `<span class="g-mark ${m.state}" style="left:${pct(position(axis, m.day + 0.5))}"></span>`;

// 直線是月初與今天；圖形的內容左側文字都有寫，所以報讀軟體略過
function track(axis, content) {
  const lines = axis.months
    .slice(1)
    .map((m) => `<span class="g-line" style="left:${pct(position(axis, m.day))}"></span>`)
    .join('');
  return `<span class="g-track" aria-hidden="true">${lines}${content}<span class="g-today" style="left:${pct(position(axis, axis.today + 0.5))}"></span></span>`;
}

const bars = (axis, s) =>
  segment(axis, 'plan', s.plan) + segment(axis, 'actual', s.actual) + segment(axis, 'late', s.late);

export function renderAxis(axis) {
  const labels = axis.months
    .map((m, i) => {
      const left = position(axis, m.day);
      const next = i + 1 < axis.months.length ? position(axis, axis.months[i + 1].day) : 1;
      const year = i === 0 || m.month === 1 ? `<span class="g-year">${m.year} 年</span>` : '';
      return `<span class="g-month" style="left:${pct(left)};width:${pct(next - left)}">${year}${m.month} 月</span>`;
    })
    .join('');
  return `<span class="g-corner muted">點專案可展開工作</span><span class="g-months">${labels}</span>`;
}

function taskRow({ task: t, depth, spans, milestone, waitsFor, waitedBy }, project, axis) {
  const state = taskState(t, project.tasks, axis.today);
  const other = (x) => `「${esc(x.projectName)}」的「${esc(x.taskName)}」`;
  const facts = [
    t.owner ? esc(t.owner) : t.type === SUMMARY ? '' : '沒有負責人',
    period(t.start, t.end),
    milestone ? '里程碑' : percent(t.actual),
  ].filter(Boolean);
  return `<li class="g-row g-task${t.type === SUMMARY ? ' summary' : ''}">
    <span class="g-label" style="--depth:${depth}">
      <span>${esc(t.name)}</span>
      ${muted(facts.join('・'))}
      ${state && t.actual < 1 ? `<span class="${state.late ? 'late-text' : 'muted'}">${esc(state.label)}</span>` : ''}
      ${waitsFor.map((x) => `<span class="g-wait">要等${other(x)}</span>`).join('')}
      ${waitedBy.map((x) => `<span class="g-wait">${other(x)}在等它</span>`).join('')}
    </span>
    ${track(axis, milestone ? segment(axis, 'late', milestone.state === 'late' ? spans.late : null) + diamond(axis, milestone) : bars(axis, spans))}
  </li>`;
}

// openIds：要展開的專案
export function renderTimeline(rows, axis, user, openIds) {
  return rows
    .map(({ project: p, lateCount, spans, milestones, tasks }) => `<li><details data-id="${esc(p.id)}"${openIds.has(p.id) ? ' open' : ''}>
      <summary class="g-row">
        <span class="g-label">
          <span class="g-name"><strong>${esc(p.name)}</strong>${badge(p.overall)}</span>
          ${muted(`${esc(p.department || '未填部門')}・${period(p.start, p.end)}・${percent(p.actual)}`)}
          ${lateCount ? `<span class="late-text">${lateCount} 項工作逾期</span>` : ''}
        </span>
        ${track(axis, bars(axis, spans) + milestones.map((m) => diamond(axis, m)).join(''))}
      </summary>
      <ul>${tasks.map((t) => taskRow(t, p, axis)).join('')}</ul>
      <p class="g-more">${projectLink(p.id, `看「${p.name}」的完整內容`, user)}</p>
    </details></li>`)
    .join('');
}

export const renderChoices = (choices, all) =>
  `${all ? `<option value="">${all}</option>` : ''}${Object.entries(choices)
    .map(([value, label]) => `<option value="${value}">${label}</option>`)
    .join('')}`;

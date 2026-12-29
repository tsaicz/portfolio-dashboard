// 人力與預算頁的 HTML
import { CONFIG } from './config.js';
import { formatDate } from './dates.js';
import { money, percent } from './describe.js';
import { projectLink, signedMoney } from './home-view.js';
import { LIGHT, esc, muted } from './html.js';
import { loadLevel } from './resources.js';
import { loadBar } from './roles-view.js';

const short = (day) => formatDate(day).slice(5);
const tile = (label, value, note) => `<li class="card kpi"><span class="kpi-label">${label}</span>
    <span class="kpi-value">${value}</span>${muted(note)}</li>`;
const listNames = (people) => people.map((p) => esc(p.name)).join('、');

export function renderLoadSummary({ people, overNow, overSoon, free, days }) {
  const until = short(days.at(-1) + 6);
  return (
    tile('列出的人', people.length, '有分配工作，或可以分配工作') +
    tile('今天超過 100%', overNow.length, overNow.length ? listNames(overNow) : '沒有人') +
    tile('之後才會超過', overSoon.length, overSoon.length ? overSoon.map((p) => `${esc(p.name)}（${short(p.from)} 起）`).join('、') : `到 ${until} 前沒有`) +
    tile('今天沒有工作', free.length, free.length ? listNames(free) : '沒有人')
  );
}

export function renderLoadHead(days) {
  return `<tr><th scope="col">姓名</th>${days
    .map((d, i) => `<th scope="col">${i === 0 ? '今天' : `${short(d)} 週`}</th>`)
    .join('')}</tr>`;
}

// 顏色之外也寫出數字
export function renderLoadRows(people) {
  return people
    .map((p) => `<tr><th scope="row"><strong>${esc(p.name)}</strong>${muted(esc(p.department))}
        ${p.now.length ? muted(p.now.map((a) => `${esc(a.name)} ${percent(a.ratio)}`).join('、')) : ''}</th>
      ${p.loads
        .map((n) => {
          const level = loadLevel(n);
          return `<td class="heat ${level === '紅' || level === '黃' ? LIGHT[level].cls : level ? 'fine' : ''}">${percent(n)}</td>`;
        })
        .join('')}</tr>`)
    .join('');
}

export function renderDepartmentLoads(rows) {
  return rows
    .map((d) => `<li class="gap-row dept-load"><span>${esc(d.name)}</span>${loadBar(d.average)}
      <span class="num">${percent(d.average)}</span>
      <span class="muted">${d.people} 人${d.over ? `，${d.over} 人超過 100%` : ''}</span></li>`)
    .join('');
}

const SCALE = 1.3; // 橫條滿格代表預算的 130%
const width = (share) => `${(Math.min(share, SCALE) / SCALE) * 100}%`;

export function renderBudgetRows(rows, user) {
  return rows
    .map(({ project: p, spentShare, forecastShare, variance, remaining, level }) => {
      const value = (n) => (n === null ? '未填' : money(n));
      const bar = forecastShare === null && spentShare === null ? '' : `<div class="cost-bar" aria-hidden="true">
          ${forecastShare === null ? '' : `<span class="cost-forecast ${level ? LIGHT[level].cls : ''}" style="width:${width(forecastShare)}"></span>`}
          ${spentShare === null ? '' : `<span class="cost-spent" style="width:${width(spentShare)}"></span>`}
          <span class="load-full" style="left:${100 / SCALE}%"></span></div>`;
      const compare = spentShare === null ? '' : muted(`花了 ${percent(spentShare)} 的預算，進度 ${percent(p.actual)}`);
      return `<tr role="row">
        <th role="rowheader" scope="row" class="c-name">${projectLink(p.id, p.name, user)}${muted(esc(p.department || '未填部門'))}</th>
        <td role="cell" class="c-progress b-bar">${bar || muted('預算還沒填，無法比較')}${compare}</td>
        <td role="cell" class="b-num"><span class="cell-label">核定預算</span>${value(p.budget)}</td>
        <td role="cell" class="b-num"><span class="cell-label">實際支出</span>${value(p.spent)}</td>
        <td role="cell" class="b-num"><span class="cell-label">${remaining !== null && remaining < 0 ? '已超支' : '剩餘預算'}</span>${remaining === null ? muted('無法計算') : remaining < 0 ? `<span class="over">${signedMoney(remaining)}</span>` : money(remaining)}</td>
        <td role="cell" class="b-num"><span class="cell-label">預估完工</span>${value(p.forecast)}</td>
        <td role="cell" class="b-num"><span class="cell-label">預算差異</span>${variance === null ? muted('無法計算') : `<span class="${variance > 0 ? 'over' : ''}">${signedMoney(variance)}${p.budget ? `（${variance > 0 ? '+' : ''}${percent(variance / p.budget)}）` : ''}</span>`}</td>
      </tr>`;
    })
    .join('');
}

export const loadNote = (scope) =>
  scope.loadsAreComplete
    ? `每個人在所有專案的投入合計。超過 100% 標黃，達 ${percent(CONFIG.resourceRed)} 標紅。之後每一格是那一週最忙的一天。`
    : '這裡只含你負責的專案。這些人可能還有其他專案的工作，所以合計可能偏低。';

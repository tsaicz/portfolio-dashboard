// 部門主管、專案經理、專案成員首頁專屬區塊的 HTML
import { CONFIG } from './config.js';
import { formatDate } from './dates.js';
import { describeReason, percent } from './describe.js';
import { badge, due, esc, muted, progress } from './html.js';
import { itemList, projectLink } from './home-view.js';
import { mainIssue } from './portfolio.js';
import { taskState } from './project.js';
import { MILESTONE } from './rules.js';

const LOAD_SCALE = 1.5; // 橫條滿格代表 150%

export function loadBar(total) {
  const level = total >= CONFIG.resourceRed ? 'red' : total > CONFIG.resourceYellow ? 'yellow' : '';
  return `<span class="load-bar" aria-hidden="true"><span class="gap-fill ${level}" style="width:${(Math.min(total, LOAD_SCALE) / LOAD_SCALE) * 100}%"></span><span class="load-full" style="left:${100 / LOAD_SCALE}%"></span></span>`;
}

const parts = (list) => list.map((a) => `${esc(a.name)} ${percent(a.ratio)}`).join('、');
const later = (list) =>
  list.length
    ? muted(`之後：${list.map((a) => `${formatDate(a.start)} 起${esc(a.name)} ${percent(a.ratio)}`).join('、')}`)
    : '';

function loadBody({ total, now, next }) {
  return `${loadBar(total)}<span>${now.length ? parts(now) : muted('目前沒有分配工作')}</span>${later(next)}`;
}

export function renderPeople(people) {
  return `<p class="muted">直線代表 100%。</p>${itemList(
    people.map((p) => `<span class="person"><strong>${esc(p.name)}</strong><span class="${p.total >= CONFIG.resourceRed ? 'late-text' : ''}">${percent(p.total)}</span></span>${loadBody(p)}`),
    '部門沒有其他成員。',
  )}`;
}

export function renderLoad(load, headName) {
  const over = load.total > CONFIG.resourceYellow;
  return `<p class="person"><strong>目前合計</strong><strong class="${load.total >= CONFIG.resourceRed ? 'late-text' : ''}">${percent(load.total)}</strong></p>
    <div class="load">${loadBody(load)}</div>
    ${over ? `<p>已經超過 100%，可以找部門主管${esc(headName)}討論先後順序。</p>` : ''}`;
}

export function renderMine(projects, today, user) {
  if (!projects.length) return '<li class="card empty">目前沒有專案。</li>';
  return projects
    .map((p) => {
      const code = mainIssue(p) ?? p.reasons[0]?.code;
      const milestone = p.tasks
        .filter((t) => t.type === MILESTONE && t.actual < 1)
        .sort((a, b) => a.end - b.end)[0];
      return `<li class="card pad mine">
        <div class="title-row"><h3>${projectLink(p.id, p.name, user)}</h3>${badge(p.overall)}</div>
        <p>${code ? esc(describeReason(p, code)) : '沒有異常'}</p>
        <div>${progress(p)}</div>
        <p class="meta"><span>${muted('負責人回報')} ${esc(p.reportedStatus || '未填')}</span><span>${muted('系統')} ${p.light}燈</span></p>
        ${milestone ? `<p>${muted('下一個里程碑')} ${esc(milestone.name)} ${due(milestone.end, today)}</p>` : ''}
      </li>`;
    })
    .join('');
}

export function renderUpdates(list, user) {
  return itemList(
    list.map((x) => `<strong>${esc(x.what)}</strong><span>${esc(x.text)}</span>
      <span class="meta"><span>${projectLink(x.projectId, x.projectName, user)}</span>${x.owner ? `<span>${muted('任務負責人')} ${esc(x.owner)}</span>` : ''}</span>`),
    '都更新了，沒有要補的資料。',
  );
}

function taskItem(t, today, user) {
  const state = taskState(t, t.siblings, today);
  const waiting = t.followers.length
    ? `<span>${muted('在等你的')} ${t.followers.map((f) => `「${esc(f.name)}」${f.owner ? `（${esc(f.owner)}）` : ''}`).join('、')}</span>`
    : '';
  return `<strong>${esc(t.name)}</strong>
    <span class="meta"><span>${projectLink(t.projectId, t.projectName, user)}</span>${t.type === MILESTONE ? '<span class="tag">里程碑</span>' : `<span>${muted('進度')} ${percent(t.actual)}</span><span>${muted('預計')} ${percent(t.planned)}</span>`}</span>
    ${t.actual < 1 ? `<span class="meta"><span>${muted('期限')} ${due(t.end, today)}</span>${state.late ? '' : `<span>${esc(state.label)}</span>`}</span>` : ''}
    ${waiting}`;
}

export function renderTasks({ late, doing, next, done }, today, user) {
  const group = (title, list, empty) =>
    `<li class="card pad"><h3>${title} <span class="muted">${list.length} 項</span></h3>${itemList(list.map((t) => taskItem(t, today, user)), empty)}</li>`;
  const finished = done.length
    ? `<li class="wide"><details><summary>已完成 ${done.length} 項</summary>${itemList(done.map((t) => taskItem(t, today, user)), '')}</details></li>`
    : '';
  return (
    group('已逾期', late, '沒有逾期的工作。') +
    group('進行中', doing, '沒有進行中的工作。') +
    group('接下來', next, '沒有排定的工作。') +
    finished
  );
}

export function renderOwned(list, today, user) {
  return itemList(
    list.map((x) => `<strong>${esc(x.description)}</strong>
      <span>${projectLink(x.projectId, x.projectName, user)}</span>
      <span class="meta"><span class="tag">${x.kind}</span><span>${esc(x.status)}</span><span>嚴重度${esc(x.severity)}</span><span>${muted('期限')} ${due(x.due, today)}</span></span>`),
    '沒有要你處理的問題或風險。',
  );
}

// 每一頁共用的啟動程式：載入示範資料、頁首、切換視角。
import { scopeFor } from './access.js';
import { DEMO_BASE_DATE } from './config.js';
import { formatDate, localToday, parseDate } from './dates.js';
import { withHealth } from './health.js';
import { readImported, storage } from './import.js';
import { CSV_FILES, EXTRA_FILES, readDataset, readExtras, shiftDataset } from './model.js';
import { recentLogs } from './overview.js';
import { evaluatePortfolio } from './rules.js';
import * as shell from './shell-view.js';

export const $ = (id) => document.getElementById(id);

export const params = () => Object.fromEntries(new URLSearchParams(location.search));

// 更新網址上的條件，重新整理或傳給別人都會看到同樣的內容；空白的條件會移除
export function setParams(changes) {
  const query = new URLSearchParams(location.search);
  for (const [key, value] of Object.entries(changes)) {
    if (value) query.set(key, value);
    else query.delete(key);
  }
  const text = query.toString();
  history.replaceState(null, '', text ? `?${text}` : location.pathname);
}

async function fetchAll(files) {
  const texts = await Promise.all(
    Object.entries(files).map(async ([key, file]) => {
      const response = await fetch(new URL(`../data/${file}`, import.meta.url));
      if (!response.ok) throw new Error(`讀不到 ${file}`);
      return [key, await response.text()];
    }),
  );
  return Object.fromEntries(texts);
}

async function loadDemo(today) {
  const [core, more] = await Promise.all([fetchAll(CSV_FILES), fetchAll(EXTRA_FILES)]);
  const shift = today - parseDate(DEMO_BASE_DATE);
  return {
    data: shiftDataset(readDataset(core), shift),
    extras: shiftDataset(readExtras(more), shift),
    shift,
  };
}

function setupNotice() {
  const notice = $('notice');
  document.addEventListener('click', (e) => {
    if (!notice.contains(e.target)) notice.open = false;
  });
  notice.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    notice.open = false;
    notice.querySelector('summary').focus();
  });
}

// 匯入的資料用實際的日期，不平移
async function loadData(today) {
  const texts = storage.load();
  return texts ? { ...readImported(texts), shift: 0, imported: true } : { ...(await loadDemo(today)), imported: false };
}

function setupBanner() {
  $('banner').hidden = false;
  $('leave').addEventListener('click', () => {
    storage.clear();
    location.href = location.pathname;
  });
  const demo = document.querySelector('.demo');
  if (demo) demo.textContent = '以下內容來自你匯入的檔案。';
}

// render 在一開始與每次切換視角時執行，畫面內容只能取自 context.scope
export async function startPage(page, render) {
  try {
    const today = localToday();
    const { data, extras, shift, imported } = await loadData(today);
    const projects = withHealth(evaluatePortfolio(data, today), extras.allocations, today);
    const names = new Map(extras.users.map((u) => [u.id, u.name]));
    const nameOf = (id) => names.get(id) ?? '未設定';

    $('top').innerHTML = shell.renderHeader();
    $('today').textContent = formatDate(today);
    $('user').innerHTML = shell.renderUserOptions(extras.users);
    setupNotice();
    if (imported) setupBanner();

    const show = (user) => {
      const scope = scopeFor(user, projects, extras);
      const logs = recentLogs(scope, today);
      $('nav').innerHTML = shell.renderNav(page, user.id);
      $('notice-count').textContent = logs.length;
      $('notices').innerHTML = shell.renderNotifications(logs, nameOf);
      render({ data, extras, scope, today, shift, imported, nameOf, user });
    };

    const first = extras.users.find((u) => u.id === params().user) ?? extras.users[0];
    $('user').value = first.id;
    $('user').addEventListener('change', (e) => {
      setParams({ user: e.target.value });
      show(extras.users.find((u) => u.id === e.target.value));
    });
    show(first);
    $('loading').hidden = true;
    $('content').hidden = false;
  } catch (error) {
    console.error(error);
    $('loading').hidden = false;
    const saved = storage.load() !== null;
    storage.clear();
    $('loading').textContent = `資料載入失敗：${error.message}。${saved ? '已經換回示範資料，' : ''}請重新整理頁面再試一次。`;
  }
}

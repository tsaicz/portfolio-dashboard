// 作品說明頁的導覽與規則
import { CONFIG } from './config.js';
import { ruleOf } from './describe.js';
import { esc, muted } from './html.js';
import { pageUrl } from './links.js';

// 導覽固定用這幾位示範使用者與專案；測試會確認說明和畫面相符
export const TOUR = [
  { page: 'index.html', params: { user: 'U01' }, title: '用高階主管的角度看總覽', text: '先看最該處理的 3 件事，以及 2 件等這位主管決定的事。' },
  { page: 'project.html', params: { id: 'P06', user: 'U01' }, title: '打開「會員 App 2.0」', text: '負責人回報「正常」，系統卻是紅燈。頁面會說明原因和依據的規則。' },
  { page: 'timeline.html', params: { show: 'late', user: 'U01' }, title: '在時程看誰拖住誰', text: '會員 App 有一項工作逾期，「門市自助結帳試點」正在等它。' },
  { page: 'index.html', params: { user: 'U32' }, title: '換成專案成員的角度', text: '同一件事，羅俊賢看到的是自己的逾期工作、誰在等，以及工作量超過 100%。' },
  { page: 'report.html', params: { user: 'U01' }, title: '產生週報', text: '同一份資料整理成可以列印或貼到信件的摘要。' },
];

export const renderTour = (imported = false) =>
  imported
    ? '<li><span>導覽以示範資料為準。請先按上方的「換回示範資料」。</span></li>'
    : TOUR.map((s) => `<li><span><a href="${esc(pageUrl(s.page, s.params))}">${esc(s.title)}</a>${muted(esc(s.text))}</span></li>`).join('');

const RULES = ['milestone', 'behind', 'blocked', 'overrun', 'stale', 'incomplete', 'late'];
export const renderRules = (config = CONFIG) => RULES.map((code) => `<li>${esc(ruleOf(code, config))}</li>`).join('');

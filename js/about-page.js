// 作品說明頁。規則文字取自設定，門檻改了這裡也會跟著改
import { $, startPage } from './app.js';
import { renderRules, renderTour } from './about-view.js';

startPage('about.html', ({ imported }) => {
  $('tour').innerHTML = renderTour(imported);
  $('rules').innerHTML = renderRules();
});

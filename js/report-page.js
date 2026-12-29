// 週報頁
import { $, startPage } from './app.js';
import { CONFIG } from './config.js';
import { portfolioAsOf } from './history.js';
import { buildReport } from './report.js';
import * as view from './report-view.js';

let text = '';

$('print').addEventListener('click', () => window.print());
$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(text);
    $('copied').textContent = '已複製，可以貼到信件或訊息。';
  } catch {
    // 瀏覽器不允許時，把文字顯示出來讓使用者自己複製
    $('plain').hidden = false;
    $('plain').value = text;
    $('plain').select();
    $('copied').textContent = '瀏覽器不允許自動複製，請從下方選取文字複製。';
  }
});

startPage('report.html', ({ data, extras, scope, today, nameOf, imported, user }) => {
  const past = imported ? null : portfolioAsOf(data, extras.logs, today - CONFIG.recentDays);
  const report = buildReport(scope, today, past, nameOf);
  const source = imported ? `資料來源：匯入的檔案。視角：${user.name}` : `示範資料，內容全為虛構。視角：${user.role} ${user.name}`;
  text = view.reportText(report, source);
  $('report').innerHTML = view.renderReport(report);
  $('source').textContent = source;
  $('copied').textContent = '';
  $('plain').hidden = true;
});

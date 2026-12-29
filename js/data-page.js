// 匯入與匯出頁
import { $, startPage } from './app.js';
import { formatDate } from './dates.js';
import { fullExport, portfolioCsv, trackingCsv } from './export.js';
import { checkImport, decodeText, storage } from './import.js';
import { trackingItems } from './tracking.js';
import * as view from './data-view.js';

let context;
let files = [];
let ready = null;

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function check(list) {
  if (!list.length) return;
  $('result').hidden = false;
  $('result').textContent = '檢查中。';
  const picked = await Promise.all(
    [...list].map(async (f) => ({ name: f.name, text: decodeText(await f.arrayBuffer()) })),
  );
  const { errors, texts, counts } = checkImport(picked);
  ready = errors.length ? null : texts;
  $('result').className = `card pad ${errors.length ? 'failed' : 'passed'}`;
  $('result').innerHTML = errors.length ? view.renderErrors(errors) : view.renderReady(counts);
}

$('files').addEventListener('change', async (e) => {
  await check(e.target.files);
  e.target.value = ''; // 修正後選同一個檔案也會重新檢查
});
const drop = $('drop');
drop.addEventListener('dragover', (e) => {
  e.preventDefault();
  drop.classList.add('over-drop');
});
drop.addEventListener('dragleave', () => drop.classList.remove('over-drop'));
drop.addEventListener('drop', (e) => {
  e.preventDefault();
  drop.classList.remove('over-drop');
  check(e.dataTransfer.files);
});
$('result').addEventListener('click', (e) => {
  if (e.target.id !== 'apply' || !ready) return;
  try {
    storage.save(ready);
    location.href = 'index.html';
  } catch {
    $('result').className = 'card pad failed';
    $('result').innerHTML = view.renderErrors(['檔案太大，瀏覽器放不下。請減少專案或歷史進度後再試']);
  }
});
$('export-projects').addEventListener('click', () =>
  download(`專案總表-${formatDate(context.today)}.csv`, portfolioCsv(context.scope)),
);
$('export-tracking').addEventListener('click', () =>
  download(`風險問題決策-${formatDate(context.today)}.csv`, trackingCsv(trackingItems(context.scope, context.extras, context.today))),
);
$('full').addEventListener('click', (e) => {
  const file = files.find((f) => f.name === e.target.dataset?.file);
  if (file) download(file.name, file.text);
});

startPage('data.html', (next) => {
  context = next;
  const { scope, data, extras, imported } = next;
  $('full-title').textContent = imported ? '下載目前的完整資料' : '下載範例檔';
  $('full-note').textContent = scope.canExportAll
    ? '可以用試算表修改，另存成 CSV 後再匯入。欄位名稱不要改。'
    : '完整資料包含所有專案的金額，只有高階主管和 PMO 的示範視角可以下載。';
  files = scope.canExportAll ? fullExport(data, extras) : [];
  $('full').innerHTML = files.length ? view.renderFiles(files) : '';
});

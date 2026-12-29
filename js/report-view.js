// 週報的兩種呈現：網頁（也用於列印）和可以貼到信件的純文字。內容都來自 buildReport。
import { formatDate } from './dates.js';
import { money, percent } from './describe.js';
import { signedMoney } from './home-view.js';
import { badge, esc, muted } from './html.js';

const when = (day, today) => {
  if (day === null) return '期限未設定';
  const left = day - today;
  return `${formatDate(day)}${left < 0 ? `，已逾期 ${-left} 天` : ''}`;
};
const change = (now, past, key) => {
  if (!past) return '';
  const diff = now[key] - past[key];
  return diff ? `比上週${diff > 0 ? '多' : '少'} ${Math.abs(diff)}` : '和上週相同';
};

export const reportTitle = (r) => `專案週報 ${formatDate(r.from)} 至 ${formatDate(r.today)}`;

export function headline({ counts: c, attention }) {
  if (!c.total) return '目前沒有專案。';
  const lights = `${c.total} 個專案中，${c.紅} 個紅燈、${c.黃} 個黃燈、${c.綠} 個綠燈${c.finished ? `、${c.finished} 個已完成` : ''}。`;
  return lights + (attention.length ? `最需要先處理「${attention[0].name}」。` : '目前沒有紅燈。');
}

function budgetWords(b) {
  if (!b.rows.length) return '還沒有專案填寫預算。';
  const rate = b.budget > 0 ? `（${b.variance > 0 ? '+' : ''}${percent(b.variance / b.budget)}）` : '';
  const missing = b.missing.length ? `不含還沒填預算的：${b.missing.join('、')}。` : '';
  return `核定預算 ${money(b.budget)}，已支出 ${money(b.spent)}，預估完工 ${money(b.forecast)}，差異 ${signedMoney(b.variance)}${rate}。${missing}`;
}

// 每一段：標題、項目（主要文字與補充）、沒有內容時的說明。兩種呈現共用
export function reportSections(r) {
  const project = (name) => `「${name}」`;
  return [
    {
      title: '最該處理的事',
      items: r.attention.map((x) => [
        `${project(x.name)}：${x.reason}`,
        `不處理的話：${x.consequence}`,
        `負責人 ${x.owner}，${when(x.due, r.today)}${x.response ? `。因應方式：${x.response}` : ''}`,
      ]),
      empty: '目前沒有紅燈專案。',
    },
    r.changes && {
      title: '這週的燈號變化',
      items: r.changes.map((x) => [`${project(x.name)}從${x.before}燈變成${x.after}燈`, x.reason]),
      empty: '這週沒有專案的燈號改變。',
    },
    r.canSeeDecisions && {
      title: '等待決定',
      items: r.decisions.map((x) => [x.question, `${project(x.project)}由 ${x.decider} 決定，${when(x.due, r.today)}`]),
      empty: '沒有等待決定的事。',
    },
    {
      title: '這週完成',
      items: r.done.map((x) => [x.text, `${project(x.project)}，${formatDate(x.day)}`]),
      empty: '這週沒有登記完成的工作。',
    },
    {
      title: `里程碑（已逾期與 ${r.upcomingDays} 天內）`,
      items: r.milestones.map((x) => [`${project(x.project)}：${x.name}`, `負責人 ${x.owner || '未填'}，${when(x.due, r.today)}`]),
      empty: '沒有逾期或即將到來的里程碑。',
    },
    r.budget && { title: '預算', items: [], empty: budgetWords(r.budget) },
  ].filter(Boolean);
}

export function renderReport(r) {
  const tile = (label, key) => `<li><span>${label}</span><strong>${r.counts[key]}</strong>${muted(change(r.counts, r.past, key))}</li>`;
  const section = ({ title, items, empty }) => `<section><h3>${esc(title)}</h3>${
    items.length
      ? `<ul class="items">${items.map(([main, ...more]) => `<li><strong>${esc(main)}</strong>${more.map((m) => `<span>${esc(m)}</span>`).join('')}</li>`).join('')}</ul>`
      : `<p>${esc(empty)}</p>`
  }</section>`;
  const rows = r.projects
    .map((p) => `<tr><td>${badge(p.light)}</td><th scope="row">${esc(p.name)}</th><td>${esc(p.manager || '未填')}</td>
      <td class="num">${percent(p.actual)}</td><td class="num">${percent(p.planned)}</td><td class="num">${formatDate(p.end)}</td><td class="r-why">${esc(p.reason)}</td></tr>`)
    .join('');
  return `<h2>${esc(reportTitle(r))}</h2>
    <p class="r-lead">${esc(headline(r))}</p>
    <ul class="r-counts">${tile('全部', 'total')}${tile(badge('紅'), '紅')}${tile(badge('黃'), '黃')}${tile(badge('綠'), '綠')}${tile('已完成', 'finished')}</ul>
    <div class="r-sections">${reportSections(r).map(section).join('')}</div>
    <section><h3>各專案狀況</h3><div class="scroll" tabindex="0" role="region" aria-label="各專案狀況"><table class="r-table">
      <thead><tr><th scope="col">燈號</th><th scope="col">專案</th><th scope="col">專案經理</th><th scope="col">實際</th><th scope="col">預計</th><th scope="col">計畫完工</th><th scope="col">主要原因</th></tr></thead>
      <tbody>${rows}</tbody></table></div></section>`;
}

export function reportText(r, source) {
  const sections = reportSections(r).map(({ title, items, empty }) =>
    [`【${title}】`, ...(items.length ? items.map(([main, ...more], i) => [`${i + 1}. ${main}`, ...more.map((m) => `   ${m}`)].join('\n')) : [empty])].join('\n'),
  );
  const projects = r.projects.map((p) => `・${p.light}燈 ${p.name}：實際 ${percent(p.actual)}、預計 ${percent(p.planned)}，${p.reason}`);
  return [reportTitle(r), headline(r), ...sections, ['【各專案狀況】', ...projects].join('\n'), source].join('\n\n');
}

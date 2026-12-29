// 把判斷結果寫成一般人看得懂的句子。
import { MILESTONE } from './rules.js';

const oneDecimal = (n) => String(Math.round(n * 10) / 10);

export const percent = (n) => `${oneDecimal(n * 100)}%`;

export function money(n) {
  return Math.abs(n) >= 10000
    ? `${(Math.round(n / 1000) / 10).toLocaleString('en-US')} 萬`
    : `${n.toLocaleString('en-US')} 元`;
}

function late(tasks, prefix = '') {
  const [worst] = [...tasks].sort((a, b) => b.lateDays - a.lateDays);
  const more = tasks.length > 1 ? `，另有 ${tasks.length - 1} 項也逾期` : '';
  return `${prefix}「${worst.name}」已晚 ${worst.lateDays} 天${more}`;
}

const DESCRIBE = {
  milestone: (p) =>
    late(p.tasks.filter((t) => t.type === MILESTONE && t.lateDays > 0), '里程碑'),
  behind: (p) => `進度落後 ${oneDecimal(p.behind * 100)} 個百分點`,
  blocked: (p) => {
    const [worst, ...rest] = p.tasks
      .filter((t) => t.blocking?.length)
      .sort((a, b) => b.lateDays - a.lateDays);
    const waiting = worst.blocking.map((id) => `「${p.tasks.find((t) => t.id === id).name}」`);
    const more = rest.length ? `；另有 ${rest.length} 項也卡住後續` : '';
    return `「${worst.name}」已晚 ${worst.lateDays} 天，${waiting.join('、')}在等它${more}`;
  },
  overrun: (p) =>
    p.budget > 0
      ? `預估完工要花 ${money(p.forecast)}，比預算 ${money(p.budget)}多 ${percent(p.overrun)}`
      : `預估完工要花 ${money(p.forecast)}，但預算是 0`,
  stale: (p) =>
    p.lastUpdate === null
      ? `開始 ${p.daysSinceUpdate} 天了，還沒有任何進度紀錄`
      : `已經 ${p.daysSinceUpdate} 天沒更新進度`,
  incomplete: (p) => {
    const missing = [
      [p.manager, '負責人'],
      [p.reportedStatus, 'PJM 回報狀態'],
      [p.budget, '預算'],
      [p.forecast, '預估完工花費'],
    ].filter(([value]) => value === '' || value === null);
    return `還沒填：${missing.map(([, label]) => label).join('、')}`;
  },
  late: (p) => late(p.tasks.filter((t) => t.lateDays > 0)),
};

export const describeReason = (project, code) => DESCRIBE[code](project);

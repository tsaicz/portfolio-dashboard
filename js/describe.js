// 把判斷結果寫成一般人看得懂的句子。
import { CONFIG } from './config.js';
import { formatDate } from './dates.js';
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
    p.budgetHidden
      ? '預估完工花費超過預算'
      : p.budget > 0
      ? `預估完工要花 ${money(p.forecast)}，比預算 ${money(p.budget)}多 ${percent(p.overrun)}`
      : `預估完工要花 ${money(p.forecast)}，但預算是 0`,
  stale: (p) =>
    p.lastUpdate === null
      ? `開始 ${p.daysSinceUpdate} 天了，還沒有任何進度紀錄`
      : `已經 ${p.daysSinceUpdate} 天沒更新進度`,
  incomplete: (p) => `還沒填：${p.missing.join('、')}`,
  late: (p) => late(p.tasks.filter((t) => t.lateDays > 0)),
  reported: (p) => `負責人回報「${p.reportedStatus}」，系統還沒有偵測到紅燈原因`,
};

// 這個原因依據的規則，門檻取自設定
export function ruleOf(code, c = CONFIG) {
  return {
    milestone: `里程碑延誤超過 ${c.milestoneLateRedDays} 天是紅燈`,
    behind: `落後達 ${oneDecimal(c.behindYellow * 100)} 個百分點是黃燈，達 ${oneDecimal(c.behindRed * 100)} 是紅燈`,
    blocked: '逾期的工作卡住還沒完成的後續工作，是紅燈',
    overrun: `預估超過預算是黃燈，超過達 ${percent(c.overrunRed)} 是紅燈`,
    stale: `超過 ${c.staleYellowDays} 天沒更新是黃燈`,
    incomplete: '負責人、回報狀態、預算或預估花費空白，是黃燈',
    late: '有工作或里程碑逾期，是黃燈',
    reported: '最終燈號取負責人回報與系統計算中較嚴重的一個',
  }[code];
}

export const describeReason = (project, code) => DESCRIBE[code](project);

// 不處理會怎樣。只寫資料推得出來的事
export function consequence({ project: p, code, affects }) {
  const delay = `計畫完工日 ${formatDate(p.end)} 可能受影響`;
  const first = {
    blocked: () => {
      const ids = p.tasks.flatMap((t) => t.blocking ?? []);
      return `${[...new Set(ids)].map((id) => `「${p.tasks.find((t) => t.id === id).name}」`).join('、')}無法如期完成`;
    },
    overrun: () =>
      p.budgetHidden ? '完工花費會超過預算' : `完工時預計多花 ${money(p.forecast - p.budget)}`,
  }[code];
  const more = affects.length ? `，也可能拖到${affects.map((n) => `「${n}」`).join('、')}` : '';
  return (first ? first() : delay) + more;
}

// 六項健康度各自的說明
export function describeHealth(p, key) {
  const said = (...codes) =>
    p.reasons
      .filter((r) => codes.includes(r.code))
      .map((r) => describeReason(p, r.code))
      .join('；');
  switch (key) {
    case 'schedule': {
      const points = oneDecimal(Math.abs(p.behind) * 100);
      const fine = p.behind > 0 ? `落後 ${points} 個百分點，還在容許範圍` : '沒有落後';
      return said('behind', 'blocked', 'late') || fine;
    }
    case 'budget':
      if (p.health.budget === null) return '預算或預估花費還沒填';
      return said('overrun') || '預估沒有超過預算';
    case 'milestone': {
      if (p.health.milestone === null) return '沒有設定里程碑';
      const behind = p.tasks.filter((t) => t.type === MILESTONE && t.lateDays > 0);
      return behind.length ? late(behind) : '沒有延誤的里程碑';
    }
    case 'resource': {
      const { people, overloaded, highest } = p.load;
      if (!people) return '目前沒有人力資料';
      return overloaded
        ? `${people} 人中有 ${overloaded} 人的總工作量超過 100%，最高 ${percent(highest)}`
        : `${people} 人的總工作量都沒有超過 100%`;
    }
    case 'freshness':
      if (p.finished) return '專案已完成，不需要再更新';
      if (p.lastUpdate === null) return '還沒有任何進度紀錄';
      return p.daysSinceUpdate ? `最近一次更新是 ${p.daysSinceUpdate} 天前` : '今天有更新';
    default:
      return '還沒有這項資料';
  }
}

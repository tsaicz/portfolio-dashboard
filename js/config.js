// 燈號規則的門檻全部集中在這裡。比例用 0 到 1，時間用天。
export const CONFIG = Object.freeze({
  milestoneLateRedDays: 7, // 里程碑延誤「超過」幾天是紅燈
  behindRed: 0.15, // 落後「達到」多少是紅燈
  behindYellow: 0.05, // 落後「達到」多少是黃燈
  overrunRed: 0.1, // 預估超支「達到」多少是紅燈
  staleYellowDays: 14, // 「超過」幾天沒更新是黃燈
  staleReminderDays: 7, // 「超過」幾天沒更新要提醒
  stagnantRecords: 3, // 連續幾次紀錄數字相同算停滯
  perceptionGap: 0.2, // 開發者與 PJM「超過」多少算認知差距大
  topCount: 3, // 首頁「最該處理」列出幾件
  // 紅燈問題的處理順序，越前面越優先（代碼對應 rules.js 的判定原因）
  priorityOrder: Object.freeze(['blocked', 'milestone', 'overrun', 'behind']),
});

// 示範資料是以這一天為「今天」編寫的。
export const DEMO_BASE_DATE = '2026-12-29';

// 示範資料的歷史從這一天開始才完整；更早的進度紀錄不足，重算燈號會失真。
export const DEMO_HISTORY_START = '2026-12-11';

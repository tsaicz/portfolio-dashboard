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
  resourceYellow: 1, // 個人投入合計「超過」多少，資源指標是黃燈（1 代表全部時間）
  resourceRed: 1.2, // 個人投入合計「達到」多少，資源指標是紅燈
  dueSoonDays: 7, // 幾天內算即將到期
  upcomingDays: 30, // 首頁列出未來幾天的里程碑
  recentDays: 7, // 通知列出最近幾天的更新，也用來和之前比較
  topCount: 3, // 首頁「最該處理」列出幾件
  // 紅燈問題的處理順序，越前面越優先（代碼對應 rules.js 的判定原因；
  // reported 是只有負責人回報延誤、系統沒有偵測到紅燈原因）
  priorityOrder: Object.freeze(['blocked', 'milestone', 'overrun', 'behind', 'reported']),
});

// 進度區間代表的階段：進度「超過」下限就屬於該階段，全部完成另外判斷
export const STAGES = Object.freeze([
  [0.75, '收尾'],
  [0.5, '大致成形'],
  [0.25, '製作中'],
  [0, '剛啟動'],
]);

// 示範資料是以這一天為「今天」編寫的。
export const DEMO_BASE_DATE = '2026-12-29';

// 示範資料的歷史從這一天開始才完整；更早的進度紀錄不足，重算燈號會失真。
export const DEMO_HISTORY_START = '2026-12-11';

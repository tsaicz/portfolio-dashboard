// 日期一律換算成「第幾天」的整數，避開時區與日光節約時間造成的誤差。
const DAY_MS = 86400000;

export function parseDate(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return null;
  const day = Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY_MS;
  return formatDate(day) === text ? day : null; // 擋掉 2026-02-30 這類日期
}

export function formatDate(day) {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

// 使用者所在地的今天
export function localToday(now = new Date()) {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS;
}

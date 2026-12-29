// 依更新紀錄還原過去某一天的專案狀況，再用同一套規則重算燈號。
import { evaluatePortfolio } from './rules.js';

const PROJECT_FIELDS = {
  PJM回報狀態: ['reportedStatus', (v) => v],
  預估完工花費: ['forecast', (v) => (v === '' ? null : Number(v))],
};

export function portfolioAsOf(data, logs, day, config) {
  // 把那天之後的異動，由新到舊逐筆改回原值
  const undo = logs
    .filter((l) => l.targetType === '專案' && l.date > day)
    .reverse()
    .sort((a, b) => b.date - a.date);
  const projects = data.projects
    .filter((p) => p.start <= day)
    .map((p) => {
      const past = { ...p };
      for (const l of undo) {
        if (l.targetId !== p.id) continue;
        const [key, convert] = PROJECT_FIELDS[l.field] ?? [];
        if (key) past[key] = convert(l.before);
      }
      return past;
    });
  const updates = data.updates.filter((u) => u.date <= day);
  return evaluatePortfolio({ ...data, projects, updates }, day, config);
}

// 每個日期一筆：燈號、原因、回報與進度。專案還沒開始的日期會略過
export function lightHistory(data, logs, projectId, days, config) {
  return days.flatMap((day) =>
    portfolioAsOf(data, logs, day, config)
      .filter((p) => p.id === projectId)
      .map(({ light, overall, reasons, reportedStatus, planned, actual }) => ({
        day, light, overall, reasons, reportedStatus, planned, actual,
      })),
  );
}

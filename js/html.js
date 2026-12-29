// 各頁共用的小元件。所有資料文字都要經過 esc 處理。
import { formatDate } from './dates.js';
import { percent } from './describe.js';
import { LIGHTS } from './portfolio.js';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);

export const LIGHT = {
  紅: { cls: 'red', name: '嚴重', shape: '<path d="M8 1l7 7-7 7-7-7z"/>' },
  黃: { cls: 'yellow', name: '有風險', shape: '<path d="M8 1.5l7 13H1z"/>' },
  綠: { cls: 'green', name: '正常', shape: '<circle cx="8" cy="8" r="6.5"/>' },
};
// 三種燈號的形狀也不同，分不清顏色的人也看得懂
export const icon = (light) =>
  `<svg class="icon ${LIGHT[light].cls}" viewBox="0 0 16 16" aria-hidden="true">${LIGHT[light].shape}</svg>`;
export const badge = (light) => `<span class="badge">${icon(light)}${light}燈</span>`;
export const muted = (text) => `<span class="muted">${text}</span>`;

export function renderLightRows(rows) {
  return rows
    .map(({ name, counts }) => {
      const parts = [...LIGHTS, '無'].filter((l) => counts[l]);
      const words = parts.map((l) => `${l === '無' ? '無資料' : `${l}燈`} ${counts[l]}`).join('、');
      return `<li class="light-row"><span>${esc(name)}</span>
        <span class="segments" aria-hidden="true">${parts
          .map((l) => `<span class="segment ${l === '無' ? 'none' : LIGHT[l].cls}" style="flex-grow:${counts[l]}">${counts[l]}</span>`)
          .join('')}</span>
        <span class="sr-only">${words}</span></li>`;
    })
    .join('');
}

export const due = (day, today) => {
  if (day === null) return '未設定';
  const left = day - today;
  const words = left < 0 ? `已逾期 ${-left} 天` : left === 0 ? '今天' : `還有 ${left} 天`;
  return `${formatDate(day)} <span class="${left < 0 ? 'late' : 'muted'}">${words}</span>`;
};

export function progress(p) {
  const points = Math.round(Math.abs(p.behind) * 1000) / 10;
  const gap = points === 0 ? '與預計相同' : `${p.behind > 0 ? '落後' : '超前'} ${points} 個百分點`;
  return `<div class="bar" aria-hidden="true">
      <span class="bar-fill" style="width:${p.actual * 100}%"></span>
      <span class="bar-plan" style="left:${p.planned * 100}%"></span>
    </div>
    <span class="figures">實際 ${percent(p.actual)}${muted(`預計 ${percent(p.planned)}`)}</span>
    <span class="figures">${gap}</span>`;
}

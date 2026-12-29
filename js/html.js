// 各頁共用的小元件。所有資料文字都要經過 esc 處理。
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

// 每種角色的首頁放哪些區塊、依什麼順序。名稱對應 index.html 的 data-section。
// 這裡只決定呈現重點；能看到哪些資料由 access.js 決定。
const STANDARD = Object.freeze({
  name: 'standard',
  intro: '你看得到的專案，以及最需要處理的事。',
  sections: ['kpi', 'health', 'issues', 'due', 'budget', 'list'],
});

export const LAYOUTS = Object.freeze({
  高階主管: {
    name: 'executive',
    intro: '公司整體狀況，以及需要決定的事。',
    sections: ['kpi', 'issues', 'decisions', 'risks', 'budget', 'milestones'],
  },
  PMO: {
    name: 'pmo',
    intro: '哪裡卡住了，該去追誰。',
    sections: ['kpi', 'chase', 'cross', 'due', 'health', 'list'],
  },
  部門主管: STANDARD,
  專案經理: STANDARD,
  專案成員: STANDARD,
});

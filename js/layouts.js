// 每種角色的首頁放哪些區塊、依什麼順序。名稱對應 index.html 的 data-section。
// 這裡只決定呈現重點；能看到哪些資料由 access.js 決定。
export const LAYOUTS = Object.freeze({
  高階主管: {
    intro: '公司整體狀況，以及需要決定的事。',
    sections: ['kpi', 'issues', 'decisions', 'risks', 'budget', 'milestones'],
  },
  PMO: {
    intro: '哪裡卡住了，該去追誰。',
    sections: ['kpi', 'chase', 'cross', 'due', 'health', 'list'],
  },
  部門主管: {
    intro: '部門的人忙不忙，哪些事等部門處理。',
    sections: ['kpi', 'people', 'handling', 'issues', 'decisions', 'budget', 'list'],
  },
  專案經理: {
    intro: '你的專案現在如何，還有什麼要更新。',
    sections: ['mine', 'update', 'due', 'waiting', 'decisions', 'budget'],
  },
  專案成員: {
    intro: '你的工作、期限，以及誰在等你。',
    sections: ['tasks', 'load', 'owned', 'mine'],
  },
});

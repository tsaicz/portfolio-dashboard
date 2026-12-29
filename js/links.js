// 頁面之間的網址。一律相對路徑，並帶著目前的示範視角。
export function pageUrl(page, params = {}) {
  const query = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  ).toString();
  return query ? `${page}?${query}` : page;
}

export const projectUrl = (id, user) => pageUrl('project.html', { id, user });

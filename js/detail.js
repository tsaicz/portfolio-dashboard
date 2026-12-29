// 專案詳細頁
import { $, params, startPage } from './app.js';
import { DEMO_HISTORY_START } from './config.js';
import { parseDate } from './dates.js';
import { projectDetail, projectHistory } from './project.js';
import { renderNotifications } from './shell-view.js';
import * as view from './detail-view.js';

startPage('project.html', ({ data, extras, scope, today, shift, imported, nameOf, user }) => {
  const detail = projectDetail(scope, params().id, today);
  $('detail').hidden = !detail;
  $('missing').hidden = Boolean(detail);
  if (!detail) {
    document.title = '找不到專案｜專案組合儀表板';
    $('missing').innerHTML = view.renderMissing(user.id);
    return;
  }
  const { project } = detail;
  const departments = new Map(extras.departments.map((d) => [d.id, d.name]));
  const departmentName = (id) => departments.get(id) ?? '未設定';
  const from = parseDate(DEMO_HISTORY_START) + shift;

  document.title = `${project.name}｜專案組合儀表板`;
  $('intro').innerHTML = view.renderIntro(detail, departmentName);
  $('why').innerHTML = view.renderWhy(project);
  $('health').innerHTML = view.renderHealth(project);
  // 匯入的檔案沒有過去的預算與回報，還原出來的燈號會失真
  $('history-section').hidden = imported;
  if (!imported) $('history').innerHTML = view.renderHistory(projectHistory(data, extras.logs, project.id, from, today));
  $('tasks').innerHTML = view.renderTasks(project, today, user);
  $('issues').innerHTML = view.renderIssues(detail.issues, today, nameOf, departmentName);
  $('risks').innerHTML = view.renderRisks(detail.risks, today, nameOf);
  $('decisions').innerHTML = view.renderDecisions(scope, detail.decisions, today, nameOf);
  $('dependencies').innerHTML = view.renderDependencies(detail.dependencies, project.id);
  $('money').innerHTML = view.renderMoney(scope, project);
  $('logs').innerHTML = renderNotifications(detail.logs, nameOf, '沒有更新紀錄。');
});

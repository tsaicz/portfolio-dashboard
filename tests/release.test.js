// 上線前檢查：每一頁都能放在多一層資料夾的網址，說明和實際畫面相符，沒有私人資料
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { extname } from 'node:path';
import { extras, projects, today } from './helpers.js';
import { TOUR, renderRules, renderTour } from '../js/about-view.js';
import { scopeFor } from '../js/access.js';
import { withHealth } from '../js/health.js';
import * as overview from '../js/overview.js';
import * as roles from '../js/roles.js';
import { PAGES } from '../js/shell-view.js';
import { timelineRows } from '../js/timeline.js';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');
const pages = readdirSync(root).filter((f) => f.endsWith('.html'));
const healthy = withHealth(projects, extras.allocations, today);
const as = (id) => scopeFor(extras.users.find((u) => u.id === id), healthy, extras);

test('導覽的每一頁都存在，每一頁都有基本設定', () => {
  for (const [page] of PAGES) assert.ok(pages.includes(page), page);
  const titles = pages.map((p) => /<title>(.+)<\/title>/.exec(read(p))[1]);
  assert.equal(new Set(titles).size, pages.length, '標題不重複');
  for (const p of pages) {
    const html = read(p);
    for (const part of ['<html lang="zh-Hant">', 'name="viewport"', 'name="description"', 'og:title', 'class="demo"', 'id="top"']) assert.ok(html.includes(part), `${p} ${part}`);
  }
});

test('只用相對路徑，引用的檔案都存在，大小寫也相同', () => {
  const listed = (dir) => readdirSync(new URL(dir, root));
  for (const p of pages) {
    for (const [, ref] of read(p).matchAll(/(?:src|href)="([^"]+)"/g)) {
      assert.doesNotMatch(ref, /^(\/|https?:)/, `${p} ${ref}`);
      const [, dir, file] = /^(.*\/)?([^/]+)$/.exec(ref);
      assert.ok(listed(dir ?? '.').includes(file), `${p} ${ref}`);
    }
  }
  const scripts = listed('js');
  for (const f of scripts) {
    for (const [, ref] of read(`js/${f}`).matchAll(/from '([^']+)'/g)) {
      assert.match(ref, /^\.\//, f);
      assert.ok(scripts.includes(ref.slice(2)), `${f} ${ref}`);
    }
  }
});

test('網站程式不連到外部網址', () => {
  for (const f of [...readdirSync(new URL('js', root)).map((x) => `js/${x}`), 'css/style.css', ...pages]) {
    assert.doesNotMatch(read(f), /https?:\/\/(?!www\.w3\.org)/, f);
  }
});

test('公開的檔案沒有電子郵件、個人資料夾路徑或金鑰', () => {
  const skip = new Set(['node_modules', '.git']);
  const walk = (dir) =>
    readdirSync(new URL(dir, root), { withFileTypes: true })
      .filter((e) => !skip.has(e.name))
      .flatMap((e) => (e.isDirectory() ? walk(`${dir}${e.name}/`) : [`${dir}${e.name}`]));
  const files = walk('./').filter((f) => ['.js', '.mjs', '.html', '.css', '.csv', '.md', '.json', '.py', '.svg'].includes(extname(f)));
  assert.ok(files.length > 60);
  for (const f of files) {
    assert.doesNotMatch(read(f), /[\w.+-]+@[\w-]+\.(?:com|tw|net|org)\b|[A-Z]:[\\/]Users|BEGIN [A-Z ]*PRIVATE KEY|gh[pousr]_\w{20,}|sk-\w{20,}/, f);
  }
  assert.ok(existsSync(new URL('.nojekyll', root)));
});

test('導覽寫的內容和示範資料相符', () => {
  const boss = as('U01');
  assert.equal(overview.attention(boss, today).length, 3);
  assert.equal(overview.pendingDecisions(boss).mine.length, 2);
  const p06 = boss.projects.find((p) => p.id === 'P06');
  assert.deepEqual([p06.name, p06.reportedStatus, p06.light], ['會員 App 2.0', '正常', '紅']);
  const row = timelineRows(boss.projects, boss, today, 'late').find((r) => r.project.id === 'P06');
  assert.equal(row.lateCount, 1);
  assert.ok(row.tasks.some((t) => t.waitedBy.some((w) => w.projectName === '門市自助結帳試點')));
  const member = as('U32');
  assert.equal(member.user.name, '羅俊賢');
  assert.ok(roles.myTasks(member, today).late.length && roles.myTasks(member, today).late[0].followers.length);
  assert.ok(roles.myLoad(member, today).total > 1);
  for (const s of TOUR) assert.ok(pages.includes(s.page));
});

test('說明頁的規則取自設定', () => {
  assert.equal(renderRules().match(/<li>/g).length, 7);
  assert.match(renderRules(), /里程碑延誤超過 7 天是紅燈[\s\S]*達 15 是紅燈/);
  assert.equal(renderTour().match(/<a /g).length, 5);
  assert.doesNotMatch(renderTour(true), /<a /);
});

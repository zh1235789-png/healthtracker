import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './harness.mjs';

const NOW = '2026-12-04T20:00:00+09:00';
const norm = x => JSON.parse(JSON.stringify(x));
const ts = h => Date.parse(`2026-12-04T${h}:00+09:00`);
const doc = (log, extra = []) => ({ app: 'kitchen-recipes', v: 2, foods: [], shop: [], deleted: {},
  recipes: [{ id: 'r1', title: '鮭の塩麹', cookLog: log }, ...extra] });
const E1 = { id: 'ck1', d: '2026-12-04', ts: ts('19:10'), title: '鮭の塩麹', per: '1食（2食分を2等分）', kcal: 320, p: 30.5, f: 9, c: 25 };

test('作ったの記録が1食分の食事として入り、二度は入らない', () => {
  const a = loadApp({ today: NOW, expectClean: true });
  const r = norm(a.$(`applyCookLog(${JSON.stringify(doc([E1]))})`));
  assert.equal(r.add, 1);
  const m = norm(a.$(`db.meals.filter(m => m.src === 'kitchen:ck1')`));
  assert.equal(m.length, 1);
  assert.equal(m[0].date, '2026-12-04'); assert.equal(m[0].timing, 'dinner');
  assert.equal(m[0].kcal, 320); assert.equal(m[0].p, 30.5);
  assert.match(m[0].name, /鮭の塩麹/);
  assert.equal(a.$(`applyCookLog(${JSON.stringify(doc([E1]))}).add`), 0);
  // 保存もされている
  assert.equal(a.$(`JSON.parse(localStorage.getItem(KEY)).meals.filter(m => m.src === 'kitchen:ck1').length`), 1);
});
test('こちらで消した食事は、次の確認で生き返らない', () => {
  const a = loadApp({ today: NOW, expectClean: true });
  a.$(`applyCookLog(${JSON.stringify(doc([E1]))})`);
  a.$(`db.meals = db.meals.filter(m => m.src !== 'kitchen:ck1')`);
  assert.equal(a.$(`applyCookLog(${JSON.stringify(doc([E1]))}).add`), 0);
});
test('食材とレシピで取り消すと（取り消しの印があると）消える。レシピごと消したときは残す', () => {
  const a = loadApp({ today: NOW, expectClean: true });
  a.$(`applyCookLog(${JSON.stringify(doc([E1, { ...E1, id: 'ck2', title: '別' }]))})`);
  const undone = doc([E1]); undone.recipes[0].uncooked = { ck2: ts('19:30') };
  const r = norm(a.$(`applyCookLog(${JSON.stringify(undone)})`));
  assert.equal(r.del, 1);
  assert.equal(a.$(`db.meals.filter(m => m.src === 'kitchen:ck2').length`), 0);
  const r2 = norm(a.$(`applyCookLog(${JSON.stringify({ ...doc([]), recipes: [] })})`));
  assert.equal(r2.del, 0);
  assert.equal(a.$(`db.meals.filter(m => m.src === 'kitchen:ck1').length`), 1);
});
test('14日より前・形の崩れた記録・別アプリのデータは取り込まない', () => {
  const a = loadApp({ today: NOW, expectClean: true });
  assert.equal(a.$(`applyCookLog(${JSON.stringify(doc([{ ...E1, id: 'old', d: '2026-11-01' }, { id: 'bad' }, null]))}).add`), 0);
  assert.equal(a.$(`applyCookLog({ app: 'other', recipes: [] }).add`), 0);
  assert.equal(a.$(`applyCookLog(null).add`), 0);
});
test('時刻で朝食・昼食・補食・夕食を選ぶ', () => {
  const a = loadApp({ today: NOW, expectClean: true });
  assert.deepEqual(['07:00', '12:00', '16:00', '21:00'].map(h => a.$(`timingAt(${ts(h)})`)), ['breakfast', 'lunch', 'snack', 'dinner']);
});
test('設定タブに連携の欄が出る', () => {
  const a = loadApp({ today: NOW, expectClean: true });
  assert.match(a.$(`kitchenCardHtml()`), /食材とレシピ/);
  a.$(`state.tab = 'settings'; render()`);
});
test('cookLog から記録が消えても、取り消しの印が無ければ食事は残る（同期で落ちた場合）', () => {
  const a = loadApp({ today: NOW, expectClean: true });
  a.$(`applyCookLog(${JSON.stringify(doc([E1, { ...E1, id: 'ck2', title: '別' }]))})`);
  const r = norm(a.$(`applyCookLog(${JSON.stringify(doc([E1]))})`));
  assert.equal(r.del, 0);
  assert.equal(a.$(`db.meals.filter(m => m.src === 'kitchen:ck2').length`), 1);
  // 同期で記録が戻ってきても二重には入らない
  assert.equal(a.$(`applyCookLog(${JSON.stringify(doc([E1, { ...E1, id: 'ck2', title: '別' }]))}).add`), 0);
  // あとで取り消しの印が届いたら消える
  const undone = doc([E1]); undone.recipes[0].uncooked = { ck2: ts('20:00') };
  assert.equal(a.$(`applyCookLog(${JSON.stringify(undone)}).del`), 1);
});
test('取り消しの印がある記録は、cookLog に残っていても取り込まず、入っていれば消す（Codex指摘）', () => {
  const a = loadApp({ today: NOW, expectClean: true });
  const d = doc([E1]); d.recipes[0].uncooked = { ck1: ts('19:30') };
  assert.equal(a.$(`applyCookLog(${JSON.stringify(d)}).add`), 0);
  const b = loadApp({ today: NOW, expectClean: true });
  b.$(`applyCookLog(${JSON.stringify(doc([E1]))})`);
  assert.equal(b.$(`applyCookLog(${JSON.stringify(d)}).del`), 1);
  assert.equal(b.$(`applyCookLog(${JSON.stringify(d)}).add`), 0);
});
test('PFC の無い「作った」の記録（nopfc）は食事に入れない', () => {
  const a = loadApp({ today: NOW, expectClean: true });
  const r = norm(a.$(`applyCookLog(${JSON.stringify(doc([{ id: 'ckx', d: '2026-12-04', ts: ts('19:00'), title: '外食', nopfc: true }]))})`));
  assert.equal(r.add, 0);
  assert.equal(a.$(`db.meals.filter(m => m.src === 'kitchen:ckx').length`), 0);
});

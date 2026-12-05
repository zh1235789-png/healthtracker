// 食物繊維：手持ち食品への自動入力、記録への引き継ぎ、未入力の扱い、Claude回答の取り込み
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, norm } from './harness.mjs';

const KEY = 'hmt_v1';
const start = (data) => loadApp({ today: '2026-12-05T09:00:00+09:00', storage: { [KEY]: JSON.stringify(data) } });

test('表にある食品には入り、無い食品は未入力のまま、手で直した値は上書きしない', () => {
  const app = start({ presets: [
    { id: 'a', name: '納豆', kcal: 90, p: 7.4, f: 4.5, c: 5.4, category: '食材' },
    { id: 'b', name: '謎の食品', kcal: 100, p: 1, f: 1, c: 1, category: '食材' },
    { id: 'c', name: '白米', kcal: 168, p: 2.5, f: 0.3, c: 37, fib: 9, category: '食材' },
  ] });
  const ps = norm(app.$('db.presets'));
  assert.equal(ps.find((p) => p.id === 'a').fib, 3);
  assert.equal(ps.find((p) => p.id === 'b').fib, undefined);
  assert.equal(ps.find((p) => p.id === 'c').fib, 9);
});

test('食品から記録すると量に応じた食物繊維が入り、合計される。未入力の食事は数える', () => {
  const app = start({ presets: [{ id: 'a', name: '納豆', kcal: 90, p: 7.4, f: 4.5, c: 5.4, category: '食材' }] });
  app.$('addMeals([scaled(db.presets[0], 2)], "breakfast"); addMeals([{name:"外食", kcal:500, p:20, f:10, c:60}], "lunch")');
  const s = norm(app.$('sumMeals(mealsOn(state.date))'));
  assert.equal(s.fib, 6);
  assert.equal(s.fibMissing, 1);
});

test('過去の「名前 × 量 (単位)」の食事にも入る', () => {
  const app = start({ presets: [{ id: 'a', name: 'バナナ', unitLabel: '1本', kcal: 86, p: 1.1, f: 0.2, c: 22.5, category: '食材' }],
    meals: [{ id: 'm', date: '2026-12-01', timing: 'breakfast', name: 'バナナ × 1.5 (1本)', kcal: 129, p: 1.6, f: 0.3, c: 33.8 }] });
  assert.equal(app.$('db.meals[0].fib'), 1.7);
});

test('推定JSONの fiber_g を読む。無ければ空欄', () => {
  const app = start({});
  const it = norm(app.$(`parseEstimate('{"items":[{"name":"a","kcal":100,"protein_g":1,"fat_g":1,"carb_g":1,"fiber_g":2.5},{"name":"b","kcal":50}]}')`));
  assert.equal(it[0].fib, 2.5);
  assert.equal(it[1].fib, '');
});

test('Claudeの回答で未入力の食品だけ埋まる', () => {
  const app = start({ presets: [{ id: 'b', name: '謎の食品', kcal: 100, p: 1, f: 1, c: 1, category: '食材' }] });
  assert.ok(app.$('fiberPrompt()').includes('謎の食品'));
  const n = app.$(`applyFiberReply('{"items":[{"name":"謎の食品","fiber_g":4.2},{"name":"無い食品","fiber_g":1}]}')`);
  assert.equal(n, 1);
  assert.equal(app.$('db.presets[0].fib'), 4.2);
  assert.equal(app.$('fiberMissing().length'), 0);
});

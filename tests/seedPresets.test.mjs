// 後から足す市販品（SEED_PRESETS）が既存データに1回だけ入り、消したら戻らないこと
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './harness.mjs';

const KEY = 'hmt_v1';
const oikos = (db) => db.presets.filter((p) => p.name === 'オイコス プレーン無糖');

test('既存データにオイコスが1件だけ足される', () => {
  const app = loadApp({ storage: { [KEY]: JSON.stringify({ presets: [{ id: 'a', name: '白米', category: '食材' }] }) } });
  const db = app.$('db');
  assert.equal(oikos(db).length, 1);
  assert.equal(oikos(db)[0].p, 13);
  assert.equal(oikos(db)[0].category, '市販');
});

test('ユーザーが消したあと開き直しても戻らない', () => {
  const app = loadApp({ storage: { [KEY]: JSON.stringify({ presets: [] }) } });
  app.$('db.presets = db.presets.filter(p => p.name !== "オイコス プレーン無糖"); save()');
  const again = loadApp({ storage: { ...app.__store } });
  assert.equal(oikos(again.$('db')).length, 0);
});

test('ブルーベリーも食材に足される', () => {
  const app = loadApp({ storage: { [KEY]: JSON.stringify({ presets: [] }) } });
  const b = app.$('db').presets.filter((p) => p.name === 'ブルーベリー');
  assert.equal(b.length, 1);
  assert.equal(b[0].category, '食材');
  assert.equal(b[0].kcal, 48);
});

test('マヌカハニー（小さじ1）も足される', () => {
  const app = loadApp({ storage: { [KEY]: JSON.stringify({ presets: [] }) } });
  const m = app.$('db').presets.filter((p) => p.name === 'マヌカハニー');
  assert.equal(m.length, 1);
  assert.equal(m[0].unitLabel, '小さじ1');
  assert.equal(m[0].kcal, 23);
});

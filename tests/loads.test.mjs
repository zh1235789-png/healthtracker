// index.html が起動時に例外を出さないことの回帰テスト。
// 純粋関数のテストは関数定義さえあれば通るため、これが無いと
// 「起動した瞬間に落ちるアプリ」を緑のまま見逃す。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertLoads } from './harness.mjs';

test('index.html が例外なく初期化できる', () => {
  assertLoads({ today: '2026-09-21T09:00:00+09:00' });
});

test('保存データが空でも初期化できる（初回起動）', () => {
  assertLoads({ today: '2026-09-21T09:00:00+09:00', storage: {} });
});

test('保存データが壊れていても起動し、元の文字列を退避して上書きで失わない（2026-12-14）', () => {
  const raw = '{"meals":[{"id":"x"';
  const a = assertLoads({ today: '2026-12-14T08:00:00+09:00', storage: { hmt_v1: raw } });
  const bk = Object.keys(a.__store).filter(k => k.startsWith('hmt_v1.broken-'));
  assert.equal(bk.length, 1);
  assert.ok(a.$('db.meta.brokenAt > 0'));
  a.$('save()');
  assert.equal(a.__store[bk[0]], raw);
  a.$('render()');
});

test('退避に失敗したら（容量不足など）元のデータを上書きしない（Codex指摘）', () => {
  const a = assertLoads({ today: '2026-12-14T08:00:00+09:00', storage: {} });
  a.$('localStorage.setItem = (k, v) => { if (String(k).includes(".broken-")) throw new Error("QuotaExceeded"); __store[k] = String(v); }');
  a.__store.hmt_v1 = '{"meals":[';
  a.$('db = load(); save()');
  assert.equal(a.__store.hmt_v1, '{"meals":[');
});

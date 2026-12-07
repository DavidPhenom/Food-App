import test from 'node:test';
import assert from 'node:assert/strict';
import { kobo, r2, addM, subM, sameM, ltM, parseMoney, fmtM } from '../../src/data/money.js';
import { parseStatement } from '../src/ops.mjs';
import { isMoney } from '../src/util.mjs';

test('kobo maths: no float drift, exact comparisons, strict parsing', () => {
  assert.equal(addM(0.1, 0.2), 0.3); assert.equal(0.1 + 0.2 === 0.3, false, 'plain floats drift'); assert.equal(subM(1525.37, 0.37), 1525);
  assert.equal(kobo(1525.37), 152537); assert.equal(kobo(-12.34), -1234); assert.equal(r2(2.675), 2.68, 'half-kobo rounds up the way a person expects'); assert.equal(r2(1.005), 1.01);
  assert.ok(sameM(0.1 + 0.2, 0.3)); assert.ok(ltM(10.01, 10.02)); assert.ok(!ltM(10.02, 10.02));
  let t = 0; for (let i = 0; i < 1000; i++) t = addM(t, 0.01); assert.equal(t, 10, 'a thousand kobo is exactly ten naira');
  assert.equal(parseMoney('₦1,525.37'), 1525.37); assert.equal(parseMoney('12'), 12); assert.equal(parseMoney('12.5'), 12.5);
  for (const bad of ['12.345', 'abc', '', '1e3', '--5', '1.2.3']) assert.ok(Number.isNaN(parseMoney(bad)), bad + ' is refused, not rounded');
  assert.equal(fmtM(1525), '1,525'); assert.equal(fmtM(1525.5), '1,525.50'); assert.equal(fmtM(1525.37), '1,525.37');
  assert.ok(isMoney(10.25, 1, 100)); assert.ok(!isMoney(10.255, 1, 100)); assert.ok(!isMoney('10', 1, 100)); assert.ok(!isMoney(101, 1, 100));
});
test('a bank statement keeps its kobo', () => {
  const r = parseStatement('reference,amount\nPAY-1,"12,500.50"\nPAY-2,300\nPAY-3,-45.05');
  assert.deepEqual(r.rows.map(x => x.amount), [12500.5, 300, 45.05]);
});
import { credit, debit, walletOf, check } from '../src/wallet.mjs';
test('a wallet stays exact to the kobo over many small movements', () => {
  const d = { ledger: [] }; for (let i = 0; i < 100; i++) credit(d, 'u1', 'topup', 0.1, null, 't', i);
  assert.equal(walletOf(d, 'u1').balance, 10, 'a hundred 10-kobo credits make exactly ₦10');
  debit(d, 'u1', 0.3, null, 'd', 200); assert.equal(walletOf(d, 'u1').balance, 9.7);
  assert.deepEqual(check(d), [], 'ledger sum equals the balance to the kobo');
});

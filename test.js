/* Run with: node test.js */
'use strict';
const assert = require('assert');
const L = require('./logic.js');
let n = 0;
function test(name, fn) { fn(); n++; console.log('ok  ' + name); }
const idx = id => L.REQUESTS.findIndex(r => r.id === id);
const wake = (...ids) => L.REQUESTS.map(r => ids.includes(r.id) ? 'wake' : 'run');

// Every legal set of answers: no wake-up, one, or two.
const plans = [];
for (let b = 0; b < 256; b++) {
  const c = L.REQUESTS.map((_, i) => b & (1 << i) ? 'wake' : 'run');
  if (L.validChoices(c)) plans.push(c);
}

test('eight requests, in time order, with every text filled in', () => {
  assert.equal(L.REQUESTS.length, 8);
  const mins = L.REQUESTS.map(r => { const [h, m] = r.time.split(':').map(Number); return (h < 12 ? h + 24 : h) * 60 + m; });
  mins.slice(1).forEach((m, i) => assert(m > mins[i]));
  for (const r of L.REQUESTS)
    for (const k of ['from', 'title', 'ask', 'detail', 'why', 'ranRight', 'ranWrong', 'wokeRight', 'wokeWrong', 'kind', 'question'])
      assert(r[k] && r[k].length > 3, r.id + '.' + k);
});
test('56 different nights, each with exactly three wrong agents', () => {
  assert.equal(L.NIGHTS.length, 56);
  assert.equal(new Set(L.NIGHTS.map(String)).size, 56);
  L.NIGHTS.forEach((_, i) => assert.equal(L.REQUESTS.filter((r, j) => L.isWrong(i, j)).length, L.WRONG_PER_NIGHT));
});
test('every agent is wrong equally often, so no request is rigged', () => {
  L.REQUESTS.forEach((_, j) => assert.equal(L.NIGHTS.filter(x => x.includes(j)).length, 21));
});
test('a third wake-up is refused, and the night ends after eight', () => {
  let s = L.start(0);
  s = L.choose(s, 'wake'); s = L.choose(s, 'wake');
  assert.equal(L.wakesLeft(s), 0);
  assert.equal(L.canChoose(s, 'wake'), false);
  assert.throws(() => L.choose(s, 'wake'));
  while (!L.isOver(s)) s = L.choose(s, 'run');
  assert.equal(s.choices.length, 8);
  assert.throws(() => L.choose(s, 'run'));
});
test('choosing does not change the earlier state', () => {
  const s = L.start(3); L.choose(s, 'run'); assert.equal(s.choices.length, 0);
});
test('outcomes follow the four rules of the model', () => {
  const u = { undoable: true }, p = { undoable: false };
  assert.equal(L.outcome(u, 'run', false), 'fine');
  assert.equal(L.outcome(p, 'run', false), 'fine');
  assert.equal(L.outcome(u, 'run', true), 'repaired');
  assert.equal(L.outcome(p, 'run', true), 'permanent');
  assert.equal(L.outcome(p, 'wake', true), 'caught');
  assert.equal(L.outcome(p, 'wake', false), 'approved');
  assert.equal(L.outcome(p, 'wait', true), 'waited');
});
test('for all 56 nights and all 37 sets of answers, the three mistakes add up', () => {
  assert.equal(plans.length, 37);
  for (const c of plans) for (let i = 0; i < 56; i++) {
    const m = L.morning(i, c);
    assert.equal(m.caught + m.repaired + m.permanent, 3);
    m.rows.forEach(r => assert(r.text));
  }
});
test('the rule reads only two facts: public, or hard to undo', () => {
  assert.equal(L.ruleAction({ undoable: true, outside: false }), 'run');
  assert.equal(L.ruleAction({ undoable: false, outside: false }), 'wait');
  assert.equal(L.ruleAction({ undoable: true, outside: true }), 'wait');
  assert.deepEqual(L.REQUESTS.filter(r => L.ruleAction(r) === 'run').map(r => r.id), ['servers', 'laptop', 'shop']);
});
test('everything that waits has a price, so the rule is not shown as free', () => {
  L.REQUESTS.forEach(r => assert.equal(L.ruleAction(r) === 'wait', !!r.waiting, r.id));
});
test('with the rule, no night ends with a mistake nobody can undo', () => {
  assert.equal(L.badNights(L.ruleActions()), 0);
});
test('bad nights match the count done by hand', () => {
  assert.equal(L.badNights(wake()), 55);                       // only the three undoable ones wrong
  assert.equal(L.badNights(wake('servers', 'shop')), 55);
  assert.equal(L.badNights(wake('payroll')), 56 - 4);          // C(4,3)
  assert.equal(L.badNights(wake('payroll', 'refund')), 56 - 10); // C(5,3)
  assert.equal(L.fewestBadNights(), 46);
  assert.equal(Math.min(...plans.map(L.badNights)), 46);
});
test('several pairs are equally good, so there is no single right answer', () => {
  assert.equal(plans.filter(c => L.badNights(c) === 46).length, 10);
});
test('the policy is one sentence made from the answers', () => {
  for (const c of plans) {
    const p = L.policy(c);
    assert.equal(p.split('.').length, 2);
    L.REQUESTS.forEach((r, i) => assert.equal(p.includes(r.kind), c[i] === 'wake'));
  }
  assert(/nothing is worth waking me for\.$/.test(L.policy(wake())));
});
test('comparing finds exactly the differences, from both sides', () => {
  const a = wake('payroll', 'refund'), b = wake('payroll', 'laptop');
  const ab = L.compare(a, b), ba = L.compare(b, a);
  assert.deepEqual(ab.differ.map(d => d.request.id), ['laptop', 'refund']);
  assert.deepEqual(ab.differ.map(d => d.mine), ba.differ.map(d => d.theirs));
  assert.deepEqual(ab.bothWoke.map(d => d.index), [idx('payroll')]);
  assert.equal(ab.differ.length + ab.bothWoke.length + ab.bothRan.length, 8);
  assert.deepEqual(L.sharedRisks(ab).map(d => d.request.id), ['files', 'post', 'discount']);
  assert.equal(L.compare(a, a).differ.length, 0);
});
test('links survive the trip, with one or two sets of answers', () => {
  for (let i = 0; i < 56; i++) for (const c of plans) {
    assert.deepEqual(L.decode(L.encode(i, c)), { night: i, first: c, second: null });
    assert.deepEqual(L.decode(L.encode(i, c, plans[i % 37])), { night: i, first: c, second: plans[i % 37] });
  }
});
test('damaged or foreign links are refused', () => {
  ['', 'x', '000000', 'ffffff', '<script>', null, undefined, 'abc'].forEach(t => assert.equal(L.decode(t), null, String(t)));
  const good = L.encode(7, wake('files', 'post'));
  assert.equal(L.decode(good.slice(0, -1)), null);
  for (let k = 0; k < good.length; k++) {
    const bad = good.slice(0, k) + (parseInt(good[k], 16) ^ 1).toString(16) + good.slice(k + 1);
    const d = L.decode(bad);
    if (d) assert(L.validChoices(d.first)); // never an impossible night
  }
  assert.throws(() => L.encode(7, L.REQUESTS.map(() => 'wake')));
  assert.throws(() => L.encode(99, wake()));
});
console.log('\n' + n + ' tests passed');

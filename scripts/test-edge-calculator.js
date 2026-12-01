#!/usr/bin/env node
'use strict';
var path = require('path');
var edge = require(path.join(__dirname, '..', 'js', 'edge-calculator.js'));
var failed = 0;

function assert(name, cond, detail) {
  if (cond) {
    console.log('  ok  ' + name);
  } else {
    failed += 1;
    console.log('  FAIL  ' + name + (detail ? ' — ' + detail : ''));
  }
}

function almost(a, b, eps) {
  eps = eps == null ? 1e-9 : eps;
  return Math.abs(a - b) <= eps;
}

console.log('americanToDecimal');
assert('+150 → 2.5', almost(edge.americanToDecimal(150).decimal, 2.5));
assert('-200 → 1.5', almost(edge.americanToDecimal(-200).decimal, 1.5));
assert('-110 → 21/11', almost(edge.americanToDecimal(-110).decimal, 21 / 11));
assert('zero rejected', !!edge.americanToDecimal(0).error);

console.log('costForOneDollarPayout');
assert('48¢ → 0.48', almost(edge.costForOneDollarPayout(48, 'cents').cost, 0.48));
assert('decimal 2.5 → 0.4', almost(edge.costForOneDollarPayout(2.5, 'decimal').cost, 0.4));
assert('american +150 → 0.4', almost(edge.costForOneDollarPayout(150, 'american').cost, 0.4));
assert('0¢ rejected', !!edge.costForOneDollarPayout(0, 'cents').error);
assert('100¢ rejected', !!edge.costForOneDollarPayout(100, 'cents').error);
assert('decimal 1 rejected', !!edge.costForOneDollarPayout(1, 'decimal').error);

console.log('worked example: 48¢ / 50¢, 1% fees, $100, 14 days');
var ex = edge.calculate({
  format: 'cents', priceA: 48, priceB: 50,
  feeType: 'percent', feeA: 1, feeB: 1,
  stake: 100, days: 14
});
assert('ok', ex.ok);
assert('cost before fees = 0.98', almost(ex.costBeforeFees, 0.98));
assert('fees = 0.0098', almost(ex.fees, 0.0098));
assert('total cost = 0.9898', almost(ex.totalCost, 0.9898));
assert('gross edge ≈ 2.040816%', almost(ex.grossEdge, 0.02 / 0.98));
assert('net edge ≈ 1.030511%', almost(ex.netEdge, 0.0102 / 0.9898));
assert('profit on $100 ≈ $1.0305', almost(ex.profitOnStake, 100 * (0.0102 / 0.9898)));
assert('annualized = net × 365/14', almost(ex.annualized, ex.netEdge * (365 / 14)));
assert('has net edge', ex.hasNetEdge === true);
assert('liquidity warning present', ex.warnings.some(function (w) { return w.id === 'liquidity'; }));
assert('equivalence warning present', ex.warnings.some(function (w) { return w.id === 'equivalence'; }));
assert('capital lock warning present', ex.warnings.some(function (w) { return w.id === 'capital_lock'; }));

console.log('fees erase a thin gross edge');
var erased = edge.calculate({
  format: 'cents', priceA: 49.6, priceB: 50,
  feeType: 'percent', feeA: 2, feeB: 2,
  stake: 100, days: 7
});
assert('gross edge positive', erased.hasGrossEdge === true);
assert('net edge gone', erased.hasNetEdge === false);
assert('fees_erase warning', erased.warnings.some(function (w) { return w.id === 'fees_erase' && w.level === 'block'; }));

console.log('classic -110 / -110 has no edge');
var juice = edge.calculate({
  format: 'american', priceA: -110, priceB: -110,
  feeType: 'percent', feeA: 0, feeB: 0,
  stake: 220, days: 3
});
assert('no gross edge', juice.hasGrossEdge === false);
assert('no_edge warning', juice.warnings.some(function (w) { return w.id === 'no_edge'; }));

console.log('plus odds two-way has an edge, equalized payouts');
var plus = edge.calculate({
  format: 'american', priceA: 110, priceB: 110,
  feeType: 'percent', feeA: 0, feeB: 0,
  stake: 100, days: 7
});
/* cost each side = 100/210 */
assert('each side 100/210', almost(plus.costA, 100 / 210) && almost(plus.costB, 100 / 210));
assert('net edge positive', plus.hasNetEdge === true);
assert('stakes split evenly', almost(plus.stakeA, 50) && almost(plus.stakeB, 50));

console.log('long lock-up flag at 180 days');
var locked = edge.calculate({
  format: 'cents', priceA: 48, priceB: 50,
  feeType: 'percent', feeA: 0, feeB: 0,
  stake: 100, days: 180, politicalOrMismatched: true
});
assert('capital_lock is block', locked.warnings.some(function (w) { return w.id === 'capital_lock' && w.level === 'block'; }));
assert('equivalence elevated', locked.warnings.some(function (w) { return w.id === 'equivalence' && w.level === 'block'; }));

console.log('validation');
var bad = edge.calculate({ format: 'cents', priceA: '', priceB: 50, feeType: 'percent', stake: 0, days: -1 });
assert('rejects empty / zero / negative', bad.ok === false && bad.errors.length >= 2);

console.log('flat fees');
var flat = edge.calculate({
  format: 'cents', priceA: 48, priceB: 50,
  feeType: 'flat', feeA: 0.01, feeB: 0.01,
  stake: 100, days: 10
});
assert('flat total cost 1.00', almost(flat.totalCost, 1));
assert('flat net edge 0', almost(flat.netEdge, 0));

if (failed) {
  console.log('\n' + failed + ' failed');
  process.exit(1);
}
console.log('\nall tests passed');

#!/usr/bin/env node
'use strict';
var fs = require('fs');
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

function displayAs(text, from, to) {
  var parsed = edge.priceToDecimal(text, from);
  if (parsed.error) return { error: parsed.error };
  var out = edge.decimalToFormat(parsed.decimal, to);
  if (out.error) return out;
  return { text: edge.formatPrice(out.value, to), decimal: parsed.decimal, value: out.value };
}

console.log('americanToDecimal');
assert('+150 → 2.5', almost(edge.americanToDecimal(150).decimal, 2.5));
assert('-200 → 1.5', almost(edge.americanToDecimal(-200).decimal, 1.5));
assert('-110 → 21/11', almost(edge.americanToDecimal(-110).decimal, 21 / 11));
assert('+100 and -100 are even money', almost(edge.americanToDecimal(100).decimal, 2) && almost(edge.americanToDecimal(-100).decimal, 2));
assert('zero rejected', !!edge.americanToDecimal(0).error);
assert('+50 rejected', !!edge.americanToDecimal(50).error && /between -100 and \+100/.test(edge.americanToDecimal(50).error));
assert('-50 rejected', !!edge.americanToDecimal(-50).error);
assert('+99 and -99 rejected', !!edge.americanToDecimal(99).error && !!edge.americanToDecimal(-99).error);

console.log('costForOneDollarPayout');
assert('48¢ → 0.48', almost(edge.costForOneDollarPayout(48, 'cents').cost, 0.48));
assert('decimal 2.5 → 0.4', almost(edge.costForOneDollarPayout(2.5, 'decimal').cost, 0.4));
assert('american +150 → 0.4', almost(edge.costForOneDollarPayout(150, 'american').cost, 0.4));
assert('0¢ rejected', !!edge.costForOneDollarPayout(0, 'cents').error);
assert('100¢ rejected', !!edge.costForOneDollarPayout(100, 'cents').error);
assert('decimal 1 rejected', !!edge.costForOneDollarPayout(1, 'decimal').error);

console.log('reference display: 48¢ / 50¢ ⇔ decimal 2.083333333 / 2 ⇔ American +108.333333333 / +100');
assert('48¢ displays as decimal 2.083333333', displayAs('48', 'cents', 'decimal').text === '2.083333333');
assert('48¢ displays as American +108.333333333', displayAs('48', 'cents', 'american').text === '+108.333333333');
assert('50¢ displays as decimal 2', displayAs('50', 'cents', 'decimal').text === '2');
assert('50¢ displays as American +100', displayAs('50', 'cents', 'american').text === '+100');
assert('decimal 2.083333333 displays as 48¢', displayAs('2.083333333', 'decimal', 'cents').text === '48');
assert('American +108.333333333 displays as 48¢', displayAs('+108.333333333', 'american', 'cents').text === '48');
assert('American +108.333333333 displays as decimal 2.083333333', displayAs('+108.333333333', 'american', 'decimal').text === '2.083333333');
assert('decimal 2 displays as 50¢ and +100', displayAs('2', 'decimal', 'cents').text === '50' && displayAs('2', 'decimal', 'american').text === '+100');
assert('+100 displays as decimal 2 and 50¢', displayAs('+100', 'american', 'decimal').text === '2' && displayAs('+100', 'american', 'cents').text === '50');
assert('-100 displays as decimal 2', displayAs('-100', 'american', 'decimal').text === '2');

console.log('full-precision round-trips across all six directions');
console.log('  (the form keeps this exact decimal; the visible text is rounded only when drawn)');
var formats = ['cents', 'decimal', 'american'];
var exactSamples = [48, 50, 60, 40, 33.3, 0.5, 99.5, 25.125].map(function (cents) {
  return edge.centsToDecimal(cents).decimal;
}).concat([2, 2.5, 1 + 100 / 110, 1.5, 3]);
exactSamples.forEach(function (decimal) {
  formats.forEach(function (mid) {
    var midValue = edge.decimalToFormat(decimal, mid).value;
    var midDecimal = edge.priceToDecimal(midValue, mid).decimal;
    formats.forEach(function (to) {
      var via = edge.decimalToFormat(midDecimal, to).value;
      var direct = edge.decimalToFormat(decimal, to).value;
      assert('decimal ' + decimal + ' via ' + mid + ' → ' + to, almost(via, direct, 1e-6), via + ' vs ' + direct);
    });
  });
});
console.log('form-style switch keeps one exact decimal and redraws each format from it');
[48, 50].forEach(function (cents) {
  var exact = edge.centsToDecimal(cents).decimal;
  formats.forEach(function (fmt) {
    var redraw = edge.formatPrice(edge.decimalToFormat(exact, fmt).value, fmt);
    var again = edge.formatPrice(edge.decimalToFormat(exact, fmt).value, fmt);
    assert(cents + '¢ redraw ' + fmt + ' is stable (' + redraw + ')', redraw === again && redraw.length > 0);
  });
});
assert('even-money -100 canonicalizes to +100', displayAs('-100', 'american', 'american').text === '+100');

console.log('internal round-trips keep the decimal (no display rounding)');
[48, 50, 40, 60, 33.3, 0.5, 99.5, 1, 25.125].forEach(function (cents) {
  var dec = edge.centsToDecimal(cents).decimal;
  var am = edge.decimalToAmerican(dec).american;
  var backDec = edge.americanToDecimal(am).decimal;
  var backCents = edge.decimalToCents(backDec).cents;
  assert(cents + '¢ internal round-trip', almost(backDec, dec, 1e-9) && almost(backCents, cents, 1e-6), 'got ' + backCents);
});

/* Closed form, written out here and not taken from the library's return values.
   costA = 48/100, costB = 50/100
   percent fee on a side = that side's cost × rate
   package cost = costA + costB + feeA + feeB
   profit on stake = stake × (1 − package cost) / package cost
   1% on each side: package = 0.98 × 1.01 = 0.9898
   profit = 100 × 0.0102 / 0.9898 */
function closedPercent(costA, costB, pctA, pctB, stake) {
  var feeA = costA * (pctA / 100);
  var feeB = costB * (pctB / 100);
  var total = costA + costB + feeA + feeB;
  return { feeA: feeA, feeB: feeB, total: total, profit: stake * (1 - total) / total };
}
function closedFlat(costA, costB, flatA, flatB, stake) {
  var total = costA + costB + flatA + flatB;
  return { total: total, profit: stake * (1 - total) / total };
}

console.log('worked example: 48¢ / 50¢, 1% fees, $100, 14 days');
var ex = edge.calculate({
  format: 'cents', priceA: 48, priceB: 50,
  feeType: 'percent', feeA: 1, feeB: 1,
  stake: 100, days: 14
});
var closed = closedPercent(48 / 100, 50 / 100, 1, 1, 100);
console.log('  independent: package cost = (0.48 + 0.50) × 1.01 = ' + closed.total);
console.log('  independent: profit on $100 = 100 × (1 − ' + closed.total + ') / ' + closed.total + ' = ' + closed.profit);
console.log('  library profitOnStake = ' + ex.profitOnStake + '  displayed ' + edge.formatUsd(ex.profitOnStake));
assert('ok', ex.ok);
assert('cost before fees = 0.98', almost(ex.costBeforeFees, 0.98));
assert('fees = 0.0098', almost(ex.fees, 0.0098));
assert('total cost = 0.9898', almost(ex.totalCost, 0.9898));
assert('library matches closed form', almost(ex.totalCost, closed.total) && almost(ex.profitOnStake, closed.profit));
assert('gross edge ≈ 2.040816%', almost(ex.grossEdge, 0.02 / 0.98));
assert('net edge ≈ 1.030511%', almost(ex.netEdge, 0.0102 / 0.9898));
assert('profit on $100 ≈ $1.0305', almost(ex.profitOnStake, 100 * (0.0102 / 0.9898)));
assert('displayed profit is $1.03', edge.formatUsd(ex.profitOnStake) === '$1.03');
assert('annualized = net × 365/14', almost(ex.annualized, ex.netEdge * (365 / 14)));
assert('has net edge', ex.hasNetEdge === true);
assert('liquidity warning present', ex.warnings.some(function (w) { return w.id === 'liquidity'; }));
assert('equivalence warning present', ex.warnings.some(function (w) { return w.id === 'equivalence'; }));
assert('capital lock warning present', ex.warnings.some(function (w) { return w.id === 'capital_lock'; }));
var shown = edge.warningsForDisplay(ex.warnings);
assert('reference case has no raised warning card', shown.cards.length === 0, JSON.stringify(shown.cards.map(function (w) { return w.id; })));
assert('standing note names the four always-on checks',
  /A quote is not a fill/.test(edge.standingNote(ex.warnings)) &&
  /true opposites/.test(edge.standingNote(ex.warnings)) &&
  /Capital is locked/.test(edge.standingNote(ex.warnings)) &&
  /math check/.test(edge.standingNote(ex.warnings)));

console.log('same economic result from decimal and American, full precision and the reference display strings');
var decA = edge.decimalToFormat(edge.centsToDecimal(48).decimal, 'decimal').value;
var decB = edge.decimalToFormat(edge.centsToDecimal(50).decimal, 'decimal').value;
var amA = edge.decimalToFormat(edge.centsToDecimal(48).decimal, 'american').value;
var amB = edge.decimalToFormat(edge.centsToDecimal(50).decimal, 'american').value;
var fromDecimal = edge.calculate({ format: 'decimal', priceA: decA, priceB: decB, feeType: 'percent', feeA: 1, feeB: 1, stake: 100, days: 14 });
var fromAmerican = edge.calculate({ format: 'american', priceA: amA, priceB: amB, feeType: 'percent', feeA: 1, feeB: 1, stake: 100, days: 14 });
var fromDecimalText = edge.calculate({ format: 'decimal', priceA: '2.083333333', priceB: '2', feeType: 'percent', feeA: 1, feeB: 1, stake: 100, days: 14 });
var fromAmericanText = edge.calculate({ format: 'american', priceA: '+108.333333333', priceB: '+100', feeType: 'percent', feeA: 1, feeB: 1, stake: 100, days: 14 });
console.log('  full-precision decimal profit ' + fromDecimal.profitOnStake + ' → ' + edge.formatUsd(fromDecimal.profitOnStake));
console.log('  full-precision American profit ' + fromAmerican.profitOnStake + ' → ' + edge.formatUsd(fromAmerican.profitOnStake));
console.log('  typed decimal 2.083333333 / 2 profit ' + fromDecimalText.profitOnStake + ' → ' + edge.formatUsd(fromDecimalText.profitOnStake));
console.log('  typed American +108.333333333 / +100 profit ' + fromAmericanText.profitOnStake + ' → ' + edge.formatUsd(fromAmericanText.profitOnStake));
assert('full-precision decimal matches cents', almost(fromDecimal.profitOnStake, ex.profitOnStake, 1e-9));
assert('full-precision American matches cents', almost(fromAmerican.profitOnStake, ex.profitOnStake, 1e-9));
assert('typed decimal displays $1.03', fromDecimalText.ok && edge.formatUsd(fromDecimalText.profitOnStake) === '$1.03');
assert('typed American displays $1.03', fromAmericanText.ok && edge.formatUsd(fromAmericanText.profitOnStake) === '$1.03');
assert('typed forms stay within a tenth of a cent of the closed form',
  almost(fromDecimalText.profitOnStake, closed.profit, 0.001) && almost(fromAmericanText.profitOnStake, closed.profit, 0.001));

console.log('different percent fees per side');
var uneven = edge.calculate({
  format: 'cents', priceA: 48, priceB: 50,
  feeType: 'percent', feeA: 1, feeB: 2,
  stake: 100, days: 14
});
var unevenClosed = closedPercent(0.48, 0.50, 1, 2, 100);
console.log('  independent 1% / 2%: fees ' + unevenClosed.feeA + ' + ' + unevenClosed.feeB + ', package ' + unevenClosed.total + ', profit ' + unevenClosed.profit);
assert('uneven fees match closed form', uneven.ok && almost(uneven.feeA, unevenClosed.feeA) && almost(uneven.feeB, unevenClosed.feeB) && almost(uneven.profitOnStake, unevenClosed.profit));
assert('1% and 2% are not the same fee', !almost(uneven.feeA, uneven.feeB, 1e-6));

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
assert('each side 100/210', almost(plus.costA, 100 / 210) && almost(plus.costB, 100 / 210));
assert('net edge positive', plus.hasNetEdge === true);
assert('stakes split evenly', almost(plus.stakeA, 50) && almost(plus.stakeB, 50));

console.log('flat fees');
var flat = edge.calculate({
  format: 'cents', priceA: 48, priceB: 50,
  feeType: 'flat', feeA: 0.01, feeB: 0.01,
  stake: 100, days: 10
});
assert('flat total cost 1.00', almost(flat.totalCost, 1));
assert('flat net edge 0', almost(flat.netEdge, 0));
var flatEdge = edge.calculate({
  format: 'cents', priceA: 48, priceB: 50,
  feeType: 'flat', feeA: 0.005, feeB: 0.002,
  stake: 100, days: 10
});
var flatClosed = closedFlat(0.48, 0.50, 0.005, 0.002, 100);
console.log('  independent flat 0.005 / 0.002: package ' + flatClosed.total + ', profit ' + flatClosed.profit);
assert('unequal flat fees match closed form', flatEdge.ok && almost(flatEdge.totalCost, flatClosed.total) && almost(flatEdge.profitOnStake, flatClosed.profit));
assert('unequal flat fees still have a net edge', flatEdge.hasNetEdge === true);
var flatFromAmerican = edge.calculate({
  format: 'american', priceA: '+108.333333333', priceB: '+100',
  feeType: 'flat', feeA: '0.005', feeB: '0.002',
  stake: 100, days: 10
});
assert('same flat result from American display strings, within $0.001',
  flatFromAmerican.ok && almost(flatFromAmerican.profitOnStake, flatClosed.profit, 0.001));

console.log('long lock-up flag at 180 days');
var locked = edge.calculate({
  format: 'cents', priceA: 48, priceB: 50,
  feeType: 'percent', feeA: 0, feeB: 0,
  stake: 100, days: 180, politicalOrMismatched: true
});
assert('capital_lock is block', locked.warnings.some(function (w) { return w.id === 'capital_lock' && w.level === 'block'; }));
assert('equivalence elevated', locked.warnings.some(function (w) { return w.id === 'equivalence' && w.level === 'block'; }));
assert('raised lock is a card, not only the standing line', edge.warningsForDisplay(locked.warnings).cards.some(function (w) { return w.id === 'capital_lock'; }));

console.log('validation');
var bad = edge.calculate({ format: 'cents', priceA: '', priceB: 50, feeType: 'percent', stake: 0, days: -1 });
assert('rejects empty / zero / negative', bad.ok === false && bad.errors.length >= 2);
function rejects(name, input, pattern) {
  var r = edge.calculate(Object.assign({ feeType: 'percent', feeA: 0, feeB: 0, stake: 100, days: 7 }, input));
  assert(name, r.ok === false && (!pattern || r.errors.some(function (e) { return pattern.test(e); })), r.ok ? 'unexpectedly ok' : r.errors.join(' | '));
}
rejects('cents 0', { format: 'cents', priceA: 0, priceB: 50 }, /between 0 and 100/);
rejects('cents 100', { format: 'cents', priceA: 100, priceB: 50 }, /between 0 and 100/);
rejects('cents 100.01', { format: 'cents', priceA: '100.01', priceB: '50' }, /between 0 and 100/);
rejects('cents negative', { format: 'cents', priceA: -5, priceB: 50 }, /between 0 and 100/);
rejects('cents empty', { format: 'cents', priceA: '', priceB: '50' }, /Enter a price/);
rejects('cents blank', { format: 'cents', priceA: '   ', priceB: '50' }, /Enter a price/);
rejects('cents non-numeric', { format: 'cents', priceA: 'abc', priceB: '50' }, /numeric/);
rejects('cents with a cent sign', { format: 'cents', priceA: '48¢', priceB: '50' }, /numeric/);
rejects('decimal 1', { format: 'decimal', priceA: 1, priceB: 2 }, /greater than 1/);
rejects('decimal 0', { format: 'decimal', priceA: 0, priceB: 2 }, /greater than 1/);
rejects('decimal negative', { format: 'decimal', priceA: -2, priceB: 2 }, /greater than 1/);
rejects('decimal empty', { format: 'decimal', priceA: '', priceB: '2' }, /Enter a price/);
rejects('decimal non-numeric', { format: 'decimal', priceA: 'two', priceB: '2' }, /numeric/);
rejects('american 0', { format: 'american', priceA: 0, priceB: 100 }, /cannot be zero/);
rejects('american +50', { format: 'american', priceA: '+50', priceB: '+100' }, /between -100 and \+100/);
rejects('american -50', { format: 'american', priceA: -50, priceB: -110 }, /between -100 and \+100/);
rejects('american +99.9', { format: 'american', priceA: '99.9', priceB: '+150' }, /between -100 and \+100/);
rejects('american empty', { format: 'american', priceA: '', priceB: '+100' }, /Enter a price/);
rejects('american non-numeric', { format: 'american', priceA: 'plus', priceB: '+100' }, /numeric/);
rejects('negative percent fee', { format: 'cents', priceA: 48, priceB: 50, feeA: -1 }, /cannot be negative/);
rejects('negative flat fee', { format: 'cents', priceA: 48, priceB: 50, feeType: 'flat', feeA: -0.01 }, /cannot be negative/);
rejects('non-numeric fee', { format: 'cents', priceA: 48, priceB: 50, feeA: '1%' }, /numeric fee/);
assert('american +100 is accepted', edge.calculate({ format: 'american', priceA: '+100', priceB: '-110', feeType: 'percent', feeA: 0, feeB: 0, stake: 100, days: 3 }).ok);
assert('american -100 is accepted', edge.calculate({ format: 'american', priceA: '-100', priceB: '+150', feeType: 'percent', feeA: 0, feeB: 0, stake: 100, days: 3 }).ok);

var page = fs.readFileSync(path.join(__dirname, '..', 'edge-calculator', 'index.html'), 'utf8');
assert('page shows the three-way equivalent line', page.includes('id="equivReadout"'));
assert('page keeps one standing disclaimer', page.includes('Before you treat a gap as an edge') && page.includes('Liquidity.') && page.includes('Equivalence.') && page.includes('Fees.') && page.includes('Capital lock.'));
assert('page no longer repeats four always-on warning cards', page.indexOf('Thin liquidity') === -1);

if (failed) {
  console.log('\n' + failed + ' failed');
  process.exit(1);
}
console.log('\nall tests passed');

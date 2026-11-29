/* Monsterbet.ai real-edge calculator.
   Client-side only. No live market data. Not financial advice.
   A positive result is a math check on the prices you typed, not a
   predicted or promised return.
*/
(function (root) {
  'use strict';

  var LONG_LOCK_DAYS = 180;
  var ELEVATED_LOCK_DAYS = 90;
  var THIN_EDGE = 0.01; /* 1% net of capital */

  function isFiniteNumber(n) {
    return typeof n === 'number' && isFinite(n);
  }

  function round(n, digits) {
    if (!isFiniteNumber(n)) return n;
    var f = Math.pow(10, digits);
    return Math.round(n * f) / f;
  }

  function americanToDecimal(american) {
    if (!isFiniteNumber(american) || american === 0) {
      return { error: 'American odds cannot be zero.' };
    }
    if (american > 0) return { decimal: (american / 100) + 1 };
    return { decimal: (100 / Math.abs(american)) + 1 };
  }

  /* Capital required on one side to receive $1 of payout at settlement. */
  function costForOneDollarPayout(price, format) {
    if (!isFiniteNumber(price)) return { error: 'Enter a valid price for both sides.' };
    if (format === 'cents') {
      if (price <= 0 || price >= 100) {
        return { error: 'Contract prices in cents must be between 0 and 100, exclusive.' };
      }
      return { cost: price / 100 };
    }
    if (format === 'decimal') {
      if (price <= 1) return { error: 'Decimal odds must be greater than 1.' };
      return { cost: 1 / price };
    }
    if (format === 'american') {
      var conv = americanToDecimal(price);
      if (conv.error) return conv;
      return { cost: 1 / conv.decimal, decimal: conv.decimal };
    }
    return { error: 'Choose a price format.' };
  }

  function feeOnCost(cost, feeType, feeValue) {
    var fee = feeValue == null || feeValue === '' ? 0 : Number(feeValue);
    if (!isFiniteNumber(fee) || fee < 0) return { error: 'Fees cannot be negative.' };
    if (feeType === 'flat') return { fee: fee };
    if (feeType === 'percent') return { fee: cost * (fee / 100) };
    return { error: 'Choose a fee type.' };
  }

  /**
   * @param {object} input
   * @param {'cents'|'decimal'|'american'} input.format
   * @param {number} input.priceA
   * @param {number} input.priceB
   * @param {'percent'|'flat'} input.feeType
   * @param {number} [input.feeA]
   * @param {number} [input.feeB]
   * @param {number} input.stake            Total dollars to deploy across both sides
   * @param {number} input.days             Days until expiration / settlement
   * @param {boolean} [input.politicalOrMismatched]
   */
  function calculate(input) {
    input = input || {};
    var errors = [];
    var format = input.format;
    var a = costForOneDollarPayout(Number(input.priceA), format);
    var b = costForOneDollarPayout(Number(input.priceB), format);
    if (a.error) errors.push(a.error);
    if (b.error) errors.push(b.error);

    var stake = Number(input.stake);
    if (!isFiniteNumber(stake) || stake <= 0) errors.push('Enter a stake greater than zero.');
    var days = Number(input.days);
    if (!isFiniteNumber(days) || days <= 0) errors.push('Enter the number of days until settlement.');

    var feeA = feeOnCost(a.cost || 0, input.feeType, input.feeA);
    var feeB = feeOnCost(b.cost || 0, input.feeType, input.feeB);
    if (feeA.error) errors.push(feeA.error);
    if (feeB.error) errors.push(feeB.error);

    if (errors.length) return { ok: false, errors: unique(errors) };

    var costBeforeFees = a.cost + b.cost;
    var fees = feeA.fee + feeB.fee;
    var totalCost = costBeforeFees + fees; /* to buy both sides of a $1 payout package */
    var payout = 1;
    var grossProfit = payout - costBeforeFees;
    var netProfit = payout - totalCost;
    var grossEdge = costBeforeFees > 0 ? grossProfit / costBeforeFees : null;
    var netEdge = totalCost > 0 ? netProfit / totalCost : null;
    var packages = stake / totalCost;
    var profitOnStake = packages * netProfit;
    var annualized = days > 0 && netEdge != null ? netEdge * (365 / days) : null;

    var warnings = buildWarnings({
      format: format,
      days: days,
      grossEdge: grossEdge,
      netEdge: netEdge,
      fees: fees,
      politicalOrMismatched: !!input.politicalOrMismatched
    });

    return {
      ok: true,
      errors: [],
      format: format,
      /* Per $1 of combined payout (one complementary pair). */
      costA: a.cost,
      costB: b.cost,
      feeA: feeA.fee,
      feeB: feeB.fee,
      costBeforeFees: costBeforeFees,
      fees: fees,
      totalCost: totalCost,
      payout: payout,
      grossProfit: grossProfit,
      netProfit: netProfit,
      grossEdge: grossEdge,
      netEdge: netEdge,
      stake: stake,
      packages: packages,
      stakeA: packages * (a.cost + feeA.fee),
      stakeB: packages * (b.cost + feeB.fee),
      profitOnStake: profitOnStake,
      returnIfBothFill: stake + profitOnStake,
      days: days,
      annualized: annualized,
      hasGrossEdge: grossProfit > 0,
      hasNetEdge: netProfit > 0,
      warnings: warnings
    };
  }

  function unique(arr) {
    var out = [];
    arr.forEach(function (x) { if (out.indexOf(x) === -1) out.push(x); });
    return out;
  }

  function buildWarnings(p) {
    var list = [];

    if (p.netEdge == null || p.netEdge <= 0) {
      if (p.grossEdge != null && p.grossEdge > 0) {
        list.push({
          id: 'fees_erase',
          level: 'block',
          title: 'Fees erase the edge',
          text: 'The two prices leave a small gross edge, but after fees the total cost is at least the payout. There is no net edge at these numbers.'
        });
      } else {
        list.push({
          id: 'no_edge',
          level: 'block',
          title: 'No edge at these prices',
          text: 'Buying both sides costs at least as much as the payout, so this is not an arbitrage edge. A true two-sided edge exists only when the combined cost is below the payout after fees.'
        });
      }
    } else if (p.netEdge < THIN_EDGE) {
      list.push({
        id: 'thin_edge',
        level: 'caution',
        title: 'Thin net edge',
        text: 'The net edge is under 1% of the capital you would lock. A missed fill, a slightly worse price, or a small fee increase can wipe it out.'
      });
    }

    if (p.grossEdge != null && p.grossEdge > 0 && p.netEdge != null && p.netEdge > 0 && p.fees > 0 && p.netEdge < p.grossEdge * 0.5) {
      list.push({
        id: 'fees_cut',
        level: 'caution',
        title: 'Fees cut the edge sharply',
        text: 'Fees are not a rounding error here. Always subtract commissions, spread costs and any withdrawal or exercise fees on both sides before you trust a quoted gap.'
      });
    }

    list.push({
      id: 'liquidity',
      level: 'always',
      title: 'A quote is not a fill',
      text: 'Thin liquidity means the size sitting at these prices may be too small, or the price may move as soon as you try to complete the second side. The profit figure below assumes both sides fill at the prices you entered. If only one side fills, you are left with an ordinary open risk, not a locked edge.'
    });

    list.push({
      id: 'equivalence',
      level: p.politicalOrMismatched ? 'block' : 'always',
      title: 'The two contracts must be true opposites',
      text: p.politicalOrMismatched
        ? 'You marked this market as political or possibly mismatched. Political and long-dated contracts often resolve on wording, timing, or a source that does not match the other side. If the two contracts are not exact complements, a “both sides” purchase is not an arbitrage.'
        : 'An edge only holds if the two contracts are exact complements: same event, same rules, same resolution source, and one side must pay if the other does not. Different wording, different end dates, or different official sources create resolution risk — you can lose on both, or win on neither.'
    });

    var lockLevel = 'always';
    var lockTitle = 'Capital is locked until settlement';
    var lockText = 'Your money is tied up for the days you entered. A small net edge over a long wait is a much weaker use of capital than the same edge on a short-dated market. The annualized figure is a simple pro-rata illustration (net edge × 365 / days), not a forecast and not a compound rate of return.';
    if (p.days >= LONG_LOCK_DAYS) {
      lockLevel = 'block';
      lockTitle = 'Long lock-up — treat this as a flagged market';
      lockText = 'Settlement is ' + Math.round(p.days) + ' days away (six months or more). Even a tidy-looking edge is a long capital lock, and long-dated markets — political ones especially — also tend to carry wording and resolution risk. The annualized figure is only a simple pro-rata illustration, not a promised return.';
    } else if (p.days >= ELEVATED_LOCK_DAYS) {
      lockLevel = 'caution';
      lockTitle = 'Elevated capital lock';
      lockText = 'Settlement is about ' + Math.round(p.days) + ' days away. Re-read the net edge as a return for that whole period, not as a short-term spread. The annualized figure is a simple pro-rata illustration, not a forecast.';
    }
    list.push({ id: 'capital_lock', level: lockLevel, title: lockTitle, text: lockText });

    if (p.politicalOrMismatched && p.days < LONG_LOCK_DAYS) {
      list.push({
        id: 'political',
        level: 'caution',
        title: 'Political or mismatched market',
        text: 'Political markets are often flagged because rules, timing, and official sources can be disputed. Verify contract equivalence with extra care before treating any gap as a locked edge.'
      });
    }

    list.push({
      id: 'not_advice',
      level: 'always',
      title: 'This is a math check, not a recommendation',
      text: 'This calculator does not place bets, does not read live prices, and does not guarantee that both sides can be filled. A positive net edge is not a promise of profit.'
    });

    return list;
  }

  function formatPct(x, digits) {
    if (x == null || !isFiniteNumber(x)) return '—';
    return (x * 100).toFixed(digits == null ? 2 : digits) + '%';
  }

  function formatUsd(x, digits) {
    if (x == null || !isFiniteNumber(x)) return '—';
    var d = digits == null ? 2 : digits;
    var n = x.toFixed(d);
    return (x < 0 ? '−$' : '$') + n.replace('-', '');
  }

  var api = {
    LONG_LOCK_DAYS: LONG_LOCK_DAYS,
    ELEVATED_LOCK_DAYS: ELEVATED_LOCK_DAYS,
    THIN_EDGE: THIN_EDGE,
    americanToDecimal: americanToDecimal,
    costForOneDollarPayout: costForOneDollarPayout,
    calculate: calculate,
    formatPct: formatPct,
    formatUsd: formatUsd,
    round: round
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MonsterbetEdge = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

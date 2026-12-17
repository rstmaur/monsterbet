/* Monsterbet.ai real-edge calculator.
   Client-side only. No live market data. Not financial advice.
   A positive result is a math check on the prices you typed, not a
   predicted or promised return.

   Prices are one economic value in three notations. Internally every
   price is a decimal odd (payout per 1 unit of stake). Cents are a
   prediction-market price: cost = cents/100, decimal = 100/cents.
   American odds convert through the same decimal. Nothing is rounded
   until formatPrice / formatUsd / formatPct.
*/
(function (root) {
  'use strict';

  var LONG_LOCK_DAYS = 180;
  var ELEVATED_LOCK_DAYS = 90;
  var THIN_EDGE = 0.01; /* 1% net of capital */
  var CENTS_DISPLAY_DIGITS = 6;
  var ODDS_DISPLAY_DIGITS = 9;

  function isFiniteNumber(n) {
    return typeof n === 'number' && isFinite(n);
  }

  function round(n, digits) {
    if (!isFiniteNumber(n)) return n;
    var f = Math.pow(10, digits);
    return Math.round(n * f) / f;
  }

  function trimFixed(n, digits) {
    var s = Math.abs(n).toFixed(digits);
    if (s.indexOf('.') !== -1) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s;
  }

  /* Accept a number or a plain decimal string. '+' is allowed.
     Reject empty, blank, and anything that is not a single signed number. */
  function parseNumericText(text) {
    if (typeof text === 'number') {
      if (!isFiniteNumber(text)) return { error: 'Enter a numeric price.', nonNumeric: true };
      return { value: text };
    }
    var s = String(text == null ? '' : text).trim().replace(/\u2212/g, '-');
    if (s === '') return { error: 'Enter a price.', empty: true };
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s)) return { error: 'Enter a numeric price.', nonNumeric: true };
    var n = Number(s);
    if (!isFiniteNumber(n)) return { error: 'Enter a numeric price.', nonNumeric: true };
    return { value: n };
  }

  function americanToDecimal(american) {
    if (!isFiniteNumber(american)) return { error: 'Enter a numeric American price.' };
    if (american === 0) return { error: 'American odds cannot be zero.' };
    if (american > -100 && american < 100) {
      return { error: 'American odds between -100 and +100 are not valid.' };
    }
    if (american > 0) return { decimal: (american / 100) + 1 };
    return { decimal: (100 / Math.abs(american)) + 1 };
  }

  function decimalToAmerican(decimal) {
    if (!isFiniteNumber(decimal) || decimal <= 1) return { error: 'Decimal odds must be greater than 1.' };
    if (decimal >= 2) return { american: (decimal - 1) * 100 };
    return { american: -100 / (decimal - 1) };
  }

  function centsToDecimal(cents) {
    if (!isFiniteNumber(cents) || cents <= 0 || cents >= 100) {
      return { error: 'Contract prices in cents must be between 0 and 100, exclusive.' };
    }
    return { decimal: 100 / cents };
  }

  function decimalToCents(decimal) {
    if (!isFiniteNumber(decimal) || decimal <= 1) return { error: 'Decimal odds must be greater than 1.' };
    var cents = 100 / decimal;
    if (cents <= 0 || cents >= 100) {
      return { error: 'Contract prices in cents must be between 0 and 100, exclusive.' };
    }
    return { cents: cents };
  }

  /* Full-precision decimal odds for a price typed in any of the three formats. */
  function priceToDecimal(raw, format) {
    var parsed = parseNumericText(raw);
    if (parsed.error) return parsed;
    var n = parsed.value;
    if (format === 'cents') {
      var c = centsToDecimal(n);
      if (c.error) return c;
      return { decimal: c.decimal, value: n };
    }
    if (format === 'decimal') {
      if (n <= 1) return { error: 'Decimal odds must be greater than 1.' };
      return { decimal: n, value: n };
    }
    if (format === 'american') {
      var conv = americanToDecimal(n);
      if (conv.error) return conv;
      return { decimal: conv.decimal, value: n };
    }
    return { error: 'Choose a price format.' };
  }

  function decimalToFormat(decimal, format) {
    if (format === 'decimal') {
      if (!isFiniteNumber(decimal) || decimal <= 1) return { error: 'Decimal odds must be greater than 1.' };
      return { value: decimal };
    }
    if (format === 'cents') {
      var c = decimalToCents(decimal);
      return c.error ? c : { value: c.cents };
    }
    if (format === 'american') {
      var a = decimalToAmerican(decimal);
      return a.error ? a : { value: a.american };
    }
    return { error: 'Choose a price format.' };
  }

  /* Display only. Cents keep 6 fractional digits; decimal and American keep 9,
     which is the reference rendering of 48¢ (2.083333333 and +108.333333333).
     Trailing zeros are dropped so 2 and +100 stay exact. */
  function formatPrice(value, format) {
    if (!isFiniteNumber(value)) return '';
    var digits = format === 'cents' ? CENTS_DISPLAY_DIGITS : ODDS_DISPLAY_DIGITS;
    var body = trimFixed(value, digits);
    if (format === 'american') return (value < 0 ? '-' : '+') + body;
    return value < 0 ? '-' + body : body;
  }

  /* Capital required on one side to receive $1 of payout at settlement. */
  function costForOneDollarPayout(price, format) {
    var parsed = priceToDecimal(price, format);
    if (parsed.error) return parsed;
    if (format === 'cents') return { cost: parsed.value / 100, decimal: parsed.decimal };
    return { cost: 1 / parsed.decimal, decimal: parsed.decimal };
  }

  function feeOnCost(cost, feeType, feeValue) {
    var fee = feeValue == null || feeValue === '' ? 0 : Number(feeValue);
    if (typeof feeValue === 'string' && feeValue.trim() !== '' && !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(feeValue.trim())) {
      return { error: 'Enter a numeric fee.' };
    }
    if (!isFiniteNumber(fee) || fee < 0) return { error: 'Fees cannot be negative.' };
    if (feeType === 'flat') return { fee: fee };
    if (feeType === 'percent') return { fee: cost * (fee / 100) };
    return { error: 'Choose a fee type.' };
  }

  /**
   * @param {object} input
   * @param {'cents'|'decimal'|'american'} input.format
   * @param {number|string} input.priceA
   * @param {number|string} input.priceB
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
    var a = costForOneDollarPayout(input.priceA, format);
    var b = costForOneDollarPayout(input.priceB, format);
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
      decimalA: a.decimal,
      decimalB: b.decimal,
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

  function warningsForDisplay(warnings) {
    var cards = [];
    var standing = [];
    (warnings || []).forEach(function (w) {
      if (w.level === 'always') standing.push(w);
      else cards.push(w);
    });
    return { cards: cards, standing: standing };
  }

  function standingNote(warnings) {
    var titles = warningsForDisplay(warnings).standing.map(function (w) { return w.title; });
    if (!titles.length) return '';
    return 'On every result: ' + titles.join(' · ') + '. Details are in the note under the form. A positive number is a math check, not a promised profit.';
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
    CENTS_DISPLAY_DIGITS: CENTS_DISPLAY_DIGITS,
    ODDS_DISPLAY_DIGITS: ODDS_DISPLAY_DIGITS,
    americanToDecimal: americanToDecimal,
    decimalToAmerican: decimalToAmerican,
    centsToDecimal: centsToDecimal,
    decimalToCents: decimalToCents,
    priceToDecimal: priceToDecimal,
    decimalToFormat: decimalToFormat,
    formatPrice: formatPrice,
    parseNumericText: parseNumericText,
    costForOneDollarPayout: costForOneDollarPayout,
    calculate: calculate,
    warningsForDisplay: warningsForDisplay,
    standingNote: standingNote,
    formatPct: formatPct,
    formatUsd: formatUsd,
    round: round
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MonsterbetEdge = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

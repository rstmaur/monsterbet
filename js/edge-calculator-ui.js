/* Binds the real-edge calculator form to MonsterbetEdge.calculate(). */
(function () {
  'use strict';
  var E = window.MonsterbetEdge;
  if (!E) return;

  var form = document.getElementById('edgeForm');
  var results = document.getElementById('edgeResults');
  if (!form || !results) return;

  var formatButtons = form.querySelectorAll('[data-format]');
  var feeButtons = form.querySelectorAll('[data-fee-type]');
  var formatInput = form.querySelector('input[name="format"]');
  var feeTypeInput = form.querySelector('input[name="feeType"]');
  var priceA = form.querySelector('#priceA');
  var priceB = form.querySelector('#priceB');
  var feeA = form.querySelector('#feeA');
  var feeB = form.querySelector('#feeB');
  var feeHint = form.querySelector('#feeHint');
  var priceHint = form.querySelector('#priceHint');
  var errorBox = form.querySelector('#formError');

  function currentFormat() { return formatInput.value; }
  function currentFeeType() { return feeTypeInput.value; }

  function setSeg(buttons, attr, value) {
    buttons.forEach(function (btn) {
      var on = btn.getAttribute(attr) === value;
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function updateLabels() {
    var format = currentFormat();
    var feeType = currentFeeType();
    var priceLabel = format === 'cents'
      ? 'Price in cents (0–100)'
      : format === 'decimal'
        ? 'Decimal odds'
        : 'American odds';
    form.querySelector('label[for="priceA"]').textContent = 'Side A · ' + priceLabel;
    form.querySelector('label[for="priceB"]').textContent = 'Side B · ' + priceLabel;
    priceA.step = format === 'american' ? '1' : '0.01';
    priceB.step = priceA.step;
    priceHint.textContent = format === 'cents'
      ? 'For prediction-market contracts, enter the price of each side in cents. Example (illustration only): 48 and 50.'
      : format === 'decimal'
        ? 'Enter decimal odds for each side of a two-way market, such as 2.10 and 2.10. The calculator sizes stakes so both payouts match.'
        : 'Enter American odds for each side, such as +110 and +110, or −110 and −110. The calculator sizes stakes so both payouts match.';
    var feeLabel = feeType === 'percent' ? 'Fee (%)' : 'Flat fee ($ per $1 of payout)';
    form.querySelector('label[for="feeA"]').textContent = 'Side A · ' + feeLabel;
    form.querySelector('label[for="feeB"]').textContent = 'Side B · ' + feeLabel;
    feeHint.textContent = feeType === 'percent'
      ? 'Percent of the capital placed on that side (commission or a simple stand-in for juice you have not already baked into the price).'
      : 'Flat dollars charged on that side for every $1 of combined payout you buy. This scales with your stake.';
    setSeg(formatButtons, 'data-format', format);
    setSeg(feeButtons, 'data-fee-type', feeType);
  }

  formatButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      formatInput.value = btn.getAttribute('data-format');
      updateLabels();
      run();
    });
  });
  feeButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      feeTypeInput.value = btn.getAttribute('data-fee-type');
      updateLabels();
      run();
    });
  });

  form.addEventListener('input', run);
  form.addEventListener('change', run);
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    run();
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  function readInput() {
    return {
      format: currentFormat(),
      priceA: form.querySelector('#priceA').value,
      priceB: form.querySelector('#priceB').value,
      feeType: currentFeeType(),
      feeA: form.querySelector('#feeA').value,
      feeB: form.querySelector('#feeB').value,
      stake: form.querySelector('#stake').value,
      days: form.querySelector('#days').value,
      politicalOrMismatched: form.querySelector('#political').checked
    };
  }

  function run() {
    var result = E.calculate(readInput());
    render(result);
  }

  function render(result) {
    if (!result.ok) {
      errorBox.hidden = false;
      errorBox.textContent = result.errors.join(' ');
      results.innerHTML = '<p class="hint">Enter both prices, fees, a stake and the days until settlement to see the math.</p>';
      return;
    }
    errorBox.hidden = true;
    errorBox.textContent = '';

    var bannerClass = !result.hasNetEdge ? 'no' : (result.netEdge < E.THIN_EDGE ? 'thin' : 'yes');
    var bannerText = !result.hasNetEdge
      ? 'No net edge at these prices, after fees.'
      : (result.netEdge < E.THIN_EDGE
        ? 'A thin net edge — easy to lose to a worse fill or a fee you missed.'
        : 'There is a net edge in the math, if both sides fill at the prices you entered.');

    var warnings = result.warnings.map(function (w) {
      return '<article class="warning ' + w.level + '"><h3>' + escapeHtml(w.title) + '</h3><p>' + escapeHtml(w.text) + '</p></article>';
    }).join('');

    results.innerHTML =
      '<div class="result-banner ' + bannerClass + '">' + escapeHtml(bannerText) + '</div>' +
      '<div class="metrics">' +
        metric('Total cost', E.formatUsd(result.totalCost, 4), 'To buy both sides of a $1 payout. Before fees: ' + E.formatUsd(result.costBeforeFees, 4) + '. Fees: ' + E.formatUsd(result.fees, 4) + '.') +
        metric('Net edge after fees', E.formatPct(result.netEdge), 'Profit per dollar of capital locked, after fees, if both sides fill. This is the number to trust, not the headline gap.') +
        metric('Gross edge', E.formatPct(result.grossEdge), 'Payout minus the two prices, before fees, divided by that combined cost.') +
        metric('Profit on ' + E.formatUsd(result.stake, 0), E.formatUsd(result.profitOnStake), 'If both sides fill at these prices: you would get ' + E.formatUsd(result.returnIfBothFill) + ' back in total. Not a promised result.') +
        metric('Simple annualized return', E.formatPct(result.annualized), 'Net edge × 365 ÷ ' + result.days + ' days locked. A pro-rata illustration only — not a forecast, not compound interest, and not a recommendation.', true) +
      '</div>' +
      '<p class="split">To equalize the payouts on a ' + E.formatUsd(result.stake, 0) + ' package, the calculator would place <b>' + E.formatUsd(result.stakeA) + '</b> on side A and <b>' + E.formatUsd(result.stakeB) + '</b> on side B, including fees.</p>' +
      '<p class="formula">Formulas: gross edge = (1 − cost of both sides) ÷ cost of both sides. Net edge = (1 − total cost including fees) ÷ total cost. Annualized = net edge × 365 / days. Buying both sides of a complementary pair is sized so each side pays $1 if it wins.</p>' +
      '<div class="warnings">' + warnings + '</div>';
  }

  function metric(label, value, note, wide) {
    return '<div class="metric' + (wide ? ' wide' : '') + '"><span>' + escapeHtml(label) + '</span><b>' + escapeHtml(value) + '</b><p>' + escapeHtml(note) + '</p></div>';
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  updateLabels();
  run();
})();

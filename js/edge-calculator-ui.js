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
        ? 'A thin theoretical result after fees — easy to lose to a worse fill or a fee you missed.'
        : 'A theoretical net edge after fees, if both sides fill at the prices you entered.');

    var warnings = result.warnings.map(function (w) {
      return '<article class="warning ' + w.level + '"><h3>' + escapeHtml(w.title) + '</h3><p>' + escapeHtml(w.text) + '</p></article>';
    }).join('');

    var afterFeesNote = result.hasNetEdge
      ? ('After fees, the net edge is ' + E.formatPct(result.netEdge) + '. On a ' + E.formatUsd(result.stake, 0) + ' stake, that is ' + E.formatUsd(result.profitOnStake) + ' — you would get ' + E.formatUsd(result.returnIfBothFill) + ' back in total. This is a theoretical result, not a promised profit.')
      : ('After fees, the two sides cost at least the payout. There is no theoretical profit on a ' + E.formatUsd(result.stake, 0) + ' stake at these numbers.');

    results.innerHTML =
      '<div class="result-banner ' + bannerClass + '">' + escapeHtml(bannerText) + '</div>' +
      '<div class="metrics">' +
        metric('Total cost', E.formatUsd(result.totalCost, 4), 'To buy both sides of a $1 payout. Before fees: ' + E.formatUsd(result.costBeforeFees, 4) + '. Fees: ' + E.formatUsd(result.fees, 4) + '.') +
        metric('Theoretical result after fees', result.hasNetEdge ? E.formatUsd(result.profitOnStake) : E.formatUsd(result.profitOnStake), afterFeesNote, true) +
      '</div>' +
      '<p class="based-on">Based only on the numbers you entered. Gross edge before fees: ' + E.formatPct(result.grossEdge) + '. To equalize the payouts on a ' + E.formatUsd(result.stake, 0) + ' package, the calculator would place <b>' + E.formatUsd(result.stakeA) + '</b> on side A and <b>' + E.formatUsd(result.stakeB) + '</b> on side B, including fees.</p>' +
      '<div class="assumptions"><h3>Execution assumptions</h3><ul>' +
        '<li>Both sides fill at the prices you typed.</li>' +
        '<li>The two contracts are exact complements (same event, rules, and resolution source).</li>' +
        '<li>Fees are as entered; a one-sided fill leaves ordinary open risk, not a locked edge.</li>' +
      '</ul></div>' +
      '<details class="annualized-details"><summary>Simple annualized illustration</summary>' +
        '<div class="annualized-body"><div class="metric wide"><span>Simple annualized return</span><b>' + escapeHtml(E.formatPct(result.annualized)) + '</b>' +
        '<p>Net edge × 365 ÷ ' + result.days + ' days locked. A pro-rata illustration only — not a forecast, not compound interest, and not a recommendation. Based only on the numbers you entered.</p></div></div>' +
      '</details>' +
      '<p class="formula">Formulas: total cost = both sides + fees, for a $1 payout. Net edge = (1 − total cost) ÷ total cost. Theoretical profit on a stake = stake × net edge. Annualized = net edge × 365 / days.</p>' +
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

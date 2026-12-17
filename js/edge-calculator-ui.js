/* Binds the real-edge calculator form to MonsterbetEdge.calculate().
   Switching cents / decimal / American converts the prices. The exact
   decimal is kept on the field and used for the math until the visitor
   edits the text; the input shows the rounded display only. */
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
  var feeHint = form.querySelector('#feeHint');
  var priceHint = form.querySelector('#priceHint');
  var equivReadout = document.getElementById('equivReadout');
  var errorBox = form.querySelector('#formError');

  function currentFormat() { return formatInput.value; }
  function currentFeeType() { return feeTypeInput.value; }

  function setSeg(buttons, attr, value) {
    buttons.forEach(function (btn) {
      var on = btn.getAttribute(attr) === value;
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function exactDecimal(field) {
    if (field.dataset.exactDecimal && field.value === field.dataset.display) {
      var stored = Number(field.dataset.exactDecimal);
      if (isFinite(stored) && stored > 1) return stored;
    }
    var parsed = E.priceToDecimal(field.value, currentFormat());
    return parsed.decimal || null;
  }

  function writeField(field, decimal) {
    if (!(decimal > 1) || !isFinite(decimal)) {
      delete field.dataset.exactDecimal;
      delete field.dataset.display;
      return;
    }
    var asFormat = E.decimalToFormat(decimal, currentFormat());
    if (asFormat.error || asFormat.value == null) return;
    var text = E.formatPrice(asFormat.value, currentFormat());
    field.dataset.exactDecimal = String(decimal);
    field.dataset.display = text;
    field.value = text;
  }

  function seedField(field) {
    var parsed = E.priceToDecimal(field.value, currentFormat());
    if (!parsed.decimal) return;
    field.dataset.exactDecimal = String(parsed.decimal);
    field.dataset.display = field.value;
  }

  function valueForCalc(field) {
    var decimal = exactDecimal(field);
    if (decimal && field.dataset.exactDecimal && field.value === field.dataset.display) {
      var asFormat = E.decimalToFormat(decimal, currentFormat());
      if (asFormat.value != null) return asFormat.value;
    }
    return field.value;
  }

  function equivText(decimal) {
    if (!(decimal > 1)) return '—';
    var cents = E.decimalToFormat(decimal, 'cents');
    var dec = E.decimalToFormat(decimal, 'decimal');
    var am = E.decimalToFormat(decimal, 'american');
    if (cents.error || dec.error || am.error) return '—';
    return E.formatPrice(cents.value, 'cents') + '¢ = decimal ' +
      E.formatPrice(dec.value, 'decimal') + ' = American ' +
      E.formatPrice(am.value, 'american');
  }

  function updateEquiv() {
    if (!equivReadout) return;
    equivReadout.textContent = 'Side A: ' + equivText(exactDecimal(priceA)) +
      '. Side B: ' + equivText(exactDecimal(priceB)) + '.';
  }

  function updateLabels() {
    var format = currentFormat();
    var feeType = currentFeeType();
    var priceLabel = format === 'cents'
      ? 'Price in cents'
      : format === 'decimal'
        ? 'Decimal odds'
        : 'American odds';
    form.querySelector('label[for="priceA"]').textContent = 'Side A · ' + priceLabel;
    form.querySelector('label[for="priceB"]').textContent = 'Side B · ' + priceLabel;
    priceHint.textContent = format === 'cents'
      ? 'Prediction-market price of each side, between 0 and 100 cents (0 and 100 themselves are not valid). The illustration is 48 and 50.'
      : format === 'decimal'
        ? 'Decimal odds for each side. 48¢ is 2.083333333 and 50¢ is 2. The same prices are kept when you change format.'
        : 'American odds for each side, such as +108.333333333 and +100, or −110. Odds between −100 and +100 are not valid. +100 and −100 are even money.';
    var feeLabel = feeType === 'percent' ? 'Fee (%)' : 'Flat fee ($ per $1 of payout)';
    form.querySelector('label[for="feeA"]').textContent = 'Side A · ' + feeLabel;
    form.querySelector('label[for="feeB"]').textContent = 'Side B · ' + feeLabel;
    feeHint.textContent = feeType === 'percent'
      ? 'Percent of the capital placed on that side. The two sides can differ.'
      : 'Flat dollars charged on that side for every $1 of combined payout. The two sides can differ. This scales with your stake.';
    setSeg(formatButtons, 'data-format', format);
    setSeg(feeButtons, 'data-fee-type', feeType);
  }

  formatButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var next = btn.getAttribute('data-format');
      if (next === currentFormat()) return;
      var dA = exactDecimal(priceA);
      var dB = exactDecimal(priceB);
      if (dA === null || dB === null) {
        run();
        return;
      }
      formatInput.value = next;
      writeField(priceA, dA);
      writeField(priceB, dB);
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

  form.addEventListener('input', function (ev) {
    var t = ev.target;
    if (t === priceA || t === priceB) {
      delete t.dataset.exactDecimal;
      delete t.dataset.display;
      var parsed = E.priceToDecimal(t.value, currentFormat());
      if (parsed.decimal) {
        t.dataset.exactDecimal = String(parsed.decimal);
        t.dataset.display = t.value;
      }
    }
    run();
  });
  form.addEventListener('change', run);
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    run();
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  function readInput() {
    return {
      format: currentFormat(),
      priceA: valueForCalc(priceA),
      priceB: valueForCalc(priceB),
      feeType: currentFeeType(),
      feeA: form.querySelector('#feeA').value,
      feeB: form.querySelector('#feeB').value,
      stake: form.querySelector('#stake').value,
      days: form.querySelector('#days').value,
      politicalOrMismatched: form.querySelector('#political').checked
    };
  }

  function run() {
    updateEquiv();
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

    var display = E.warningsForDisplay(result.warnings);
    var warnings = display.cards.map(function (w) {
      return '<article class="warning ' + w.level + '"><h3>' + escapeHtml(w.title) + '</h3><p>' + escapeHtml(w.text) + '</p></article>';
    }).join('');
    var standing = E.standingNote(result.warnings);

    var afterFeesNote = result.hasNetEdge
      ? ('After fees, the net edge is ' + E.formatPct(result.netEdge) + '. On a ' + E.formatUsd(result.stake, 0) + ' stake, that is ' + E.formatUsd(result.profitOnStake) + ' — you would get ' + E.formatUsd(result.returnIfBothFill) + ' back in total. This is a theoretical result, not a promised profit.')
      : ('After fees, the two sides cost at least the payout. There is no theoretical profit on a ' + E.formatUsd(result.stake, 0) + ' stake at these numbers.');

    results.innerHTML =
      '<div class="result-banner ' + bannerClass + '">' + escapeHtml(bannerText) + '</div>' +
      '<div class="metrics">' +
        metric('Total cost', E.formatUsd(result.totalCost, 4), 'To buy both sides of a $1 payout. Before fees: ' + E.formatUsd(result.costBeforeFees, 4) + '. Fees: ' + E.formatUsd(result.fees, 4) + '.') +
        metric('Theoretical result after fees', E.formatUsd(result.profitOnStake), afterFeesNote, true) +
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
      '<p class="formula">Formulas: total cost = both sides + fees, for a $1 payout. Net edge = (1 − total cost) ÷ total cost. Theoretical profit on a stake = stake × net edge. Annualized = net edge × 365 / days. Prices convert without rounding; only the figures on screen are rounded.</p>' +
      (standing ? '<p class="hint">' + escapeHtml(standing) + '</p>' : '') +
      (warnings ? '<div class="warnings">' + warnings + '</div>' : '');
  }

  function metric(label, value, note, wide) {
    return '<div class="metric' + (wide ? ' wide' : '') + '"><span>' + escapeHtml(label) + '</span><b>' + escapeHtml(value) + '</b><p>' + escapeHtml(note) + '</p></div>';
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  seedField(priceA);
  seedField(priceB);
  updateLabels();
  run();
})();

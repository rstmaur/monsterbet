const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
const checks = [];
function assert(cond, msg) { if (!cond) throw new Error(msg); checks.push(msg); }

const calc = read('edge-calculator/index.html');
assert(calc.includes('ILLUSTRATION') && calc.includes('$0.9898'), 'calculator has the illustration with $0.9898');
assert(calc.includes('href="#edge-calculator"'), 'calculator has a skip link to the form');
assert(!/\b18\+/.test(calc), 'calculator has no 18+');
assert(calc.includes('21+'), 'calculator says 21+');

const guide = read('verify-an-edge/index.html');
assert(guide.includes('id="guideFirstName"') && guide.includes('id="guideEmail"'), 'guide page asks for first name and email');
assert(guide.includes('guide-signup.js'), 'guide page loads signup JS');
assert(/id="guideConsent"[^>]*type="checkbox"/.test(guide) && /id="guideConsent"[^>]*\schecked/.test(guide), 'guide consent checkbox exists and is checked by default (Rémi, Dec 30 2026)');
assert(guide.includes('I agree to receive MonsterBet emails and can unsubscribe at any time.'), 'guide consent text mentions MonsterBet emails and unsubscribe');
assert(!guide.includes('Leave your email'), 'guide page has no legacy email wording');
assert(guide.includes('href="/guides/how-to-verify-an-edge.pdf" download>Download the PDF again'), 'guide thank-you state links the PDF');
assert(!/no email required/i.test(guide), 'guide page no longer says no email required');
assert(guide.includes('Check the prices.'), 'guide page has the three benefits');
assert(guide.includes('guide-cover.webp') && guide.includes('guide-page-2.webp') && guide.includes('guide-page-4.webp'), 'guide page shows real page previews');
assert(!/\b18\+/.test(guide), 'guide page has no 18+');
assert(guide.includes('21+'), 'guide page says 21+');

const home = read('index.html');
assert(!home.includes('Leave your email'), 'homepage has no email wording');
const homeTools = home.slice(home.indexOf('<section class="sec" id="tools">'), home.indexOf('</section>', home.indexOf('<section class="sec" id="tools">')));
assert(homeTools.includes('class="ft-result"') && homeTools.includes('Theoretical result after fees') && homeTools.includes('$1.03') && homeTools.includes('class="ft-cover"') && homeTools.includes('How to verify an edge before you trust it'), 'homepage tool cards have readable HTML calculator and guide previews');
assert(!/no email required/i.test(home), 'homepage guide card no longer says no email required');
assert(!/\b18\+/.test(home), 'homepage has no 18+');

const cta = read('js/whop-cta.js');
for (const [name, src] of [['homepage', home], ['tool script', cta]]) {
  assert(/production\s*=\s*host\s*===\s*'monsterbet\.ai'\s*\|\|\s*host\s*===\s*'www\.monsterbet\.ai'/.test(src), name + ' limits GA4 to monsterbet.ai / www.monsterbet.ai');
  assert(/enabled\s*=\s*production\s*&&/.test(src), name + ' only enables GA4 on production');
  assert(src.includes("concat(['ad_id'])") && /linkKeys\.forEach/.test(src), name + ' appends ad_id to Whop links');
  assert(src.includes("'utm_source'") && src.includes("'utm_medium'") && src.includes("'utm_campaign'") && src.includes("'utm_content'") && src.includes("'utm_term'"), name + ' carries the five UTM params');
  assert(src.includes('G-5VBBKZWLYL') && !src.includes('G-Q0M3Q5M1GZ'), name + ' uses G-5VBBKZWLYL only');
  assert(!src.includes('qa_analytics'), name + ' has no switch that sends test traffic to real GA4');
  assert(src.includes('whop_cta_click') && src.includes("dataset.ctaBound"), name + ' fires whop_cta_click once per link');
  assert(src.includes('tool_link_click') && src.includes('dataset.toolBound'), name + ' fires tool_link_click once per link');
}
assert(cta.includes('guide_pdf_download') && cta.includes('dataset.pdfBound'), 'tool script fires guide_pdf_download once per link');
for (const file of ['index.html', 'edge-calculator/index.html', 'verify-an-edge/index.html']) {
  const html = read(file);
  assert(html.includes('a=xentraffic'), file + ' keeps a=xentraffic on Whop links');
  assert(!html.includes('G-Q0M3Q5M1GZ'), file + ' has no stray measurement ID');
}
assert(!cta.includes('G-Q0M3Q5M1GZ'), 'tool script has no stray measurement ID');
assert(home.includes('a=xentraffic') && calc.includes('a=xentraffic') && guide.includes('a=xentraffic'), 'Whop links keep a=xentraffic');

const thanksPage = read('thank-you/index.html');
const thanksJs = read('js/thank-you.js');
assert(thanksPage.includes('<html lang="en">') && thanksPage.includes('21+') && !/\b18\+/.test(thanksPage), 'thank-you page is in English and 21+');
assert(thanksPage.includes('subscription is confirmed') && thanksPage.includes('Check your email for Whop access'), 'thank-you page confirms subscription and Whop access');
assert(thanksPage.includes('/css/tools-pages.css') && thanksPage.includes('/js/thank-you.js'), 'thank-you page uses site styles and analytics');
assert(thanksPage.includes('content="noindex,follow"'), 'thank-you page is not indexed');
assert(thanksJs.includes("G-5VBBKZWLYL") && thanksJs.includes('whop_thank_you_view'), 'thank-you page fires its GA4 event');
assert(/production\s*=\s*host\s*===\s*'monsterbet\.ai'\s*\|\|\s*host\s*===\s*'www\.monsterbet\.ai'/.test(thanksJs), 'thank-you analytics run only on production');
assert(!/['"]purchase['"]|\bvalue\s*:/.test(thanksJs), 'thank-you page sends no purchase or revenue value');

const precheckout = read('js/precheckout.js');
for (const f of ['index.html', 'b/index.html', 'verify-an-edge/index.html', 'edge-calculator/index.html']) {
  const html = read(f);
  assert(html.includes('/js/precheckout.js'), f + ' includes pre-checkout email step');
  assert(html.includes('21+') && !/\b18\+/.test(html), f + ' is consistently 21+');
}
assert(precheckout.includes("GROUP = '144'") && precheckout.includes("source: 'monsterbet-checkout'"), 'pre-checkout step uses CyberImpact group 144');
assert(precheckout.includes('Skip, go to checkout') && precheckout.includes('mbpc-hp'), 'pre-checkout step is skippable and has a honeypot');
assert(!/type\s*:\s*['"]tel['"]|name\s*:\s*['"]phone['"]/.test(precheckout), 'pre-checkout step asks for no phone number');
assert(!/\b18\+/.test(precheckout), 'pre-checkout step has no 18+');

const pdf = fs.readFileSync(path.join(root, 'guides/how-to-verify-an-edge.pdf'));
assert(pdf.slice(0, 5).toString() === '%PDF-', 'PDF starts with %PDF-');
assert(pdf.length > 50000 && pdf.length < 400000, 'PDF is present and reasonably light (' + pdf.length + ' bytes)');

for (const file of ['index.html', 'b/index.html', 'edge-calculator/index.html', 'verify-an-edge/index.html', 'thank-you/index.html', 'confidentialite/index.html', 'privacy/index.html']) {
  assert(read(file).split('/js/funnel-tracking.js').length === 2, file + ' loads shared funnel tracking once');
}

for (const file of ['index.html', 'b/index.html', 'edge-calculator/index.html', 'verify-an-edge/index.html', 'thank-you/index.html', 'confidentialite/index.html', 'privacy/index.html']) {
  const footer = (read(file).match(/<footer\b[^>]*>[\s\S]*?<\/footer>/) || [''])[0];
  const target = file.startsWith('confidentialite/') ? '/confidentialite/' : '/privacy/';
  assert(footer.includes('href="' + target + '"'), file + ' footer links to privacy policy');
}
for (const file of ['confidentialite/index.html', 'privacy/index.html']) {
  const html = read(file);
  assert(!html.includes('draft-banner') && !/draft for legal review|brouillon pour revue juridique/i.test(html), file + ' has no draft banner');
  assert(!new RegExp(['À CONF' + 'IRMER', 'TO CONF' + 'IRM', 'mark-confirm'].join('|'), 'i').test(html), file + ' has no remaining placeholders');
  assert(html.includes('XenTraffic Inc.') && html.includes('1200 McGill College') && html.includes('Rémi St-Maur') && html.includes('support@xentraffic.com'), file + ' contains the operator and privacy contact');
  assert(/mbFunnel\.whenGranted/.test(html) && html.includes('G-5VBBKZWLYL'), file + ' starts GA4 only after consent');
}
console.log('ok', checks.length, 'checks');

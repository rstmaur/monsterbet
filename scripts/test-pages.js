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

const redirect = read('verify-an-edge/index.html');
const redirectScripts = [...redirect.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
assert(redirect.includes('<meta http-equiv="refresh" content="0;url=/b/">'), 'old guide URL has a meta refresh to /b/');
assert(redirect.includes('<link rel="canonical" href="https://monsterbet.ai/b/">'), 'old guide URL canonical points to /b/');
assert(/<meta name="robots" content="noindex[^"]*">/.test(redirect), 'old guide URL is not indexed');
assert(redirectScripts.length > 0 && redirect.indexOf('<script>') < redirect.indexOf('http-equiv="refresh"'), 'query-preserving redirect runs before the meta refresh');
for (const search of ['', '?utm_source=facebook&utm_campaign=a%20b&ad_id=123&fbclid=test']) {
  let destination = null;
  const link = {};
  const vm = require('vm');
  for (const script of redirectScripts) {
    vm.runInNewContext(script, {
      window: { location: { search, replace: value => { destination = value; } } },
      document: { getElementById: () => link }
    });
  }
  assert(destination === '/b/' + search && link.href === destination, 'old guide URL carries query string to /b/: ' + (search || '(none)'));
}
const removedGuideFiles = [
  'js/guide-signup.js', 'guides/how-to-verify-an-edge.pdf', 'css/guide-form.css',
  'assets/tools/guide-cover.webp', 'assets/tools/guide-mockup.webp',
  'assets/tools/guide-page-2.webp', 'assets/tools/guide-page-4.webp', 'b/assets/guide-cover.svg'
];
for (const file of removedGuideFiles) {
  assert(!fs.existsSync(path.join(root, file)), file + ' is removed with the free guide');
}
assert(!read('sitemap.xml').includes('verify-an-edge'), 'sitemap does not list the removed guide');
for (const file of ['.', 'b', 'demos', 'edge-calculator', 'thank-you', 'privacy', 'confidentialite', 'verify-an-edge']) {
  const name = file === '.' ? 'index.html' : file + '/index.html';
  const html = read(name);
  assert(!/verify-an-edge|guide-signup\.js|guide-form\.css|how-to-verify-an-edge\.pdf|id="guideForm"|free\s+(?:pdf\s+)?(?:guide|checklist)|free 8-page checklist/i.test(html), name + ' has no free guide reference');
}

const home = read('index.html');
const variantB = read('b/index.html');
const homeCheckoutLinks = [...home.matchAll(/<a\b[^>]*href="(https:\/\/whop\.com\/checkout\/[^"]+)"/g)].map(m => m[1]);
assert(!home.includes('plan_W6g9YbKpUMMMA'), 'homepage no longer uses the old checkout plan');
assert(homeCheckoutLinks.length === 7 && homeCheckoutLinks.every(h => h === 'https://whop.com/checkout/plan_zRyg7Gq4PH7X6/?a=xentraffic' && variantB.includes('href="' + h + '"')), 'homepage checkout links use the same weekly plan as /b/');
assert(!home.includes('Leave your email'), 'homepage has no email wording');
const homeTools = home.slice(home.indexOf('<section class="sec" id="tools">'), home.indexOf('</section>', home.indexOf('<section class="sec" id="tools">')));
assert(homeTools.includes('class="ft-result"') && homeTools.includes('Theoretical result after fees') && homeTools.includes('$1.03') && calc.includes('id="edgeForm"'), 'homepage calculator has a readable HTML preview');
assert(!/no email required/i.test(home), 'homepage no longer says no email required');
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
assert(!cta.includes('guide_pdf_download') && !read('b/js/variant-b.js').includes('guide_pdf_download'), 'removed guide PDF download tracking is gone');
for (const file of ['index.html', 'edge-calculator/index.html']) {
  const html = read(file);
  assert(html.includes('a=xentraffic'), file + ' keeps a=xentraffic on Whop links');
  assert(!html.includes('G-Q0M3Q5M1GZ'), file + ' has no stray measurement ID');
}
assert(!cta.includes('G-Q0M3Q5M1GZ'), 'tool script has no stray measurement ID');
assert(home.includes('a=xentraffic') && calc.includes('a=xentraffic'), 'Whop links keep a=xentraffic');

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
for (const f of ['index.html', 'b/index.html', 'edge-calculator/index.html']) {
  const html = read(f);
  assert(html.includes('/js/precheckout.js'), f + ' includes pre-checkout email step');
  assert(html.includes('21+') && !/\b18\+/.test(html), f + ' is consistently 21+');
}
assert(precheckout.includes("GROUP = '144'") && precheckout.includes("source: 'monsterbet-checkout'"), 'pre-checkout step uses CyberImpact group 144');
assert(precheckout.includes('Skip, go to checkout') && precheckout.includes('mbpc-hp'), 'pre-checkout step is skippable and has a honeypot');
assert(!/type\s*:\s*['"]tel['"]|name\s*:\s*['"]phone['"]/.test(precheckout), 'pre-checkout step asks for no phone number');
assert(!/\b18\+/.test(precheckout), 'pre-checkout step has no 18+');

for (const file of ['index.html', 'b/index.html', 'edge-calculator/index.html', 'thank-you/index.html', 'confidentialite/index.html', 'privacy/index.html', 'demos/index.html']) {
  assert(read(file).split('/js/funnel-tracking.js').length === 2, file + ' loads shared funnel tracking once');
}

for (const file of ['index.html', 'b/index.html', 'edge-calculator/index.html', 'thank-you/index.html', 'confidentialite/index.html', 'privacy/index.html', 'demos/index.html']) {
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

const demos = read('demos/index.html');
assert(demos.includes('/js/precheckout.js') && demos.includes('/js/whop-cta.js'), 'demos page includes checkout and affiliate tracking');
assert(demos.includes('Research tool only. No outcome is guaranteed. 21+.') && !/\b18\+/.test(demos), 'demos page has research and 21+ compliance line');
assert((home.match(/href="\/demos\/"/g) || []).length === 2, 'homepage navigation and teaser link to demos');
assert(read('sitemap.xml').includes('https://monsterbet.ai/demos/'), 'sitemap includes demos');
const demoGroups = [...demos.matchAll(/<section class="demo-group" id="([^"]+)"/g)].map(m => m[1]);
assert(JSON.stringify(demoGroups) === JSON.stringify(['monstergpt', 'lab', 'simulator', 'markets', 'funded', 'partners']), 'demos are grouped by product');
const demoVideos = [...demos.matchAll(/<video\b([^>]*)><source data-src="([^"]+)" type="video\/mp4">/g)];
assert(demoVideos.length === 24 && (demos.match(/<video\b/g) || []).length === 24, 'demos page has all 24 videos');
for (const [, attrs, src] of demoVideos) {
  const poster = (attrs.match(/\bposter="([^"]+)"/) || [])[1];
  assert(/\bpreload="none"/.test(attrs) && /\bmuted\b/.test(attrs) && /\bloop\b/.test(attrs) && /\bplaysinline\b/.test(attrs) && !/\bautoplay\b/.test(attrs), src + ' is muted, looping and lazy');
  for (const asset of [src, poster]) {
    assert(asset && asset.startsWith('/assets/videos/') && fs.existsSync(path.join(root, asset.slice(1))), asset + ' exists');
  }
  assert(fs.statSync(path.join(root, src.slice(1))).size <= 3000000, src + ' is at most 3 MB');
}
const demoCtas = [...demos.matchAll(/<a\b[^>]*\bdata-demo-link\b[^>]*>/g)].map(m => m[0]);
const weeklyB = read('b/index.html').match(/<a[^>]*id="mgptCta"[^>]*>/)[0];
const weeklyPrice = weeklyB.match(/data-price="([^"]+)"/)[1];
assert(read('b/index.html').includes('<section id="pricing">'), '/b/ has the pricing anchor');
assert(demoCtas.length === 28 && demoCtas.every(a => a.includes('href="/b/#pricing"') && a.includes('data-demo-product="monstergpt_weekly"') && a.includes('data-price="' + weeklyPrice + '"') && !a.includes('target=') && !a.includes(' data-product=')), 'all demos CTAs open /b/ pricing in the same tab');
assert(!/https?:\/\/(?:www\.)?whop\.com\/checkout/.test(demos), 'demos page has no direct checkout links');
const demoCards = [...demos.matchAll(/<article class="demo-card">([\s\S]*?)<\/article>/g)].map(m => m[1]);
assert(demoCards.length === 24 && demoCards.every(c => (c.match(/<a[^>]*class="btn btn-primary demo-cta"/g) || []).length === 1 && c.includes('<strong>$27/week</strong>') && c.includes('class="demo-expand"')), 'every demo card has one checkout CTA, its price and a large-player control');
assert(!/demo-toggle|demoPauseAll|Pause video|Pause all videos/.test(demos), 'demos cards have no pause controls');
assert(!/href\s*=\s*["']tel:/i.test(demos) && !demos.includes('G-Q0M3Q5M1GZ'), 'demos page has no phone links or stray measurement ID');

console.log('ok', checks.length, 'checks');

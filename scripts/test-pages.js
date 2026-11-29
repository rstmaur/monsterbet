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
assert(!guide.includes('guideEmail'), 'guide page has no email field');
assert(!guide.includes('guide-signup.js'), 'guide page does not load signup JS');
assert(!guide.includes('Leave your email'), 'guide page does not ask for email');
assert(guide.includes('/guides/how-to-verify-an-edge.pdf'), 'guide page links the PDF');
assert(guide.includes('No email required'), 'guide page states no email required');
assert(guide.includes('Check the prices.'), 'guide page has the three benefits');
assert(guide.includes('guide-cover.webp') && guide.includes('guide-page-2.webp') && guide.includes('guide-page-4.webp'), 'guide page shows real page previews');
assert(!/\b18\+/.test(guide), 'guide page has no 18+');
assert(guide.includes('21+'), 'guide page says 21+');

const home = read('index.html');
assert(!home.includes('Leave your email'), 'homepage has no email wording');
assert(home.includes('calculator-preview.webp') && home.includes('guide-mockup.webp'), 'homepage tool cards have real preview images');
assert(home.includes('no email required'), 'homepage guide card says no email required');
assert(!/\b18\+/.test(home), 'homepage has no 18+');

const pdf = fs.readFileSync(path.join(root, 'guides/how-to-verify-an-edge.pdf'));
assert(pdf.slice(0, 5).toString() === '%PDF-', 'PDF starts with %PDF-');
assert(pdf.length > 50000 && pdf.length < 400000, 'PDF is present and reasonably light (' + pdf.length + ' bytes)');

console.log('ok', checks.length, 'checks');

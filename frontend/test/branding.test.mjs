import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');
test('customer branding uses blue actions, orange promotions and the new logo', async () => {
 const css = await read('../src/index.css');
 assert.match(css, /--color-brand: #0076c8/);
 assert.match(css, /--color-accent: #ff9200/);
 assert.doesNotMatch(css, /#16865b|#26352e|#eaf4ee/);
 const ui = await read('../src/components/ui.tsx');
 assert.match(ui, /nazarabad-shop-logo\.png/);
 const html = await read('../index.html');
 assert.match(html, /nazarabad-shop-icon\.png/);
 for (const file of ['logo', 'speed', 'icon'])
  await access(new URL(`../public/branding/nazarabad-shop-${file}.png`, import.meta.url));
});

test('floating phone labels inherit the customer brand instead of hard-coded green', async () => {
 const shared = await read('../../shared/formValidation.ts');
 assert.match(shared, /color: var\(--color-brand, #0076c8\)/);
});

test('checkout removes scheduled windows and blocks final submission outside coverage', async () => {
 const checkout = await read('../src/pages/CartFlow.tsx');
 assert.doesNotMatch(checkout, /انتخاب بازه|setSlot|۱۲ تا ۱۴/);
 assert.match(checkout, /disabled=\{placing \|\| deliveryBlocked\}/);
 assert.match(checkout, /if \(deliveryBlocked\) return/);
 const app = await read('../src/App.tsx');
 assert.match(app, /const go = \(v: View\) => \{\s*window.scrollTo\(\{ top: 0, behavior: "smooth" \}\)/);
});

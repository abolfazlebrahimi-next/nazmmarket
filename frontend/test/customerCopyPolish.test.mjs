import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');

test('easy buy uses the shared illustrated empty state without onboarding copy', () => {
  const easy = read('pages/Home.tsx').split('export function EasyPage')[1];
  assert.match(easy, /<Empty/);
  assert.match(easy, /icon=\{ShoppingBasket\}/);
  assert.match(easy, /شروع خرید/);
  assert.doesNotMatch(easy, /دسترسی سریع|پس از اولین خرید/);
});

test('customer names and visible cart headings use the requested copy', () => {
  assert.match(read('pages/Account.tsx'), /c\.isGuest \? "کاربر مهمان" : "بدون نام"/);
  assert.doesNotMatch(read('pages/Account.tsx'), /سفارش ناز/);
  assert.doesNotMatch(read('App.tsx'), /<h2[^>]*>سبد خرید<\/h2>/);
  assert.doesNotMatch(read('pages/CartFlow.tsx'), /<h3[^>]*>سبد خرید<\/h3>/);
});

test('fields have natural phone hints and a single focus border', () => {
  for (const file of ['pages/Auth.tsx', 'pages/AddressFlow.tsx']) {
    assert.doesNotMatch(read(file), /placeholder="09xxxxxxxxx"/);
    assert.match(read(file), /placeholder="شماره موبایل/);
  }
  assert.match(read('index.css'), /:focus-visible:not\(input\):not\(textarea\):not\(select\)/);
  assert.match(read('index.css'), /input:focus-visible,/);
  assert.match(read('index.css'), /outline: none !important;/);
  assert.match(read('index.css'), /box-shadow: none !important;/);
});

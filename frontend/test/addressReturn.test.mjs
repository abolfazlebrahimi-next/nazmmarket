import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/pages/AddressFlow.tsx', import.meta.url), 'utf8');
test('address confirmation returns to checkout or home and clears the draft pin', () => {
  const helper = source.split('function finishAddressSelection(c: AppCtx) {')[1].split('\n}')[0];
  assert.match(helper, /c.setPickedPin\(null\)/);
  assert.match(helper, /c.setPickedLabel\(""\)/);
  assert.match(helper, /if \(c.subReturn === "checkout"\) c.openSub\(\{ name: "checkout" \}\)/);
  assert.match(helper, /else c.go\("home"\)/);
});
test('saved addresses and current location leave the address screen when covered', () => {
  assert.match(source, /if \(inDeliveryZone\(address\)\) finishAddressSelection\(c\)/);
  assert.match(source, /c.toast\("آدرس جدید ذخیره شد"\);\s*finishAddressSelection\(c\)/);
  assert.match(source, /const confirm = \(\) => \{\s*finishAddressSelection\(c\)/);
});

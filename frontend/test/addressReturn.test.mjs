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
test('center map picks are drafts and cannot save until explicit confirmation and form submit',()=>{
 const select=source.slice(source.indexOf('export function AddressSelect'),source.indexOf('export function AddressForm'));
 const pick=select.slice(select.indexOf('const pick='),select.indexOf('const remove='));
 assert.match(pick,/c.setPickedPin\(p\)/);
 assert.doesNotMatch(pick,/setAddresses|setSelectedAddressId|finishAddressSelection|openSub/);
 assert.match(select,/onPick=\{pick\}/);
 assert.match(select,/disabled=\{!c.pickedPin\|\|moving\}/);
 assert.match(select,/current===request.current&&label/);
 assert.match(source,/c.toast\("آدرس جدید ذخیره شد"\);\s*finishAddressSelection\(c\)/);
});

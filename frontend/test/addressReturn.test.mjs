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
test('GPS previews only a draft and requires explicit confirmation before saving',()=>{
 const select=source.slice(source.indexOf('export function AddressSelect'),source.indexOf('export function AddressForm'));
 const gps=select.slice(select.indexOf('const saveCurrentLocation'),select.indexOf('const confirm'));
 assert.match(gps,/pickDraft\(\{lat,lng\}\)/);
 assert.doesNotMatch(gps,/setAddresses|setSelectedAddressId|finishAddressSelection|openSub/);
 assert.match(select,/if\(c.pickedPin\)\{c.openSub\(\{name:'address-form'\}\);return;\}/);
 assert.match(select,/onPick=\{pickDraft\}/);
 assert.match(select,/onBack=\{back\}/);
 assert.match(select,/request===locationRequest.current&&label/);
 assert.match(select,/if\(request!==locationRequest.current\)return/);
 assert.match(source,/c.toast\("آدرس جدید ذخیره شد"\);\s*finishAddressSelection\(c\)/);
});

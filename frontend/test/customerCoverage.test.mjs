import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addressInServiceArea, COVERAGE_CENTER as center } from '../src/utils/customerCoverage.mjs';
function point(meters, bearing) {
  const d = meters / 6371000, b = bearing * Math.PI / 180;
  const lat = center.lat * Math.PI / 180, lng = center.lng * Math.PI / 180;
  const y = Math.asin(Math.sin(lat)*Math.cos(d)+Math.cos(lat)*Math.sin(d)*Math.cos(b));
  return {lat:y*180/Math.PI, lng:(lng+Math.atan2(Math.sin(b)*Math.sin(d)*Math.cos(lat),Math.cos(d)-Math.sin(lat)*Math.sin(y)))*180/Math.PI};
}
test('10 km coverage includes center, all directions and boundary, but not outside', () => {
  assert.equal(addressInServiceArea(center), true);
  for (const bearing of [0,45,90,135,180,225,270,315]) {
    for (const meters of [5000,9999,10000]) assert.equal(addressInServiceArea(point(meters,bearing)),true);
    assert.equal(addressInServiceArea(point(10001,bearing)),false);
  }
});
test('invalid or missing coordinates never pass, regardless of city text', () => {
  for (const address of [null, {}, {city:'نظرآباد'}, {lat:'',lng:50.604}, {lat:null,lng:50.604}, {lat:91,lng:50}, {lat:NaN,lng:50}]) assert.equal(addressInServiceArea(address),false);
  assert.equal(addressInServiceArea({lat:String(center.lat),lng:String(center.lng)}),true);
});
test('customer validation and map use the same frontend-only coverage module', () => {
  const data = readFileSync(new URL('../src/data.ts',import.meta.url),'utf8');
  const map = readFileSync(new URL('../src/components/MapPicker.tsx',import.meta.url),'utf8');
  assert.match(data,/utils\/customerCoverage.mjs/);
  assert.match(map,/L.circle/);
  assert.doesNotMatch(data+map,/shared\/serviceArea.mjs|SERVICE_POLYGON/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parsimapStyle,DEFAULT_MAP_TOKEN,parsimapErrorMessage} from '../../shared/parsimap.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('Parsimap uses a map style with the designated public map token and supports overrides',()=>{
 const url=new URL(parsimapStyle());assert.equal(url.origin,'https://api.parsimap.ir');assert.equal(url.pathname,'/styles/parsimap-streets-v11');assert.equal(url.searchParams.get('key'),DEFAULT_MAP_TOKEN);
 assert.equal(new URL(parsimapStyle(' custom token ')).searchParams.get('key'),'custom token');
});
test('customer, seller and courier maps use the vector provider; workers and errors have explicit handling',()=>{
 for(const file of ['../src/components/MapPicker.tsx','../../seller-frontend/src/StoreMap.tsx','../../seller-frontend/src/LocationMapPicker.tsx','../../courier-frontend/src/LocationMapPicker.tsx','../../courier-frontend/src/DispatchMap.tsx']){
  const s=read(file);assert.match(s,/parsimapLayer\(\)/);assert.doesNotMatch(s,/tile\.openstreetmap\.org|basemaps\.cartocdn\.com/);
 }
 for(const file of ['../src/components/parsimap.ts','../../seller-frontend/src/parsimap.ts','../../courier-frontend/src/parsimap.ts']){
  const s=read(file);assert.match(s,/maplibre-gl-leaflet/);assert.match(s,/setWorkerUrl/);assert.match(s,/csp-worker\.js\?no-inline&url/);assert.doesNotMatch(s,/import .*\?worker&url/);assert.match(s,/VITE_PMI_MAP_TOKEN/);assert.match(s,/gl.on\('error'/);assert.match(s,/if\(!failed\)handler/);assert.doesNotMatch(s,/VITE_.*SERVICE/);
 }
});

test('map failure messages classify authorization and worker errors without leaking URLs or tokens',()=>{
 assert.match(parsimapErrorMessage({error:{status:403,message:'https://example.invalid/?key=private'}}),/مجوز/);
 assert.match(parsimapErrorMessage(new Error('Cannot use import statement outside a module in worker')),/پردازش/);
 assert.match(parsimapErrorMessage(new Error('WebGL not available')),/گرافیکی/);
 for(const error of [{status:403},{message:'https://example.invalid/?key=private'}])assert.doesNotMatch(parsimapErrorMessage(error),/private|https:/);
});
test('all map renderers self-host the RTL plugin eagerly and guard duplicate registration',()=>{
 for(const file of ['../src/components/parsimap.ts','../../seller-frontend/src/parsimap.ts','../../courier-frontend/src/parsimap.ts']){
  const source=read(file);
  assert.match(source,/setRTLTextPlugin\(rtlPluginUrl,false\)/);
  assert.match(source,/getRTLTextPluginStatus\(\)==='unavailable'/);
  assert.match(source,/mapbox-gl-rtl-text\.js\?no-inline&url/);
  assert.match(source,/layer.fire\('rtlerror'/);
  assert.doesNotMatch(source,/unpkg\.com|jsdelivr/);
 }
});

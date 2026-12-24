import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('initial GPS preview zooms locally without selecting address or overriding user interaction',()=>{
 const src=read('../src/components/MapPicker.tsx');
 const gps=src.slice(src.indexOf('if(!marker&&navigator.geolocation)'),src.indexOf("tiles.on('rtlerror'"));
 assert.match(gps,/disposed\|\|interacted\|\|mRef.current/);
 assert.match(gps,/map.setView\(point,16\)/);
 assert.doesNotMatch(gps,/onPickRef.current\?\./);
 assert.doesNotMatch(src,/map.fitBounds\(coverage/);
});
test('courier uses grid only for fallback and removes it on late provider success',()=>{
 const src=read('../../courier-frontend/src/DispatchMap.tsx');
 const initial=src.slice(src.indexOf('useLayoutEffect(() =>'),src.indexOf('  useEffect(() =>'));
 assert.doesNotMatch(initial,/coordinateGrid\(\).addTo/);
 assert.match(src,/if\(fallback\)\{m.removeLayer\(fallback\);fallback=null;\}/);
 const fail=src.slice(src.indexOf('    const fail ='),src.indexOf('    const timer ='));
 assert.doesNotMatch(fail,/removeLayer\(tiles\)/);
});
test('admin exposes a dedicated wallet menu, mobile cards, and clear increase/decrease controls',()=>{
 assert.match(read('../../admin-frontend/src/AdminApp.tsx'),/\["wallets", "مدیریت کیف پول مشتریان"/);
 assert.match(read('../../admin-frontend/src/Customers.tsx'),/wallet-customer-cards/);
 const dialog=read('../../admin-frontend/src/CustomerWallet.tsx');
 assert.match(dialog,/افزایش موجودی/);assert.match(dialog,/کاهش موجودی/);assert.match(dialog,/دلیل اصلاح/);
});

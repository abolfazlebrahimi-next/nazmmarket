import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('outside town warning does not replace delivery/retry/cancel controls',()=>{
 const src=read('../../seller-frontend/src/SellerApp.tsx');
 assert.doesNotMatch(src,/addressCity !== "نظرآباد" \? \(/);
 assert.doesNotMatch(src,/به\s*سفیرهای پلتفرم پیشنهاد نمی‌شود/);
 assert.match(src,/احتمال پذیرش سفیرها کم می‌باشد/);
 const controls=src.slice(src.indexOf('<div className="dispatch-controls">'),src.indexOf('<div className="dispatch-controls">')+2200);
 assert.match(controls,/onSelfDelivery\(order\)/);assert.match(controls,/onDispatch\(order, "retry"\)/);assert.match(controls,/setRejecting\(order\)/);
});
test('courier feed and claim have no city gate; town warning uses coordinates',()=>{
 assert.doesNotMatch(read('../../backend/routes/courier.js'),/AND \(o.address_city=''/);
 assert.doesNotMatch(read('../../backend/routes/courier-trips.js'),/o.address_city !== "نظرآباد"/);
 assert.match(read('../../backend/routes/seller.js'),/outsideNazarabad: !insideNazarabad\(\{lat:r.destination_lat,lng:r.destination_lng\}\)/);
});

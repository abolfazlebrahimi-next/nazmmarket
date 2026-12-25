import test from 'node:test';
import assert from 'node:assert/strict';
import {courierLeg,validPoint} from '../../courier-frontend/src/courierLeg.mjs';
test('next leg uses store before pickup and customer after status4; distance is real straight-line estimate',()=>{
 const order={status:3,storeName:'فروشگاه',storeLat:35.96,storeLng:50.65,destinationLat:35.97,destinationLng:50.66};
 const pickup=courierLeg({lat:35.96,lng:50.65},order);assert.equal(pickup.km,0);assert.match(pickup.label,/فروشگاه/);
 const delivery=courierLeg({lat:35.96,lng:50.65},{...order,status:4});assert.equal(delivery.label,'مقصد مشتری');assert(delivery.km>1&&delivery.km<2);
 assert.equal(courierLeg({lat:null,lng:null},order).km,null);assert.equal(courierLeg({},undefined),null);assert.equal(courierLeg({},{status:4}),null);
 assert.equal(validPoint({lat:'',lng:''}),false);assert.equal(validPoint({lat:91,lng:10}),false);
});

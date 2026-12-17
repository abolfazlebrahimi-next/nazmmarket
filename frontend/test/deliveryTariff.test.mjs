import test from 'node:test';
import assert from 'node:assert/strict';
import {deliveryTariff,boundaryDistanceKm} from '../../shared/deliveryTariff.mjs';
test('old polygon plus 2km uses near pricing; farther costs more than 90k',()=>{
 assert.equal(deliveryTariff({lat:35.967,lng:50.604}).fee,50000);
 for(const p of [{lat:35.967,lng:50.63},{lat:35.967,lng:50.65},{lat:35.967,lng:50.69},{lat:35.967,lng:50.71}]){
 const d=boundaryDistanceKm(p),q=deliveryTariff(p);
 if(d<=2)assert(q.fee>=50000&&q.fee<=100000);else assert(q.fee>90000&&q.fee<=140000);
 }
 assert.equal(deliveryTariff({}),null);
});

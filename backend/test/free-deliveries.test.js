import test from 'node:test';
import assert from 'node:assert/strict';
import {freeDeliveryBalance,reserveFreeDelivery} from '../free-deliveries.js';
test('credit balance excludes cancelled orders but reserves unpaid orders',async()=>{
 const queries=[];
 const tx={get:async sql=>{queries.push(sql);return {n:sql.includes('SUM(quantity)')?5:2};}};
 assert.equal(await freeDeliveryBalance(tx,7),3);
 assert.match(queries[1],/o.status<>0/);
 assert.doesNotMatch(queries[1],/payment_status='paid'/);
});
test('credit reservation is bound to an order and customer',async()=>{
 const tx={run:async(sql,args)=>{assert.match(sql,/INSERT INTO free_delivery_uses/);assert.deepEqual(args.slice(0,2),['NM-TEST',7]);}};
 await reserveFreeDelivery(tx,7,'NM-TEST');
});

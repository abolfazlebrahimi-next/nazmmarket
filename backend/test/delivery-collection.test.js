import test from 'node:test';
import assert from 'node:assert/strict';
import {collectAtDoor,courierLedgerAmount} from '../delivery-collection.js';
test('cash delivery debits only courier commission, never credits cash twice',()=>{
 const order={fare_details:JSON.stringify({deliveryPayment:'door',collectAtDoor:100000})};
 assert.equal(collectAtDoor(order),100000);
 assert.equal(courierLedgerAmount(order,100000,5000),-5000);
 assert.equal(courierLedgerAmount(order,100000,0),0);
 assert.equal(courierLedgerAmount({},100000,5000),95000);
 assert.equal(collectAtDoor({fare_details:'broken'}),0);
});

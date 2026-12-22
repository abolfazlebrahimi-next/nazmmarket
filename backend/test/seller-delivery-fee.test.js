import test from 'node:test';
import assert from 'node:assert/strict';
import {sellerDeliveryFee} from '../seller-delivery-fee.js';
test('platform quoted fare is payable for free-shipping self-delivery',()=>{
 for(const details of [{giftedShipping:80000},{firstPurchaseFree:true},{sellerShipping:80000}])assert.equal(sellerDeliveryFee({delivery_mode:'seller',delivery:0,courier_fee:80000,fare_details:JSON.stringify(details)}),80000);
});
test('customer-funded shipping belongs to seller once, excluding cash already collected',()=>{
 assert.equal(sellerDeliveryFee({delivery_mode:'seller',delivery:70000,courier_fee:80000}),80000);
 assert.equal(sellerDeliveryFee({delivery_mode:'seller',delivery:80000,courier_fee:80000,fare_details:JSON.stringify({deliveryPayment:'door',collectAtDoor:80000})}),0);
 assert.equal(sellerDeliveryFee({delivery_mode:'pickup',delivery:70000,courier_fee:80000}),0);
 assert.equal(sellerDeliveryFee({delivery_mode:'seller',delivery:0,courier_fee:-1}),0);
});

test('older free-shipping orders recover quoted fare while pickup and malformed fares earn nothing',()=>{
 assert.equal(sellerDeliveryFee({delivery_mode:'seller',delivery:0,courier_fee:0,fare_details:JSON.stringify({fee:95000})}),95000);
 assert.equal(sellerDeliveryFee({delivery_mode:'seller',delivery:0,courier_fee:0,fare_details:{fee:95000}}),95000);
 assert.equal(sellerDeliveryFee({delivery_mode:'pickup',courier_fee:95000}),0);
 for(const fee of [-1,Infinity,'',true])assert.equal(sellerDeliveryFee({delivery_mode:'seller',fare_details:{fee}}),0);
});

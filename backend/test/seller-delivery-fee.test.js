import test from 'node:test';
import assert from 'node:assert/strict';
import {sellerDeliveryFee} from '../seller-delivery-fee.js';
test('free shipping never awards seller a platform-funded courier fare',()=>{
 for(const details of [{giftedShipping:80000},{firstPurchaseFree:true},{sellerShipping:80000}])assert.equal(sellerDeliveryFee({delivery_mode:'seller',delivery:0,courier_fee:80000,fare_details:JSON.stringify(details)}),0);
});
test('customer-funded shipping belongs to seller once, excluding cash already collected',()=>{
 assert.equal(sellerDeliveryFee({delivery_mode:'seller',delivery:70000,courier_fee:80000}),70000);
 assert.equal(sellerDeliveryFee({delivery_mode:'seller',delivery:80000,courier_fee:80000,fare_details:JSON.stringify({deliveryPayment:'door',collectAtDoor:80000})}),0);
 assert.equal(sellerDeliveryFee({delivery_mode:'pickup',delivery:70000,courier_fee:80000}),0);
 assert.equal(sellerDeliveryFee({delivery_mode:'seller',delivery:-1,courier_fee:80000}),0);
});

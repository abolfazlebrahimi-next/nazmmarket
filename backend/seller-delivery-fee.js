import {collectAtDoor} from './delivery-collection.js';
// Self-delivery earns the platform's quoted fare even when the customer pays
// zero shipping. Goods and delivery stay separate; completion requires proof.
export function sellerDeliveryFee(order){
 if(order.delivery_mode!=='seller')return 0;
 let details;
 try{details=typeof order.fare_details==='string'?JSON.parse(order.fare_details):order.fare_details;}catch{/* fall back to stored fare */}
 // The quote also recovers the fare for older first-purchase-free orders whose
 // courier_fee was incorrectly stored as zero after applying customer benefits.
 const quoted=details?.fee;
 const value=quoted!==undefined&&quoted!==null?quoted:order.courier_fee??order.delivery;
 const fare=typeof value==='number'||typeof value==='string'&&value.trim()?Number(value):NaN;
 if(!Number.isSafeInteger(fare)||fare<0)return 0;
 return Math.max(0,fare-collectAtDoor(order));
}

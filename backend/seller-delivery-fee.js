import {collectAtDoor} from './delivery-collection.js';
// Seller self-delivery is paid only from customer-funded shipping, never from
// platform gifts, first-order subsidies or seller-funded free shipping.
export function sellerDeliveryFee(order){
 if(order.delivery_mode!=='seller')return 0;
 const paid=Number(order.delivery),fare=Number(order.courier_fee??order.delivery);
 if(!Number.isSafeInteger(paid)||paid<=0||!Number.isSafeInteger(fare)||fare<0)return 0;
 return Math.max(0,Math.min(paid,fare)-collectAtDoor(order));
}

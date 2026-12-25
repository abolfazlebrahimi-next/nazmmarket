export const validPoint=p=>p&&p.lat!=null&&p.lng!=null&&String(p.lat).trim()!==''&&String(p.lng).trim()!==''&&Number.isFinite(Number(p.lat))&&Number.isFinite(Number(p.lng))&&Math.abs(Number(p.lat))<=90&&Math.abs(Number(p.lng))<=180;
export function courierLeg(origin,order){
 if(!order)return null;
 const customer=Number(order.status)===4;
 const destination=customer?{lat:order.destinationLat,lng:order.destinationLng}:{lat:order.storeLat,lng:order.storeLng};
 if(!validPoint(destination))return null;
 let km=null;
 if(validPoint(origin)){
  const rad=x=>Number(x)*Math.PI/180,a=rad(destination.lat)-rad(origin.lat),b=rad(destination.lng)-rad(origin.lng);
  const h=Math.sin(a/2)**2+Math.cos(rad(origin.lat))*Math.cos(rad(destination.lat))*Math.sin(b/2)**2;
  km=6371*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
 }
 return {destination,label:customer?'مقصد مشتری':'فروشگاه · '+(order.storeName||'محل دریافت'),km};
}

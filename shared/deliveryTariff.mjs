import { SERVICE_POLYGON, addressInServiceArea } from './serviceArea.mjs';
// Distance to the original service boundary, not distance from a store.
export function boundaryDistanceKm(point) {
  if (!point || point.lat == null || point.lng == null || String(point.lat).trim() === '' || String(point.lng).trim() === '') return null;
  const lat=Number(point.lat),lng=Number(point.lng);
  if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return null;
  if(addressInServiceArea(point))return 0;
  const scale=111.195,cos=Math.cos(lat*Math.PI/180);
  let distance=Infinity;
  for(let i=0;i<SERVICE_POLYGON.length;i++){
    const a=SERVICE_POLYGON[i],b=SERVICE_POLYGON[(i+1)%SERVICE_POLYGON.length];
    const ax=(a[1]-lng)*scale*cos,ay=(a[0]-lat)*scale;
    const bx=(b[1]-lng)*scale*cos,by=(b[0]-lat)*scale;
    const dx=bx-ax,dy=by-ay;
    const t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy)));
    distance=Math.min(distance,Math.hypot(ax+t*dx,ay+t*dy));
  }
  return distance;
}
export function deliveryTariff(point, surcharge=0) {
  const distance=boundaryDistanceKm(point);
  if(distance===null)return null;
  const far=distance>2;
  const base=far?95000+Math.ceil((distance-2)*6000/1000)*1000:50000+Math.ceil(distance*15000/1000)*1000;
  return {fee:Math.min(far?140000:100000,base+Math.max(0,Math.ceil(surcharge/1000)*1000)),zone:far?'far':'near',boundaryDistanceKm:distance};
}

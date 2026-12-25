import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import L from 'leaflet';
import DispatchMap from '../../src/DispatchMap';
const setView=L.Map.prototype.setView;
L.Map.prototype.setView=function(...args:Parameters<typeof setView>){(window as any).dispatchMap=this;return setView.apply(this,args);};
function Fixture(){
 const [orders,setOrders]=useState<Record<string,any>[]>([]);
 (window as any).pollOrders=(next:Record<string,any>[])=>setOrders(next);
 return <DispatchMap courier={{lat:35.967,lng:50.65,online:true} as any} orders={orders} onLocate={()=>{}} busy={false}/>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);

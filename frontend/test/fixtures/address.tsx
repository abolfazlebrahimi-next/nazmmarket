import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import L from 'leaflet';
import '../../src/index.css';
import {AddressSelect,AddressForm} from '../../src/pages/AddressFlow';
import type {AppCtx,Sub,LatLng} from '../../src/ctx';
import type {Address} from '../../src/data';
const setView=L.Map.prototype.setView;
L.Map.prototype.setView=function(...args:Parameters<typeof setView>){(window as any).addressMap=this;return setView.apply(this,args);};
function Fixture(){
 const [addresses,setAddresses]=useState<Address[]>([{id:1,title:'خانه',address:'خیابان آزمایشی',detail:'پلاک ۱',phone:'09120000000',type:'home',city:'نظرآباد',lat:35.967,lng:50.65}]);
 const [sub,openSub]=useState<Sub>({name:'address'}),[pickedPin,setPickedPin]=useState<LatLng|null>(null),[pickedLabel,setPickedLabel]=useState(''),[selectedAddressId,setSelectedAddressId]=useState(1),[done,setDone]=useState(false);
 const c={addresses,setAddresses,sub,openSub,pickedPin,setPickedPin,pickedLabel,setPickedLabel,selectedAddressId,setSelectedAddressId,subReturn:'checkout',go:()=>setDone(true),toast:()=>{},askConfirm:async()=>true,user:{phone:'09120000000'}} as unknown as AppCtx;
 (window as any).addressState={addresses,pickedPin,sub,selectedAddressId};
 return done||sub?.name==='checkout'?<p>بازگشت به تسویه سفارش</p>:sub?.name==='address-form'?<AddressForm c={c}/>:<AddressSelect c={c}/>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);

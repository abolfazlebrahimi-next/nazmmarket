// Browser regression fixture: the filtered sticky ancestor reproduces the
// containing-block bug seen in the real customer header. Not in production.
import {useState} from 'react';
import PushCenter from '../PushCenter';
export default function NotificationFixture(){
 const params=new URLSearchParams(location.search),role=(params.get('role')||'customer') as 'customer'|'seller'|'courier';
 const [destination,setDestination]=useState('');const embedded=params.has('embedded');
 return <div style={{minHeight:'2600px',direction:'rtl',fontFamily:'Tahoma,sans-serif'}}><header style={{position:'sticky',top:0,height:70,padding:12,background:'#ffffffdd',backdropFilter:'blur(12px)',transform:'translateZ(0)',overflow:'hidden',zIndex:60,display:'flex',gap:16,alignItems:'center'}}><span>پنل آزمایشی {role}</span>{!embedded&&<PushCenter role={role} token="notification-fixture" onNavigate={target=>setDestination(target.type)}/>}</header><main style={{maxWidth:800,margin:'auto',padding:16}}><h1>محتوای صفحه</h1><p>اعلان نباید به هدر بچسبد یا با صفحه حرکت کند.</p>{embedded&&<PushCenter embedded role={role} token="notification-fixture" onNavigate={target=>setDestination(target.type)}/>}<output data-testid="destination">{destination}</output></main></div>;
}

import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import L from 'leaflet';
import '../../src/index.css';
import MapPicker from '../../src/components/MapPicker';
const setView=L.Map.prototype.setView;
L.Map.prototype.setView=function(...args:Parameters<typeof setView>){(window as any).locationMap=this;return setView.apply(this,args);};
(window as any).pickCount=0;
function Fixture(){const [pin,setPin]=useState<{lat:number;lng:number}|null>(null);return <MapPicker marker={pin} onPick={p=>{(window as any).pickCount++;setPin(p);}}/>;}
createRoot(document.getElementById('root')!).render(<Fixture/>);

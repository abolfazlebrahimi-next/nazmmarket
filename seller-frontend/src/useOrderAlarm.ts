import {useCallback,useEffect,useRef,useState} from 'react';
import type {SellerOrder} from './api';

export function useOrderAlarm(orders:SellerOrder[],signedIn:boolean){
 const audio=useRef<AudioContext|null>(null);
 const [enabled,setEnabled]=useState(()=>{try{return localStorage.getItem('naz_seller_order_sound')!=='off';}catch{return true;}});
 const [ready,setReady]=useState(false);
 const pending=orders.filter(order=>order.status===1);
 const signature=pending.map(o=>o.id).sort().join(',');
 const unlock=useCallback(async()=>{
  try{
   audio.current??=new AudioContext();
   await audio.current.resume();
   setReady(audio.current.state==='running');
  }catch{setReady(false);}
 },[]);
 useEffect(()=>{
  if(!signedIn)return;
  const onGesture=()=>{void unlock();};
  window.addEventListener('pointerdown',onGesture,{once:true});
  window.addEventListener('keydown',onGesture,{once:true});
  return()=>{window.removeEventListener('pointerdown',onGesture);window.removeEventListener('keydown',onGesture);};
 },[signedIn,unlock]);
 useEffect(()=>()=>{void audio.current?.close();audio.current=null;},[]);
 useEffect(()=>{
  if(!signedIn||!signature||!enabled||!ready)return;
  const ring=()=>{
   const context=audio.current;
   if(!context||context.state!=='running'){setReady(false);return;}
   // Short, locally generated chime: no external audio download or provider.
   for(let i=0;i<3;i++){
    const oscillator=context.createOscillator(),gain=context.createGain(),start=context.currentTime+i*0.28;
    oscillator.type='sine';oscillator.frequency.value=i===1?1046.5:784;
    gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(0.16,start+0.02);gain.gain.exponentialRampToValueAtTime(0.001,start+0.22);
    oscillator.connect(gain);gain.connect(context.destination);oscillator.start(start);oscillator.stop(start+0.24);
    oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
   }
  };
  ring();const timer=window.setInterval(ring,15000);
  return()=>window.clearInterval(timer);
 },[signedIn,signature,enabled,ready]);
 const toggle=()=>setEnabled(old=>{const next=!old;try{localStorage.setItem('naz_seller_order_sound',next?'on':'off');}catch{/* storage unavailable */}if(next)void unlock();return next;});
 return {enabled,ready,pendingCount:pending.length,toggle,unlock};
}

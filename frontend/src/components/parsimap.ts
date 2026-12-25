/// <reference types="vite/client" />
import {maplibreGL} from '@maplibre/maplibre-gl-leaflet';
import {setWorkerUrl,setRTLTextPlugin,getRTLTextPluginStatus} from 'maplibre-gl';
import rtlPluginUrl from '../../node_modules/@mapbox/mapbox-gl-rtl-text/dist/mapbox-gl-rtl-text.js?no-inline&url';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-csp-worker.js?no-inline&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import {parsimapStyle,parsimapErrorMessage} from '../../../shared/parsimap.mjs';
// MapLibre 5 creates CLASSIC workers. ?worker&url is a module in Vite dev
// and fails with "Cannot use import statement outside a module". Serve the
// self-contained classic worker verbatim instead, in both dev and builds.
setWorkerUrl(workerUrl);
// MapLibre 5 needs explicit Arabic/Persian shaping + bidi support. Self-host
// the classic plugin instead of depending on a CDN or reversing text manually.
const rtlReady=(getRTLTextPluginStatus()==='unavailable'
 ? setRTLTextPlugin(rtlPluginUrl,false)
 : getRTLTextPluginStatus()==='error'?Promise.reject():Promise.resolve()
).then(()=>true,()=>false);
// Retain the existing Leaflet picking, markers and coverage overlays while
// rendering the Parsimap vector basemap with MapLibre GL JS.
export function parsimapLayer(){
 const layer=maplibreGL({style:parsimapStyle(import.meta.env.VITE_PMI_MAP_TOKEN),attributionControl:{customAttribution:'&copy; <a href="https://parsimap.ir" target="_blank" rel="noopener noreferrer">پارسی‌مپ</a>'},interactive:false});
 let failed=false;
 const onAdd=layer.onAdd.bind(layer),onRemove=layer.onRemove.bind(layer);
 const getEvents=layer.getEvents?.bind(layer);
 layer.getEvents=function(){
  const guarded:Record<string,(event:unknown)=>void>={};
  for(const [name,handler] of Object.entries(getEvents?.()||{}))guarded[name]=(event)=>{if(!failed)handler.call(layer,event as never);};
  return guarded;
 };
 layer.onAdd=function(map){try{return onAdd(map);}catch(error){failed=true;queueMicrotask(()=>layer.fire('tileerror',{reason:parsimapErrorMessage(error)}));return this;}};
 layer.onRemove=function(map){if(failed){layer.getContainer()?.remove();return this;}return onRemove(map);};
 layer.on('add',()=>{
  if(failed)return;
  void rtlReady.then(ok=>{if(!ok)layer.fire('rtlerror',{reason:'پشتیبانی نوشتار فارسی نقشه بارگذاری نشد؛ صفحه را تازه‌سازی کنید.'});});
  const gl=layer.getMaplibreMap();
  gl.on('load',()=>layer.fire('tileload'));
  gl.on('idle',()=>layer.fire('tileload'));
  gl.on('error',(event)=>layer.fire('tileerror',{reason:parsimapErrorMessage(event)}));
 });
 return layer;
}

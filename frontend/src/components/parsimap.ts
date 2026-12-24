/// <reference types="vite/client" />
import {maplibreGL} from '@maplibre/maplibre-gl-leaflet';
import {setWorkerUrl} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-csp-worker.js?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import {parsimapStyle} from '../../../shared/parsimap.mjs';
setWorkerUrl(workerUrl);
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
 layer.onAdd=function(map){try{return onAdd(map);}catch{failed=true;queueMicrotask(()=>layer.fire('tileerror'));return this;}};
 layer.onRemove=function(map){if(failed){layer.getContainer()?.remove();return this;}return onRemove(map);};
 layer.on('add',()=>{
  if(failed)return;
  const gl=layer.getMaplibreMap();
  gl.on('load',()=>layer.fire('tileload'));
  gl.on('idle',()=>layer.fire('tileload'));
  gl.on('error',()=>layer.fire('tileerror'));
 });
 return layer;
}

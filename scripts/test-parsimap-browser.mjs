// Start the customer Vite server first. CHROMIUM_PATH selects an installed browser.
// No live provider access: the style and GeoJSON data are fulfilled locally.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../frontend/package.json',import.meta.url));
const {chromium}=require('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--no-zygote','--disable-dev-shm-usage','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('https://api.parsimap.ir/**',route=>route.fulfill({contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({version:8,sources:{fixture:{type:'geojson',data:{type:'FeatureCollection',features:[{type:'Feature',properties:{name:'fixture'},geometry:{type:'Point',coordinates:[50.65,35.967]}}]}}},layers:[{id:'background',type:'background',paint:{'background-color':'#eeeeee'}},{id:'fixture-point',type:'circle',source:'fixture',paint:{'circle-radius':12,'circle-color':'#0076c8'}}]})}));
 const base=process.env.MAP_TEST_BASE_URL||'http://127.0.0.1:5173';
 await page.goto(`${base}/test/fixtures/parsimap.html`);
 await page.waitForFunction(()=>window.layerUnderTest?.getMaplibreMap()?.queryRenderedFeatures({layers:['fixture-point']}).length>0,{},{timeout:20000});
 await page.waitForFunction(()=>window.rtlStatus()==='loaded',{},{timeout:20000});
 const rtlResult=await page.evaluate(()=>new Promise((resolve,reject)=>{
  const script=`self.registerRTLTextPlugin=plugin=>{try{const logical='نظرآباد';const shaped=plugin.applyArabicShaping(logical);const lines=plugin.processBidirectionalText(shaped,[]);self.postMessage({logical,shaped,visual:lines.join('')});}catch(error){self.postMessage({error:String(error)});}};importScripts(${JSON.stringify(new URL(window.rtlPluginUrl,location.href).href)});`;
  const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));const worker=new Worker(url);
  const timer=setTimeout(()=>{worker.terminate();URL.revokeObjectURL(url);reject(new Error('RTL shaping worker timed out'));},15000);
  worker.onmessage=event=>{clearTimeout(timer);worker.terminate();URL.revokeObjectURL(url);resolve(event.data);};
  worker.onerror=()=>{clearTimeout(timer);worker.terminate();URL.revokeObjectURL(url);reject(new Error('RTL shaping worker failed'));};
 }));
 assert(!rtlResult.error,'RTL plugin must successfully shape Persian');
 assert.notEqual(rtlResult.shaped,rtlResult.logical,'Arabic letters must use joined glyph forms');
 assert.equal(rtlResult.visual.normalize('NFKC'),Array.from(rtlResult.logical).reverse().join(''),'Bidi output must use visual RTL order for the map glyph renderer');
 assert.deepEqual(errors,[],'Worker must run without classic/module parse errors');
 assert.equal(await page.locator('canvas.maplibregl-canvas').count(),1);
 await page.evaluate(()=>window.mapUnderTest.setZoom(15));
 await page.setViewportSize({width:390,height:760});
 await page.waitForFunction(()=>window.layerUnderTest.getMaplibreMap().queryRenderedFeatures({layers:['fixture-point']}).length>0);
 assert.deepEqual(errors,[]);
 await page.evaluate(()=>window.mapUnderTest.remove());
 assert.equal(await page.locator('canvas.maplibregl-canvas').count(),0);
 console.log('PASS: classic worker renders GeoJSON; RTL plugin loads and shapes/reorders Persian text; zoom/mobile resize and cleanup succeed without browser errors. Provider responses were mocked.');
}finally{await browser.close();}

// Uses real React views with mocked HTTP/provider responses; not a live delivery/OTP test.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../frontend/package.json',import.meta.url));
const {chromium}=require('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--no-zygote','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[];
try{
 const context=await browser.newContext({viewport:{width:390,height:844},permissions:['geolocation'],geolocation:{latitude:35.967,longitude:50.65}});
 await context.route('https://api.parsimap.ir/**',r=>r.fulfill({contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':'#e6ebef'}}]})}));
 await context.route('https://nominatim.openstreetmap.org/**',r=>r.fulfill({contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({address:{road:'خیابان آزمایشی',city:'نظرآباد'}})}));
 await context.route('https://**.goftino.com/**',r=>r.abort());
 const address=await context.newPage();address.on('pageerror',e=>errors.push(e.message));
 await address.goto((process.env.MAP_TEST_BASE_URL||'http://127.0.0.1:5173')+'/test/fixtures/address.html');
 await address.getByRole('button',{name:'افزودن آدرس جدید'}).click();
 await address.waitForFunction(()=>window.addressMap&&window.addressState.pickedPin);
 await address.getByRole('button',{name:'موقعیت من',exact:true}).click();
 await address.waitForFunction(()=>Math.abs(window.addressState.pickedPin.lat-35.967)<0.0001);
 assert.equal(await address.evaluate(()=>window.addressState.addresses.length),1,'GPS must not save or close');
 await address.evaluate(()=>window.addressMap.panTo([35.968,50.652],{animate:false}));
 await address.waitForFunction(()=>Math.abs(window.addressState.pickedPin.lng-50.652)<0.0001);
 assert.equal(await address.locator('.address-fixed-pin').count(),1);
 assert.equal(await address.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await address.getByRole('button',{name:'تأیید',exact:true}).click();
 await address.waitForFunction(()=>window.addressState.sub.name==='address-form');
 assert.equal(await address.evaluate(()=>window.addressState.addresses.length),1,'Map confirmation opens form, not implicit save');
 await address.close();
 const courier=await context.newPage();courier.on('pageerror',e=>errors.push(e.message));
 await courier.addInitScript(()=>localStorage.setItem('naz_courier_token','fixture-courier'));
 let online=true,availability=0;
 const order={id:'NM-TEST',status:3,claimedByMe:true,tripStatus:'accepted',storeName:'فروشگاه آزمایشی',storeLat:35.968,storeLng:50.653,destinationLat:35.97,destinationLng:50.655,storeAddress:'نظرآباد',addressText:'نشانی مشتری',courierFee:50000};
 await courier.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname;let data={};
  if(path.endsWith('/auth/me'))data={courier:{id:7,fullName:'سفیر آزمایشی',phone:'09120000000',active:true,online,verificationStatus:'approved',lat:35.967,lng:50.65}};
  else if(path.endsWith('/orders'))data={orders:[order],online,locationFresh:true,dispatchStatus:'active_trip'};
  else if(path.endsWith('/availability')){online=JSON.parse(r.request().postData()).online;availability++;data={online};}
  else if(path==='/api/notifications/unread-count')data={count:1};
  else if(path==='/api/notifications')data={items:[{id:'1',title:'پیام آزمایشی',body:'متن اعلان',createdAt:Date.now(),readAt:null,target:{type:'home'}}],nextBefore:null};
  else if(path.endsWith('/notifications'))data={notifications:[],unread:0};
  else if(path.endsWith('/wallet'))data={available:120000,earned:120000,ledger:[],withdrawals:[],periods:{}};
  else if(path.endsWith('/tickets'))data={tickets:[]};
  return r.fulfill({contentType:'application/json',body:JSON.stringify(data)});
 });
 await courier.goto(process.env.COURIER_MAP_TEST_BASE_URL||'http://127.0.0.1:5175');
 const nav=courier.getByRole('navigation',{name:'ناوبری همراه سفیر'});
 await nav.waitFor({timeout:10000}).catch(async e=>{console.log('BODY',await courier.locator('body').innerText(),'ERRORS',errors);await courier.screenshot({path:'.cache/courier-redesign-debug.png'});throw e;});assert.equal(await nav.getByRole('button').count(),4);assert.equal(await nav.getByRole('switch').count(),1);
 await courier.locator('.courier-distance-card').waitFor();assert.match(await courier.locator('.courier-distance-card').innerText(),/فاصله مستقیم تقریبی/);
 const rect=await courier.locator('.dispatch-map-canvas').boundingBox();assert(rect.height>700,'Home map fills available viewport');
 await courier.locator('.courier-home-tools summary').click();assert.equal(await courier.locator('.courier-home-tools .navigation-apps a').count(),3);
 await nav.getByRole('switch').click();await courier.waitForFunction(()=>document.querySelector('.courier-power')?.getAttribute('aria-checked')==='false');assert.equal(availability,1);
 await courier.setViewportSize({width:360,height:640});assert.equal(await courier.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert((await courier.locator('.dispatch-map-canvas').boundingBox()).height>500);
 await nav.getByRole('button',{name:'پیام‌ها'}).click();await courier.getByText('پیام آزمایشی',{exact:true}).waitFor();
 await nav.getByRole('button',{name:'تسویه حساب'}).click();await courier.locator('.page-title h1').filter({hasText:'درآمد و کیف پول'}).waitFor();
 await nav.getByRole('button',{name:'پشتیبانی'}).click();assert.equal(await courier.locator('a[href="tel:09935377426"]').count(),1);await courier.getByText('تیکت جدید',{exact:true}).waitFor();
 assert.equal(await courier.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(errors,[]);console.log('PASS: mobile address list → GPS draft → move map → explicit confirm; courier full-map home, five controls, real availability request, leg distance, three navigator links, inbox, settlement and support (HTTP mocked).');
 // Existing accounts must still enter OTP by default, with password as a secondary choice.
 const authContext=await browser.newContext({viewport:{width:390,height:844}});
 await authContext.route('https://**.goftino.com/**',r=>r.abort());
 let otpRequests=0;
 await authContext.route('**/api/**',r=>{const p=new URL(r.request().url()).pathname;if(!p.startsWith('/api/'))return r.continue();let data={};if(p.endsWith('/entry-method'))data={method:'password'};if(p.endsWith('/otp/request')){otpRequests++;data={ok:true};}return r.fulfill({contentType:'application/json',body:JSON.stringify(data)});});
 const customerAuth=await authContext.newPage();await customerAuth.goto((process.env.MAP_TEST_BASE_URL||'http://127.0.0.1:5173')+'/test/fixtures/auth.html');
 await customerAuth.locator('input[type="tel"]').fill('09120000000');await customerAuth.getByRole('button',{name:'دریافت کد تأیید',exact:true}).click();await customerAuth.locator('input[autocomplete="one-time-code"]').first().waitFor();assert.equal(otpRequests,1);await customerAuth.getByRole('button',{name:'ورود با رمز عبور',exact:true}).click();assert.equal(await customerAuth.locator('input[autocomplete="tel"]').inputValue(),'09120000000');
 const courierAuth=await authContext.newPage();await courierAuth.goto(process.env.COURIER_MAP_TEST_BASE_URL||'http://127.0.0.1:5175');await courierAuth.locator('input[type="tel"]').fill('09120000000');await courierAuth.getByRole('button',{name:'دریافت کد تأیید',exact:true}).click();await courierAuth.locator('input[autocomplete="one-time-code"]').waitFor();assert.equal(otpRequests,2);await courierAuth.getByRole('button',{name:'ورود با رمز عبور',exact:true}).click();await courierAuth.locator('input[autocomplete="current-password"]').waitFor();
 console.log('PASS: existing customer and courier accounts use OTP by default, password fallback remains available.');await authContext.close();
 await context.close();
}finally{await browser.close();}

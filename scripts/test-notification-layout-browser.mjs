// Real shared React notification views and each panel's CSS. HTTP is mocked;
// this validates responsive layout/accessibility, not Firebase or MySQL.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../frontend/package.json',import.meta.url));
const {chromium}=require('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--no-zygote','--disable-dev-shm-usage']});
const errors=[];
const makeItems=()=>Array.from({length:35},(_,i)=>({id:String(i+1),title:'عنوان طولانی اعلان '+i+' '+('متن فارسی '.repeat(8)),body:'پیام چندخطی\n'+('جزئیات خبر و سفارش '.repeat(20))+'\n'+'LongUnbrokenText'.repeat(25),createdAt:Date.now()-i*100000,readAt:null,imageUrl:i===0?'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="2200" height="100"><rect width="2200" height="100" fill="#0076c8"/></svg>'):null,target:{type:'home'}}));
async function bounds(page){
 const rect=await page.locator('.naz-notice-dialog').boundingBox();const size=page.viewportSize();
 assert(rect&&rect.x>=-1&&rect.y>=-1&&rect.x+rect.width<=size.width+1&&rect.y+rect.height<=size.height+1,'Dialog must fit viewport');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'No horizontal page overflow');
 assert.equal(await page.locator('.naz-notice-content').evaluate(el=>el.scrollWidth>el.clientWidth+1),false,'No horizontal inbox overflow');
 assert.equal(await page.locator('.naz-notice-overlay').evaluate(el=>el.parentElement===document.body),true,'Dialog must portal outside filtered header');
}
try{
 for(const [role,port] of [['customer',5173],['seller',5174],['courier',5175]]){
  const page=await browser.newPage({viewport:{width:1440,height:900}});page.on('pageerror',e=>errors.push(e.message));let count=35,mode='populated';
  await page.route('**/api/notifications**',route=>{
   const url=new URL(route.request().url());let data;
   if(url.pathname.endsWith('/unread-count'))data={count};
   else if(url.pathname.endsWith('/read-all')){count=0;data={ok:true};}
   else if(/\/\d+\/read$/.test(url.pathname))data={ok:true};
   else if(mode==='error')return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:{message:'ارتباط برقرار نشد؛ دوباره تلاش کنید.'}})});
   else data={items:mode==='empty'?[]:makeItems(),nextBefore:null};
   return route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
  });
  await page.goto(`http://127.0.0.1:${port}/test/fixtures/notifications.html?role=${role}`);
  await page.evaluate(()=>scrollTo({top:650,behavior:'instant'}));
  const bell=page.getByRole('button',{name:/اعلان‌های برنامه/});await bell.click();
  await page.locator('.naz-push-item').first().waitFor();await bounds(page);
  assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden');const lockedPosition=await page.evaluate(()=>scrollY);await page.mouse.move(5,5);await page.mouse.wheel(0,350);assert.equal(await page.evaluate(()=>scrollY),lockedPosition);
  const scroller=page.locator('.naz-notice-content');await scroller.evaluate(el=>{el.scrollTop=el.scrollHeight;});
  assert(await scroller.evaluate(el=>el.scrollTop)>0);assert.equal(await page.getByRole('button',{name:'بستن اعلان‌ها',exact:true}).isVisible(),true);
  await page.getByRole('button',{name:'خواندن همه',exact:true}).click();await page.getByText('همه اعلان‌ها خوانده شده‌اند',{exact:true}).waitFor();
  await page.keyboard.press('Escape');await page.locator('.naz-notice-dialog').waitFor({state:'detached'});assert.equal(await bell.evaluate(el=>el===document.activeElement),true);
  for(const size of [{width:320,height:568},{width:390,height:844},{width:844,height:390}]){
   await page.setViewportSize(size);await bell.click();await page.locator('.naz-push-item').first().waitFor();await bounds(page);
   await page.getByRole('button',{name:'بستن اعلان‌ها',exact:true}).focus();await page.keyboard.press('Shift+Tab');assert.equal(await page.locator('.naz-notice-dialog').evaluate(el=>el.contains(document.activeElement)),true);
   await page.keyboard.press('Escape');
  }
  mode='empty';await bell.click();await page.getByText('هنوز اعلانی ندارید.',{exact:true}).waitFor();await page.keyboard.press('Escape');
  mode='error';await bell.click();await page.getByRole('alert').waitFor();await page.getByRole('button',{name:'تلاش مجدد',exact:true}).waitFor();await page.keyboard.press('Escape');
  if(role==='courier'){
   mode='populated';await page.goto(`http://127.0.0.1:${port}/test/fixtures/notifications.html?role=courier&embedded=1`);await page.locator('.naz-push-item').first().waitFor();assert.equal(await page.locator('.naz-notice-overlay').count(),0);assert.equal(await page.locator('.naz-notice-inline').count(),1);assert.notEqual(await page.evaluate(()=>document.body.style.overflow),'hidden');
  }
  await page.close();console.log('PASS:',role,'portal, long inbox, scroll, 320px/mobile/landscape, read-all, close/focus, empty/error'+(role==='courier'?', embedded inbox':''));
 }
 // Actual administrator screen, including long history and recipient chips.
 const admin=await browser.newPage({viewport:{width:320,height:700}});admin.on('pageerror',e=>errors.push(e.message));await admin.addInitScript(()=>sessionStorage.setItem('naz_admin','fixture-admin'));
 await admin.route('**/api/admin/**',route=>{
  const path=new URL(route.request().url()).pathname;let data={};
  if(path.endsWith('/dashboard'))data={stats:{},sellerReport:[],courierReport:[],stores:[],orders:[],users:[]};
  else if(path.endsWith('/products'))data={products:[]};else if(path.endsWith('/couriers'))data={couriers:[]};
  else if(path.endsWith('/history'))data={items:makeItems().slice(0,4).map(n=>({...n,created_at:Date.now(),scheduled_at:Date.now(),actor:'admin-'+('long_actor_'.repeat(12)),state:'expanded',recipients:5,accepted:1,failed:2,pending:2,skipped:0})),nextBefore:null};
  else if(path.endsWith('/audience-count'))data={count:0};
  return route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
 });
 await admin.route('https://**.goftino.com/**',r=>r.abort());await admin.goto('http://127.0.0.1:5176');await admin.getByRole('button',{name:'بیشتر',exact:true}).click();await admin.getByRole('button',{name:'مدیریت اعلان‌ها',exact:true}).click();await admin.locator('.notification-history article').first().waitFor();
 for(const size of [{width:320,height:700},{width:844,height:390},{width:1440,height:900}]){await admin.setViewportSize(size);assert.equal(await admin.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Admin notification page must fit viewport');}
 await admin.close();assert.deepEqual(errors,[]);console.log('PASS: admin notification composer/history fit narrow mobile, landscape and desktop without page errors. HTTP/provider delivery not tested.');
}finally{await browser.close();}

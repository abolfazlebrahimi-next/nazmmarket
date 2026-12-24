import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../frontend/package.json',import.meta.url));
const {chromium}=require('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--no-zygote','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:390,height:760}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`${process.env.ADMIN_TEST_BASE_URL||'http://127.0.0.1:5176'}/test/fixtures/wallets.html`);
 await page.getByRole('button',{name:'افزایش / کاهش موجودی و گردش حساب'}).click();
 const dialog=page.getByRole('dialog',{name:'مدیریت کیف پول'});
 await dialog.getByLabel('نوع تغییر').selectOption('decrease');
 await dialog.getByLabel('مبلغ (تومان)').fill('50000');
 await dialog.getByLabel('دلیل اصلاح').fill('اصلاح آزمایشی موجودی');
 await dialog.getByRole('button',{name:'ثبت اصلاح موجودی'}).click();
 await page.waitForFunction(()=>document.querySelector('[role="dialog"]')?.textContent.includes('۲۵۰٬۰۰۰'));
 assert(await dialog.getByText('اصلاح آزمایشی موجودی',{exact:false}).count()>0);
 await dialog.getByRole('button',{name:'بستن'}).click();
 assert.equal(await page.getByRole('dialog').count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS: mobile wallet directory opens balance management, applies a labelled decrease with reason, updates displayed balance/history and closes. Financial API was mocked.');
}finally{await browser.close();}

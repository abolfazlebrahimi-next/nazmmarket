import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../frontend/package.json',import.meta.url));
const {chromium}=require('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--no-zygote','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.goto('http://127.0.0.1:5174/test/fixtures/product-units.html');
 await page.locator('.bank-toolbar select').selectOption('dairy');
 const unit=page.getByRole('combobox',{name:'واحد فروش ماست'});
 assert.deepEqual(await unit.locator('option').allTextContents(),['عدد','کیلو']);
 await unit.selectOption('کیلو');await page.locator('.bank-tile input[type=checkbox]').check();
 await page.getByRole('button',{name:'افزودن گروهی به فروشگاه'}).click();
 await page.waitForFunction(()=>document.querySelector('output')?.textContent.includes('کیلو'));
 assert.deepEqual(JSON.parse(await page.locator('output').innerText()),{ids:[1],units:{1:'کیلو'}});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 console.log('PASS: seller add-product picker offers exactly count/kg, preserves selection and submits kg at mobile width.');
}finally{await browser.close();}

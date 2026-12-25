import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('unnamed customer is displayed as بدون نام in account and header, not an old brand',async()=>{
 for(const path of ['../src/pages/Account.tsx','../src/App.tsx']){
  const source=await readFile(new URL(path,import.meta.url),'utf8');
  assert.doesNotMatch(source,/کاربر ناز/);assert.match(source,/بدون نام/);assert.match(source,/\.join\(" "\)\.trim\(\)/);
 }
 const account=await readFile(new URL('../src/pages/Account.tsx',import.meta.url),'utf8');assert.match(account,/کاربر مهمان/);
});

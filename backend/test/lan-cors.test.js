import test from 'node:test';
import assert from 'node:assert/strict';
import {isDevelopmentOrigin,panelCors} from '../cors.js';
const old=process.env.NODE_ENV;
test.after(()=>{if(old===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=old;});
test('development allows exact private LAN origins, not public hosts or lookalikes',()=>{
 process.env.NODE_ENV='development';
 for(const origin of ['http://10.183.204.46:5173','http://192.168.1.12:5174','http://172.16.0.1:5175','http://localhost:5176','http://127.0.0.1:5173','http://[::1]:5173'])assert.equal(isDevelopmentOrigin(origin),true,origin);
 for(const origin of ['http://10.0.0.1.evil.test:5173','http://172.32.0.1:5173','https://example.com','null','file:///tmp/index.html','http://10.1.1.1:5173/path','http://user@10.1.1.1:5173'])assert.equal(isDevelopmentOrigin(origin),false,origin);
});
test('LAN preflight succeeds only in development; production still denies it',()=>{
 for(const mode of ['development','production']){
  process.env.NODE_ENV=mode;let status;const headers={};
  const res={vary(){},set(k,v){headers[k]=v;return this;},status(s){status=s;return this;},json(){},sendStatus(s){status=s;}};
  panelCors({headers:{origin:'http://10.183.204.46:5173'},method:'OPTIONS'},res,()=>{});
  assert.equal(status,mode==='development'?204:403);
  assert.equal(headers['Access-Control-Allow-Origin'],mode==='development'?'http://10.183.204.46:5173':undefined);
 }
});

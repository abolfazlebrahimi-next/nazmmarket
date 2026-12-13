import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {createServer} from '../../admin-frontend/node_modules/vite/dist/node/index.js';
test('development forwards waitlist auth and protected calls to PHP, not the Node API',async()=>{
 const seen=[];
 const php=http.createServer(async(req,res)=>{let body='';for await(const chunk of req)body+=chunk;seen.push({url:req.url,body,authorization:req.headers.authorization,origin:req.headers.origin,cookie:req.headers.cookie});res.setHeader('Content-Type','application/json');res.end(JSON.stringify({success:true,data:{}}));});
 await new Promise(r=>php.listen(0,'127.0.0.1',r));
 const old=process.env.VITE_WAITLIST_API_BASE_URL;process.env.VITE_WAITLIST_API_BASE_URL=`http://127.0.0.1:${php.address().port}/api`;
 let vite;
 try{
 const root=fileURLToPath(new URL('../../admin-frontend',import.meta.url));
 vite=await createServer({root,configFile:`${root}/vite.config.ts`,cacheDir:'/tmp/nazm-waitlist-proxy-test',logLevel:'silent',server:{host:'127.0.0.1',port:0,strictPort:false}});
 await vite.listen();const port=vite.httpServer.address().port;
 const r=await fetch(`http://127.0.0.1:${port}/waitlist-api/v1/admin/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'fixture',password:'not-real'})});
 assert.equal(r.status,200);assert.equal(seen[0].url,'/api/v1/admin/auth/login');assert.equal(JSON.parse(seen[0].body).username,'fixture');
 await fetch(`http://127.0.0.1:${port}/waitlist-api/v1/admin/waitlist?page=2`,{headers:{Authorization:'Bearer fixture-only',Origin:'http://localhost:5176',Cookie:'local-admin=not-for-php'}});
 assert.equal(seen[1].url,'/api/v1/admin/waitlist?page=2');assert.equal(seen[1].authorization,'Bearer fixture-only');assert.equal(seen[1].origin,undefined);assert.equal(seen[1].cookie,undefined);
 php.closeAllConnections();await new Promise(r=>php.close(r));
 const down=await fetch(`http://127.0.0.1:${port}/waitlist-api/v1/admin/waitlist`);
 assert.equal(down.status,502);const failure=await down.json();assert.equal(failure.error.code,'waitlist_upstream_unavailable');

 }finally{await vite?.close();php.closeAllConnections();await new Promise(r=>php.close(r));if(old===undefined)delete process.env.VITE_WAITLIST_API_BASE_URL;else process.env.VITE_WAITLIST_API_BASE_URL=old;}
});

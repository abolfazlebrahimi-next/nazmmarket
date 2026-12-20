import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';
import {db,pool} from '../db.js';
import {defaultHomeSections} from '../home-sections.js';
const saved={get:db.get,run:db.run,all:db.all};let payload=null;
db.get=async sql=>{
 if(sql.includes('admin_sessions'))return {token:'test',expires_at:new Date(Date.now()+3600000).toISOString(),mfa_verified:1};
 if(sql.includes('home_sections_config'))return payload?{payload}:null;
 throw Error(sql);
};
db.run=async(sql,args)=>{if(sql.startsWith('INSERT INTO home_sections_config')){payload=args[0];return {};}if(sql.includes('admin_sessions'))return {};throw Error(sql);};
db.all=async()=>[];
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const base=`http://127.0.0.1:${server.address().port}/api`;
const put=(sections,auth=true)=>fetch(base+'/admin/home-sections',{method:'PUT',headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer test'}:{})},body:JSON.stringify({sections})});
test('only admin can save and public page reads the persisted layout',async()=>{
 const rows=defaultHomeSections();rows[2].title='لبنیات تازه';
 assert.equal((await put(rows,false)).status,401);
 assert.equal((await put([{...rows[0],title:''}])).status,400);
 assert.equal((await put(rows)).status,200);
 const response=await fetch(base+'/home-sections');assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');assert.deepEqual((await response.json()).sections,rows);
 assert.equal((await put([{...rows[0],productIds:[999]}])).status,400);
});
test.after(async()=>{Object.assign(db,saved);server.closeAllConnections();await new Promise(r=>server.close(r));await pool.end();});

import test from 'node:test';
import assert from 'node:assert/strict';
import {db,pool} from '../db.js';
import {requireSellerAuth} from '../seller-auth.js';
const original=db.get;
function response(){return {statusCode:200,status(n){this.statusCode=n;return this;},json(body){this.body=body;return this;}};}
test('store selection is owner-bound and cannot select another seller store',async()=>{
 db.get=async(sql,args)=>sql.includes('seller_sessions')?{id:7,phone:'09120000001',owner_name:'فروشنده',active:1}:args[0]===42&&args[1]===7?{id:42}:null;
 let next=0;
 const accepted={headers:{authorization:'Bearer test','x-store-id':'42'}};
 await requireSellerAuth(accepted,response(),()=>next++);
 assert.equal(accepted.seller.storeId,42);assert.equal(next,1);
 const denied=response();await requireSellerAuth({headers:{authorization:'Bearer test','x-store-id':'99'}},denied,()=>next++);
 assert.equal(denied.statusCode,403);assert.equal(next,1);
 const invalid=response();await requireSellerAuth({headers:{authorization:'Bearer test','x-store-id':'oops'}},invalid,()=>next++);
 assert.equal(invalid.statusCode,400);
});
test.after(async()=>{db.get=original;await pool.end();});

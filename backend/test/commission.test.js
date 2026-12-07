import test from "node:test";
import assert from "node:assert/strict";
import {GRACE_MS, commissionRate, commissionBreakdown, commissionAmount} from "../../shared/commission.mjs";
const start="2026-01-01T00:00:00.000Z", time=Date.parse(start);
test("each account has exactly thirty free days, with a fixed five-percent rate afterwards",()=>{
 assert.equal(commissionRate(start,time+GRACE_MS-1),0);
 assert.equal(commissionRate(start,time+GRACE_MS),5);
 assert.equal(commissionRate(new Date(time+GRACE_MS).toISOString(),time+GRACE_MS),0);
 for(const invalid of [null,undefined,"","bad date"]) assert.equal(commissionRate(invalid,time),0);
 assert.equal(commissionRate(start,time-1),0);
});
test("100 goods means 105 customer total, 95 seller net; 50 courier gross means 47.5 net",()=>{
 const old="2025-01-01T00:00:00.000Z";
 const customer=commissionBreakdown(100000,old,time),seller=commissionBreakdown(100000,old,time),courier=commissionBreakdown(50000,old,time);
 assert.equal(100000+customer.amount,105000);
 assert.equal(seller.net,95000);
 assert.equal(courier.net,47500);
 assert.equal(commissionBreakdown(100000,start,time).amount,0);
 assert.equal(commissionAmount(0,5),0);
 assert.throws(()=>commissionAmount(-1,5));
 assert.throws(()=>commissionAmount(100,10));
});

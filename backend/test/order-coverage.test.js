import test from "node:test";
import assert from "node:assert/strict";
import app from "../app.js";
import { db, pool } from "../db.js";

const saved = { get: db.get, run: db.run, transaction: db.transaction };
let address = null, transactions = 0;
db.run=async sql=>{if(sql.startsWith("UPDATE users SET last_seen_at"))return {};throw new Error(sql);};
db.get = async (sql) => {
  if (sql.includes("FROM sessions")) return {id:7,phone:"09123456789"};
  if (sql.includes("FROM stores")) return {id:1,seller_id:2,min_basket:0};
  if (sql.includes("FROM products WHERE")) return {id:10,store_id:1,seller_id:2,master_product_id:10,name:"محصول",price:1000,stock:10};
  if (sql.includes("FROM addresses")) return address;
  throw new Error("Unexpected query in coverage test");
};
db.transaction = async () => { transactions++; throw new Error("must not write"); };
const server = app.listen(0,"127.0.0.1");
await new Promise(resolve => server.once("listening",resolve));
const url = `http://127.0.0.1:${server.address().port}/api`;
const post = (path,body) => fetch(url+path, {method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer test"},body:JSON.stringify(body)});
test.after(async () => {
  await new Promise(resolve => server.close(resolve));
  Object.assign(db,saved);
  await pool.end();
});

test("order placement and fare quote reject outside saved pins before any transaction", async () => {
  for (const pin of [{lat:36.0396,lng:50.5292},{lat:36.12,lng:50.604},{lat:35.967,lng:50.8},{lat:35.6892,lng:51.389},{}]) {
    address = {id:5,user_id:7,city:"نظرآباد",address:"نظرآباد",detail:"—",...pin};
    for (const path of ["/orders","/delivery/quote"]) {
      const response = await post(path,{storeId:1,items:{10:1},addressId:5,city:"نظرآباد",lat:35.967,lng:50.604});
      assert.equal(response.status,422,path);
      assert.equal((await response.json()).error.code,"out_of_zone");
    }
  }
  assert.equal(transactions,0);
});

test("an inside saved pin passes the zone guard, an unowned address cannot use body coordinates", async () => {
  address = {id:5,user_id:7,city:"نظرآباد",address:"نشانی",detail:"—",lat:35.967,lng:50.604};
  const accepted = await post("/orders",{storeId:1,items:{10:1},addressId:5,payment:"online"});
  assert.equal(accepted.status,503);
  assert.equal((await accepted.json()).error.code,"payment_gateway_unavailable");
  for(const pin of [{lat:35.9925,lng:50.6806},{lat:35.96721,lng:50.65043},{lat:35.995,lng:50.59}]){
    address={id:5,user_id:7,city:"نظرآباد",address:"نشانی",detail:"—",...pin};
    const response=await post("/orders",{storeId:1,items:{10:1},addressId:5,payment:"online"});
    assert.equal(response.status,503,JSON.stringify(pin));
    assert.equal((await response.json()).error.code,"payment_gateway_unavailable");
  }
  address = null;
  const forged = await post("/orders",{storeId:1,items:{10:1},addressId:999,addressText:"نظرآباد",lat:35.967,lng:50.604});
  assert.equal(forged.status,422);
  assert.equal((await forged.json()).error.code,"out_of_zone");
  assert.equal(transactions,0);
});

import test from "node:test";
import assert from "node:assert/strict";
import {validIban,normalizeIban,sameOwner} from "../bank-account.js";
test("Iranian IBAN validates modulo 97, not just its shape",()=>{
 assert.equal(validIban("IR062960000000100324200001"),true);
 assert.equal(validIban("IR062960000000100324200002"),false);
 assert.equal(validIban("IR000000000000000000000000"),false);
 assert.equal(normalizeIban("ir ۰۶۲۹۶۰۰۰۰۰۰۰۱۰۰۳۲۴۲۰۰۰۰۱"),"IR062960000000100324200001");
 assert.equal(sameOwner("علي  كريمي","علی کریمی"),true);
});

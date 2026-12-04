import test from "node:test";
import assert from "node:assert/strict";
import { addressInServiceArea, serviceCity, SERVICE_CENTERS } from "../../shared/serviceArea.mjs";
test("delivery requires a valid map pin, never an inferred/empty city", () => {
 for (const address of [null, {}, {city:"نظرآباد"}, {lat:null,lng:null}, {lat:"",lng:""}, {lat:NaN,lng:50}, {lat:95,lng:50}])
  assert.equal(addressInServiceArea(address), false);
 for (const [city,lat,lng] of SERVICE_CENTERS) {
  assert.equal(serviceCity(lat,lng),city);
  assert.equal(addressInServiceArea({city,lat,lng}),true);
 }
});
test("outside pin or explicitly outside city cannot be disguised as Nazarabad", () => {
 assert.equal(addressInServiceArea({city:"نظرآباد",lat:35.6892,lng:51.389}),false);
 assert.equal(addressInServiceArea({city:"احمدآباد",lat:35.9548,lng:50.6042}),false);
 assert.equal(addressInServiceArea({city:"سایر شهرها",lat:35.9548,lng:50.6042}),false);
});

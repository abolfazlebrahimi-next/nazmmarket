import test from "node:test";
import assert from "node:assert/strict";
import { addressInServiceArea, serviceCity, SERVICE_POINTS, SERVICE_POLYGON } from "../../shared/serviceArea.mjs";

test("delivery requires valid map coordinates, never an inferred/typed city", () => {
 for (const address of [null, {}, {city:"نظرآباد"}, {lat:null,lng:null}, {lat:"",lng:""}, {lat:" ",lng:50}, {lat:NaN,lng:50}, {lat:95,lng:50}, {lat:[],lng:[]}, {lat:true,lng:false}, {lat:Infinity,lng:50}])
  assert.equal(addressInServiceArea(address), false);
});

test("all eight user route endpoints and the enclosed town are covered", () => {
 assert.equal(SERVICE_POINTS.length, 8);
 for (const [lat,lng] of [...SERVICE_POINTS, [35.967,50.604], [35.9548,50.6042]]) {
  assert.equal(serviceCity(lat,lng), "نظرآباد", `${lat}, ${lng}`);
  assert.equal(addressInServiceArea({lat:String(lat),lng:String(lng)}),true);
 }
});

test("the exact boundary is included, with no radius or bounding-box expansion", () => {
 for (let i=0; i<SERVICE_POLYGON.length; i++) {
  const [a,b] = [SERVICE_POLYGON[i],SERVICE_POLYGON[(i+1)%SERVICE_POLYGON.length]];
  assert.equal(serviceCity((a[0]+b[0])/2,(a[1]+b[1])/2),"نظرآباد");
 }
 // Inside the enclosing rectangle, but outside the actual slanted boundary.
 assert.equal(serviceCity(35.995,50.59),null);
 assert.equal(serviceCity(35.941,50.587),null);
 // Just beyond northern, southern, eastern and western extrema.
 for(const [lat,lng] of [[36.0006,50.61954],[35.9407,50.59957],[35.9643,50.6196],[35.96716,50.5868]])
  assert.equal(serviceCity(lat,lng),null);
});

test("nearby towns and the old 12km coverage are excluded even with a forged city", () => {
 for(const [lat,lng] of [[36.0396,50.5292],[35.9925,50.6806],[35.96721,50.65043],[35.9548,50.55],[35.6892,51.389]])
  assert.equal(addressInServiceArea({city:"نظرآباد",lat,lng}),false);
 // City labels are metadata; the polygon is the only source of coverage truth.
 assert.equal(addressInServiceArea({city:"محله محلی",lat:35.967,lng:50.604}),true);
});

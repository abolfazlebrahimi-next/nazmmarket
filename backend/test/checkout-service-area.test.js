import test from 'node:test';
import assert from 'node:assert/strict';
import {addressInServiceArea,serviceCity,COVERAGE_CENTER,COVERAGE_RADIUS_METERS} from '../service-area.js';
import {addressInServiceArea as mapCoverage,COVERAGE_CENTER as mapCenter,COVERAGE_RADIUS_METERS as mapRadius} from '../../frontend/src/utils/customerCoverage.mjs';
import {boundaryDistanceKm} from '../../shared/deliveryTariff.mjs';
test('backend accepts the full map coverage, not only the old town polygon',()=>{
 assert.deepEqual(COVERAGE_CENTER,mapCenter);assert.equal(COVERAGE_RADIUS_METERS,mapRadius);
 for(let lat=35.85;lat<36.09;lat+=0.004)for(let lng=50.46;lng<50.75;lng+=0.004)assert.equal(addressInServiceArea({lat,lng}),mapCoverage({lat,lng}));
 assert.equal(serviceCity(35.96721,50.65043),'نظرآباد');
 assert(boundaryDistanceKm({lat:35.96721,lng:50.65043})>2,'pricing still measures distance from original polygon');
});
test('10km boundary inclusive, outside and missing/forged coordinates rejected',()=>{
 const north=meters=>({lat:COVERAGE_CENTER.lat+meters/6371000*180/Math.PI,lng:COVERAGE_CENTER.lng});
 assert.equal(addressInServiceArea(north(10000)),true);
 assert.equal(addressInServiceArea(north(10001)),false);
 for(const p of [null,{}, {city:'نظرآباد'}, {lat:'',lng:''},{lat:null,lng:null},{lat:true,lng:false},{lat:91,lng:50},{lat:35.6892,lng:51.389}])assert.equal(addressInServiceArea(p),false);
 assert.equal(addressInServiceArea({lat:'35.967',lng:'50.65'}),true);
});

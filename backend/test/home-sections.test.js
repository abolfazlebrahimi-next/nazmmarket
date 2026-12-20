import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultHomeSections,validateHomeSections,readHomeSections} from '../home-sections.js';
test('default ordering puts discounts before every category and new rows append after energy',()=>{
 const rows=defaultHomeSections();assert.equal(rows[0].source,'deals');assert.equal(rows[0].title,'تخفیف بیش از ۵ درصد');assert.equal(rows.at(-1).source,'energy');assert(rows.some(r=>r.id==='dairy'));
 assert.deepEqual(validateHomeSections(rows),rows);
});
test('configuration supports renaming, manual products, reordering and hiding',async()=>{
 const rows=defaultHomeSections();rows[2].title='لبنیات تازه';rows[2].productIds=[11,11,12];rows[2].enabled=false;rows.push({id:'new-row',title:'انتخاب ما',source:'manual',category:'',productIds:[42],tone:'blue',enabled:true});
 const result=validateHomeSections(rows);assert.deepEqual(result[2].productIds,[11,12]);assert.equal(result.at(-1).id,'new-row');
 assert.deepEqual(await readHomeSections({get:async()=>({payload:JSON.stringify(result)})}),result);
});
test('bad configuration cannot persist duplicate ids, invalid titles, products or source',()=>{
 for(const patch of [{title:''},{source:'sql'},{productIds:[-1]},{productIds:['1']},{tone:'bad'},{enabled:'false'}])assert.throws(()=>validateHomeSections([{...defaultHomeSections()[0],...patch}]));
 assert.throws(()=>validateHomeSections([defaultHomeSections()[0],defaultHomeSections()[0]]));assert.throws(()=>validateHomeSections(Array(41).fill({})));
});

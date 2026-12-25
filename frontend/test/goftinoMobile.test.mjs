import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chatViewport} from '../../shared/goftinoLayout.mjs';
test('chat fits small mobile screens without visualViewport support',()=>{
 assert.deepEqual(chatViewport(320,568),{width:320,height:568,left:0,top:0});
});
test('keyboard, zoom and viewport scrolling update conversation bounds',()=>{
 assert.deepEqual(chatViewport(390,844,{width:390,height:332,offsetTop:44,offsetLeft:0}),{width:390,height:332,left:0,top:44});
 assert.deepEqual(chatViewport(390,844,{width:195.6,height:300.7,offsetTop:120.5,offsetLeft:30.9}),{width:195,height:300,left:30,top:120});
});
test('only native provider frame is fitted and desktop styles are restored',()=>{
 const source=readFileSync(new URL('../../shared/goftino.ts',import.meta.url),'utf8');
 assert.match(source,/rect.width<=180 && rect.height<=200/);
 assert.match(source,/restoreWidgetStyles\(\);return/);
 assert.match(source,/visualViewport\?\.addEventListener\('resize'/);
 assert.doesNotMatch(source,/contentDocument|contentWindow|createElement\(["']button/);
 assert.doesNotMatch(source,/#goftino_w, iframe/);
});
test('closing releases expanded frame geometry and resets launcher top',()=>{
 const source=readFileSync(new URL('../../shared/goftino.ts',import.meta.url),'utf8');
 assert.match(source,/top:'auto',bottom:'calc\(120px/);
 assert.match(source,/goftino_closeWidget',releaseConversationLayout/);
 assert.match(source,/function releaseConversationLayout\(\)\{\s*restoreWidgetStyles\(\);\s*scheduleWidgetLayout\(\);/);
 assert.match(source,/getPropertyValue\(key\)!==writtenStyles.get\(element\)\?\.get\(key\)/);
});

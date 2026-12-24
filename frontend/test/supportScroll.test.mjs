import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {supportLauncherState} from '../../shared/supportScroll.mjs';
test('support launcher starts hidden, appears on downward scroll, hides at top or upward scroll',()=>{
 assert.equal(supportLauncherState(0,0,false),false);
 assert.equal(supportLauncherState(0,40,false),true);
 assert.equal(supportLauncherState(40,40,true),true);
 assert.equal(supportLauncherState(40,20,true),false);
 assert.equal(supportLauncherState(20,0,true),false);
});
test('only compact provider iframe is hidden; expanded conversation retains visibility and reduced-motion is supported',()=>{
 const src=readFileSync(new URL('../../shared/goftino.ts',import.meta.url),'utf8');
 assert.match(src,/compact=rect.width>0&&rect.width<=180&&rect.height<=200/);
 assert.match(src,/compact&&!launcherVisible/);
 assert.match(src,/prefers-reduced-motion/);
 assert.match(src,/capture:true/);
});

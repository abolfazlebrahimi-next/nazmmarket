import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('seller mobile bar has five working destinations including store instead of More',()=>{
 const s=read('../../seller-frontend/src/SellerApp.tsx');
 const bar=s.slice(s.indexOf('<MobileNav'),s.indexOf(']}/>')+5);
 assert.equal((bar.match(/\{id:/g)||[]).length,5);
 assert.match(bar,/id:"store",label:"فروشگاه"/);
 assert.doesNotMatch(bar,/"more"/);
 assert.match(bar,/goTo\(id as Page\)/);
});
test('admin drawer overrides legacy horizontal navigation with vertical scrollable groups',()=>{
 const s=read('../../admin-frontend/src/adminShell.css');
 assert.match(s,/\.admin-shell \.sidebar nav\s*\{[^}]*flex-direction: column/s);
 assert.match(s,/\.admin-shell \.sidebar \.nav-group\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\)/s);
 assert.match(s,/height: 100dvh;\s*overflow-y: auto/);
 assert.match(s,/\.admin-shell \.sidebar \.logout\s*\{\s*position: static/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('wallet uses clean bottom-sheet balance, three presets and stepper above full-width brand action',()=>{
 const src=read('../src/pages/Account.tsx'),wallet=src.slice(src.indexOf('function WalletSheet'),src.indexOf('function ProfileSheet'));
 for(const token of ['wallet-balance-row','wallet-presets','wallet-amount-control','wallet-charge-submit'])assert(wallet.includes(token));
 assert(wallet.indexOf('wallet-presets')<wallet.indexOf('wallet-amount-control'));
 assert(wallet.indexOf('wallet-amount-control')<wallet.indexOf('wallet-charge-submit'));
 assert.match(wallet,/<details className="wallet-history">/);
 assert.match(wallet,/Math.max\(0,Number\(amount\)-100000\)/);
 assert.doesNotMatch(wallet,/rounded-3xl bg-ink p-5/);
 const css=read('../src/index.css');assert.match(css,/\.wallet-charge-submit\{[^}]*width:100%[^}]*background:var\(--color-brand\)/);
 assert.match(css,/body:has\(\.wallet-sheet\) iframe.naz-support-launcher/);
});

import type {KeyboardEvent} from 'react';
// Follow form-field order, skipping incidental controls between fields. Leave
// the form normally at either end (no keyboard trap).
export function productFieldTab(event:KeyboardEvent<HTMLFormElement>){
 if(event.key!=='Tab'||event.altKey||event.ctrlKey||event.metaKey)return;
 const fields=Array.from(event.currentTarget.querySelectorAll<HTMLElement>('input:not([type="hidden"]),select,textarea,button[type="submit"],button:not([type])')).filter(el=>!el.hasAttribute('disabled')&&!el.hasAttribute('readonly')&&el.getClientRects().length>0&&el.tabIndex>=0);
 const index=fields.indexOf(event.target as HTMLElement);
 if(index<0)return;
 const next=fields[index+(event.shiftKey?-1:1)];
 if(next){event.preventDefault();next.focus();}
}

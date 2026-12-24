import React from 'react';
import {createRoot} from 'react-dom/client';
import Customers from '../../src/Customers';
import '../../src/style.css';
import '../../src/adminShell.css';
let wallet=300000;
const rows:any[]=[];
async function api(path:string,init?:RequestInit){
 if(path.startsWith('/users?'))return {rows:[{id:7,first_name:'مشتری',last_name:'آزمایشی',phone:'09120000001',wallet}],total:1,size:30};
 if(path==='/users/7/wallet'){
  if(init?.method==='POST'){const body=JSON.parse(String(init.body));wallet+=body.amount;rows.unshift({id:rows.length+1,amount:body.amount,note:body.reason,created_at:new Date().toISOString()});}
  return {wallet,tx:rows};
 }
 throw Error('Unexpected fixture request');
}
createRoot(document.getElementById('root')!).render(<Customers api={api} walletMode/>);

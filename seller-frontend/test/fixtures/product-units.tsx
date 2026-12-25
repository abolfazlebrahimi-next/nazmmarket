import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import '../../src/style.css';
import BankPicker from '../../src/BankPicker';
function Fixture(){const [result,setResult]=useState('');return <><BankPicker bank={[{id:1,name:'ماست',unit:'عدد',category:'dairy',price:100,stock:0,active:true}]} existing={[]} busy={false} onAdd={async(ids,units)=>{setResult(JSON.stringify({ids,units}));}}/><output>{result}</output></>;}
createRoot(document.getElementById('root')!).render(<Fixture/>);

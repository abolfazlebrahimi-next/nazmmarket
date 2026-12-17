import {useState, type InputHTMLAttributes, type ChangeEvent} from 'react';
import {rawNumber,formatNumber} from "./numberFormat.mjs";
export default function FormattedNumberInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const {value,defaultValue,name,type: _type,onChange,min,max,step: _step,...rest}=props;
  const [internal,setInternal]=useState(String(defaultValue??''));
  const raw=rawNumber(String(value??internal));
  const validate=(input:HTMLInputElement,v:string)=>{
    const n=Number(v);
    input.setCustomValidity(v && (!Number.isFinite(n)||(min!==undefined&&n<Number(min))||(max!==undefined&&n>Number(max)))?'عدد واردشده خارج از بازهٔ مجاز است.':'');
  };
  return <>{name&&<input type="hidden" name={name} value={raw}/>}
    <input {...rest} type="text" inputMode="decimal" dir="ltr" value={formatNumber(raw)} ref={input=>{if(input)validate(input,raw);}} onChange={event=>{
      const next=rawNumber(event.target.value);
      setInternal(next);validate(event.target,next);
      onChange?.({...event,target:{...event.target,value:next,name:name||''},currentTarget:{...event.currentTarget,value:next,name:name||''}} as ChangeEvent<HTMLInputElement>);
    }}/></>;
}

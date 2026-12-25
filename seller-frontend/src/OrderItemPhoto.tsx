import {useState} from 'react';
import {ImagePlus} from 'lucide-react';
import {apiMedia} from '../../shared/apiBase';
export default function OrderItemPhoto({src,name}:{src?:string;name:string}){
 const [failed,setFailed]=useState<string|null>(null);
 return <span className="order-item-photo">{src&&failed!==src?<img src={apiMedia(src)} alt={name} loading="lazy" onError={()=>setFailed(src)}/>:<ImagePlus size={22} aria-label="تصویر کالا موجود نیست"/>}</span>;
}

import {useEffect,useState} from 'react';
type Row={id:string;title:string;source:string;category:string;productIds:number[];tone:string;enabled:boolean};
type Product={id:number;name:string;category:string;storeName:string;stock:number;active:boolean};
export default function HomeSections({api}:{api:(path:string,init?:RequestInit)=>Promise<any>}){
 const [rows,setRows]=useState<Row[]>([]),[products,setProducts]=useState<Product[]>([]),[selected,setSelected]=useState(''),[query,setQuery]=useState(''),[message,setMessage]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[loadFailed,setLoadFailed]=useState(false);
 useEffect(()=>{let alive=true;Promise.all([api('/home-sections'),api('/home-sections/products')]).then(([r,p])=>{if(alive){setRows(r.sections);setProducts(p.products);setSelected(r.sections[0]?.id||'');}}).catch(e=>{if(alive){setMessage(e.message);setLoadFailed(true);}}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;};},[api]);
 const row=rows.find(r=>r.id===selected);
 const change=(patch:Partial<Row>)=>setRows(old=>old.map(r=>r.id===selected?{...r,...patch}:r));
 function move(index:number,offset:number){setRows(old=>{const next=[...old],to=index+offset;if(to<0||to>=next.length)return old;[next[index],next[to]]=[next[to],next[index]];return next;});}
 return <section className="home-sections-editor"><header><h2>چیدمان صفحهٔ اصلی</h2><p>عنوان، ترتیب، ظاهر و کالاهای هر ردیف را ویرایش کنید. ردیف جدید انتهای فهرست، پایین «بزن روشن شی» ساخته می‌شود.</p></header>
 <p role="status">{message}</p>{loading?<p>در حال دریافت…</p>:loadFailed?<p>دریافت چیدمان ناموفق بود؛ صفحه را تازه کنید.</p>:<>
 <div className="home-sections-actions"><button disabled={busy} onClick={async()=>{setBusy(true);setMessage('');try{await api('/home-sections',{method:'PUT',body:JSON.stringify({sections:rows})});setMessage('چیدمان ذخیره شد.');}catch(e){setMessage((e as Error).message);}finally{setBusy(false);}}}>ذخیرهٔ همهٔ تغییرات</button>
 <button disabled={rows.length>=40||busy} onClick={()=>{const id=crypto.randomUUID();setRows(old=>[...old,{id,title:'ردیف جدید',source:'manual',category:'',productIds:[],tone:'plain',enabled:true}]);setSelected(id);setQuery('');}}>افزودن ردیف جدید</button></div>
 <div className="home-sections-grid"><div className="home-sections-list">{rows.map((r,i)=><div key={r.id} className={r.id===selected?'selected':''}><button onClick={()=>{setSelected(r.id);setQuery('');}}>{r.title}{!r.enabled?' (مخفی)':''}</button><button aria-label="بالا بردن ردیف" disabled={i===0} onClick={()=>move(i,-1)}>↑</button><button aria-label="پایین بردن ردیف" disabled={i===rows.length-1} onClick={()=>move(i,1)}>↓</button></div>)}</div>
 {row&&<div className="home-section-form" key={row.id}><label>عنوان ردیف<input value={row.title} maxLength={100} onChange={e=>change({title:e.target.value})}/></label>
 <label><input type="checkbox" checked={row.enabled} onChange={e=>change({enabled:e.target.checked})}/>نمایش در صفحهٔ اصلی</label>
 <label>منبع کالاها<select value={row.source} onChange={e=>change({source:e.target.value,category:e.target.value==='category'?(row.category||'drinks'):row.category})}><option value="category">دسته‌بندی خودکار</option><option value="manual">انتخاب دستی کالا</option><option value="deals">تخفیف بیش از ۵ درصد</option><option value="energy">نوشیدنی‌های بزن روشن شی</option></select></label>
 {row.source==='category'&&<label>شناسهٔ دسته<select value={row.category} onChange={e=>change({category:e.target.value})}>{[...new Set(['drinks','dairy','snacks','hygiene','other',...products.map(p=>p.category),row.category])].filter(Boolean).map(c=><option key={c} value={c}>{{drinks:'نوشیدنی',dairy:'لبنیات و تخم‌مرغ',snacks:'تنقلات',hygiene:'بهداشتی',other:'سایر'}[c]||c}</option>)}</select></label>}
 <label>ظاهر<select value={row.tone} onChange={e=>change({tone:e.target.value})}><option value="plain">ساده</option><option value="deal">تخفیف (قرمز)</option><option value="blue">آبی</option><option value="offer">پیشنهاد</option></select></label>
 <p>کالاهای انتخاب‌شده: {row.productIds.length.toLocaleString('fa-IR')} — در حالت خودکار، انتخاب خالی یعنی تمام کالاهای منبع. کالای ناموجود در سایت نمایش داده نمی‌شود. ردیف تخفیف همیشه فقط کالاهای با بیش از ۵٪ تخفیف را نمایش می‌دهد.</p>
 <button onClick={()=>change({productIds:[]})}>پاک کردن انتخاب کالاها</button>
 <label>جست‌وجوی کالا یا فروشگاه<input value={query} onChange={e=>setQuery(e.target.value)}/></label>
 <div className="home-section-products">{products.filter(p=>`${p.name} ${p.storeName}`.includes(query)).map(p=><label key={p.id}><input type="checkbox" checked={row.productIds.includes(p.id)} disabled={!row.productIds.includes(p.id)&&row.productIds.length>=100} onChange={e=>change({productIds:e.target.checked?[...row.productIds,p.id]:row.productIds.filter(id=>id!==p.id)})}/><span>{p.name} — {p.storeName} {Number(p.stock)<=0?'(ناموجود)':''}</span></label>)}</div>
 <button onClick={()=>{setRows(old=>old.filter(r=>r.id!==row.id));setSelected('');}}>حذف این ردیف</button>
 </div>}</div></>}
 </section>;
}

export const defaultHomeSections=()=>[
 {id:'deals',title:'تخفیف بیش از ۵ درصد',source:'deals',category:'',productIds:[],tone:'deal',enabled:true},
 ...[['drinks','نوشیدنی'],['dairy','لبنیات و تخم‌مرغ'],['snacks','تنقلات'],['hygiene','بهداشتی']].map(([category,title])=>({id:category,title,source:'category',category,productIds:[],tone:'plain',enabled:true})),
 {id:'energy',title:'بزن روشن شی',source:'energy',category:'',productIds:[],tone:'blue',enabled:true},
];
export function validateHomeSections(value){
 if(!Array.isArray(value)||value.length>40)throw new Error('حداکثر ۴۰ ردیف مجاز است.');
 const seen=new Set();
 return value.map(row=>{
  if(!row||typeof row!=='object')throw new Error('ردیف معتبر نیست.');
  const {id,title,source,category='',tone='plain',enabled=true,productIds=[]}=row;
  if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(id)||seen.has(id)||typeof title!=='string'||!title.trim()||title.length>100||!['deals','category','energy','manual'].includes(source)||typeof category!=='string'||category.length>80||source==='category'&&!category.trim()||!['plain','deal','blue','offer'].includes(tone)||typeof enabled!=='boolean'||!Array.isArray(productIds)||productIds.length>100||productIds.some(n=>!Number.isSafeInteger(n)||n<1))throw new Error('عنوان، منبع کالا یا شناسه‌های ردیف معتبر نیست.');
  seen.add(id);return {id,title:title.trim(),source,category,productIds:[...new Set(productIds)],tone,enabled};
 });
}
export async function readHomeSections(db){
 const row=await db.get('SELECT payload FROM home_sections_config WHERE id=1');
 return row?validateHomeSections(JSON.parse(row.payload)):defaultHomeSections();
}

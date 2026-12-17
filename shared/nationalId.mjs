export function validNationalId(input) {
  const id=String(input??'').replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  if(!/^\d{10}$/.test(id)||/^(\d)\1{9}$/.test(id))return false;
  const sum=[...id.slice(0,9)].reduce((sum,d,i)=>sum+Number(d)*(10-i),0),r=sum%11;
  return Number(id[9])===(r<2?r:11-r);
}

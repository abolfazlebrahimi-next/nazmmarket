export function normalizeIban(value) {
  return String(value ?? "").replace(/[۰-۹]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\s/g,"").toUpperCase();
}
export function validIban(value) {
  const iban=normalizeIban(value);
  if(!/^IR\d{24}$/.test(iban))return false;
  const digits=iban.slice(4)+"1827"+iban.slice(2,4);
  let remainder=0; for(const digit of digits)remainder=(remainder*10+Number(digit))%97;
  return remainder===1;
}
export function sameOwner(a,b) {
  const normalize=v=>String(v??"").replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/[\s\u200c]+/g," ").trim();
  return !!normalize(a) && normalize(a)===normalize(b);
}

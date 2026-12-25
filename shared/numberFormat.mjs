export function rawNumber(value) {
  return value.replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[,٬\s]/g,'').replace(/[^\d.\-]/g,'');
}
export function formatNumber(value) {
  const [integer,...decimal]=value.split('.');
  return integer.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(decimal.length?'.'+decimal.join(''):'');
}

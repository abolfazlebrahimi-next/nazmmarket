// Public, browser-visible map token. Never put a Parsimap SERVICE token here.
export const DEFAULT_MAP_TOKEN = 'p17f3537405db64910a4a28f47c9d21fbb578cfcf';
export function parsimapStyle(token=DEFAULT_MAP_TOKEN){
 return `https://api.parsimap.ir/styles/parsimap-streets-v11?key=${encodeURIComponent(token.trim()||DEFAULT_MAP_TOKEN)}`;
}
// Return only safe, actionable categories; never expose request URLs/tokens.
export function parsimapErrorMessage(value){
 const error=value?.error||value;
 const message=String(error?.message||'');
 const status=Number(error?.status||error?.statusCode||0);
 if(status===401||status===403||/\b(401|403|unauthorized|forbidden)\b/i.test(message))return 'پارسی‌مپ مجوز دسترسی نداد؛ توکن نقشه و دامنه‌های مجاز را در پنل پارسی‌مپ بررسی کنید.';
 if(/webgl|context.*lost|gpu/i.test(message))return 'مرورگر نتوانست نمایش گرافیکی نقشه را فعال کند؛ شتاب‌دهی سخت‌افزاری مرورگر را بررسی کنید.';
 if(/worker|cannot use import/i.test(message))return 'بخش پردازش نقشه بارگذاری نشد؛ صفحه را پس از راه‌اندازی مجدد فرانت تازه‌سازی کنید.';
 return 'نقشهٔ پارسی‌مپ بارگذاری نشد؛ اتصال اینترنت و دسترسی به سرویس نقشه را بررسی کنید.';
}

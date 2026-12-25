export const SERVICE_ERROR = 'مشکلی از سمت نظرآباد شاپ پیش آمده است؛ لطفاً دوباره تلاش کنید و اگر مشکل ادامه داشت به پشتیبانی اطلاع دهید.';
export function userFacingError(message, status) {
  if (status === 0 || status >= 500) return SERVICE_ERROR;
  const text = typeof message === 'string' ? message.trim() : '';
  if (!text || !/[\u0600-\u06ff]/.test(text) || /بک.?اند|API|SQL|JSON|PHP|access_token|refresh_token|توکن|database|ER_|stack|fetch|network|سرور|تنظیمات.*(?:پرداخت|درگاه)|ری.?استارت|توکن|exception|internal|ENOENT|TypeError|Cannot |Unexpected |<[^>]+>/i.test(text)) return SERVICE_ERROR;
  return text;
}

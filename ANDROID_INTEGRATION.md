# Android WebView / Sketchware Pro — NazarabadPush

## مرز تحویل

وب‌سایت و سرور به FCM واقعی متصل شده‌اند، ولی مرورگر معمولی FCM token بومی تولید نمی‌کند. برای دریافت روی گوشی باید APK دارای Firebase Messaging، `google-services.json` همان پروژه، مجوز و کانال اعلان ساخته شود. نمونه‌های Java در `android/push-reference/` قطعات قابل‌ادغام هستند، نه پروژه APK مستقل یا خروجی کامپایل/تست‌شده اندروید. در این محیط Android SDK و گوشی متصل در دسترس نبوده است.

## وابستگی‌ها و Manifest

در Gradle اپ از Firebase BoM پشتیبانی‌شده توسط محیط Android خود، `firebase-messaging`، `androidx.webkit:webkit` و `androidx.core:core` استفاده کنید و Google Services plugin را فعال کنید. Java reference از lambdas و `Set.of` استفاده می‌کند؛ برای Sketchware قدیمی desugaring مناسب فعال کنید یا Set.of را با HashSet/Arrays.asList معادل جایگزین کنید. package نمونه `ir.nazarabadshop.push` است؛ آن را با اپ خود تطبیق دهید.

```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<!-- داخل application؛ نام Activity واقعی خود را بگذارید -->
<service android:name="ir.nazarabadshop.push.PushMessagingService" android:exported="false">
  <intent-filter><action android:name="com.google.firebase.MESSAGING_EVENT" /></intent-filter>
</service>
<meta-data android:name="com.google.firebase.messaging.default_notification_channel_id" android:value="nazarabad_shop" />
<!-- به همان MainActivity موجود اضافه شود؛ Activity دوم نسازید -->
<!-- android:launchMode="singleTop" -->
<!-- intent-filter داخل Activity موجود: -->
<intent-filter>
  <action android:name="NAZARABAD_NOTIFICATION" />
  <category android:name="android.intent.category.DEFAULT" />
</intent-filter>
```

در Application.onCreate کانال `nazarabad_shop` با نام فارسی و IMPORTANCE_HIGH بسازید، تا حتی در اجرای سرد قبل از ساخت Activity موجود باشد. آیکون تک‌رنگ واقعی `ic_stat_notification` بسازید، default notification icon در manifest و `setSmallIcon` در service را به آن تنظیم کنید. برای Android 13+ مجوز runtime در پاسخ به اقدام کاربر درخواست شود. در نسخه پایین‌تر یا در صورت خاموش‌بودن کانال، تنظیمات اعلان سیستم را هم بررسی کنید.

## اتصال به Activity موجود

1. پس از ساخت WebView و قبل از loadUrl، یک `NazarabadPushBridge(this, webview)` بسازید. همین bridge را نگه دارید، در هر بار بارگذاری نمونه جدید نسازید.
2. در WebViewClient فعلی، از `onPageFinished` موجود، `bridge.onPageReady()` را صدا بزنید. کدهای قبلی نقشه، پرداخت و پشتیبانی را پاک نکنید.
3. هم از onCreate و هم onNewIntent، `bridge.handleIntent(getIntent())` یا Intent جدید را صدا بزنید. Intent جدید را با setIntent ذخیره کنید. هرگز URL مقصد دریافتی از Intent را مستقیماً loadUrl نکنید.
4. در onRequestPermissionsResult برای requestCode=7401، `bridge.onPermissionResult()` را صدا بزنید.
5. در onResume، `FirebaseMessaging.getInstance().getToken()` را بخوانید و روی main thread به `bridge.onTokenChanged(token)` بدهید. یک receiver با `ContextCompat.RECEIVER_NOT_EXPORTED` برای `<package>.PUSH_TOKEN_CHANGED` در Activity فعال ثبت و هنگام توقف unregister کنید؛ callback مقدار token را به همین متد بدهد. این refresh هم در حالت باز و هم بعد از بسته‌بودن اپ را پوشش می‌دهد.
6. در بازگشت از تنظیمات سیستم نیز مجوز را sync کنید. اگر token هنوز خالی است، getToken وب تا رسیدن callback چیزی ثبت نمی‌کند.

برای Sketchware Pro همین کلاس‌ها را به Java manager اضافه کنید، وابستگی‌ها را از بخش Library تنظیم کنید و hookها را در lifecycleها با More Block فراخوانی کنید. نام متغیر WebView و Activity پروژه خود را جایگزین کنید. UIهای موجود را بازنویسی نکنید.

## قرارداد JavaScript

فقط top-level روی این originهای دقیق:
`https://my.nazarabadshop.ir`, `https://sel.nazarabadshop.ir`, `https://cor.nazarabadshop.ir`, `https://admin.nazarabadshop.ir`.

```ts
window.NazarabadPush = {
  isAvailable(): boolean,
  getToken(): string, // JSON {deviceId,deviceSecret,token}; synchronous cache
  requestPermission(): void,
  getPermissionStatus(): 'granted'|'denied'|'unknown',
  getInitialNotification?(): string, // JSON {notificationId,role}; consumed once
  onAuthChanged?(json: string): void
}
```

رویدادهای window:
- `nazarabad:push-token`: token آماده شد.
- `nazarabad:push-token-changed`: refresh؛ وب دوباره register می‌کند.
- `nazarabad:push-permission`: نتیجه مجوز تغییر کرد.
- `nazarabad:notification-click`: `detail:{notificationId:"123",role:"customer"}`.
- وب با `onAuthChanged({loggedIn:true|false,role})` وضعیت login/logout را اطلاع می‌دهد؛ نمونه native رویدادهای `nazarabad:push-auth` و `nazarabad:push-login` یا `nazarabad:push-logout` تولید می‌کند. **هیچ session token، user_id یا secret سرور در این event لازم نیست.** تشخیص حساب و ثبت دستگاه فقط از نشست معتبر API است.

وب پس از login دستگاه را ثبت، هنگام refresh همان نصب را به‌روز و در logout آن را جدا می‌کند. logout سرور هم اتصال را اتمیک غیرفعال می‌کند. نبود bridge در مرورگر عادی خطا نمی‌دهد و صندوق قابل استفاده است. مجوز پوش مستقل از خواندن صندوق است.

## هویت نصب و امنیت

- deviceId برای هر نصب مستقل و deviceSecret تصادفی خصوصی ۳۲بایتی لازم‌اند. از Android ID، شماره موبایل یا user_id به عنوان secret استفاده نکنید.
- reference این دو را در SharedPreferences خصوصی نگه می‌دارد. backup/restore و انتقال دستگاه را برای این preference غیرفعال کنید (`allowBackup=false` یا قواعد backup اختصاصی)؛ هویت نصب تکراری بین گوشی‌ها ممنوع است. داده حساس را در URL، localStorage یا log قرار ندهید.
- از `WebViewCompat.addWebMessageListener` با origin allowlist و `isMainFrame` استفاده شده است. با `addJavascriptInterface` عمومی جایگزین نکنید؛ آن به iframeهای غیرقابل‌اعتماد هم قابل دسترسی است. اگر WebView feature را پشتیبانی نکند، پوش غیرفعال ولی وب سالم باقی می‌ماند.
- ناوبری اصلی و زیرمنابع را کنترل کنید؛ http، file، content و دامنه ناشناس نباید bridge بگیرند. mixedContent غیرفعال، خطای TLS هرگز bypass نشود. لینک پرداخت/سایت خارجی را در مرورگر امن/Custom Tab باز کنید، نه WebView مورداعتماد با bridge. iframeها اجازه کانال native ندارند.
- `google-services.json` تنظیم کلاینت Android است؛ **service-account JSON، private_key و OAuth credential سرور را داخل APK قرار ندهید**.

## دریافت و کلیک

FCM payload شامل `notification` + `data` است. پس‌زمینه/بسته: Android اعلان را نشان می‌دهد و data هنگام tap وارد Activity می‌شود. پیش‌زمینه: `PushMessagingService` اعلان محلی نشان می‌دهد؛ وب نباید همزمان اعلان سیستم دوم بسازد. Android تصویر پس‌زمینه را از URL اعلان FCM می‌گیرد؛ نمونه foreground متن را نشان می‌دهد (برای تصویر foreground باید download امن، محدود و async + BigPictureStyle اضافه شود؛ inbox تصویر را نشان می‌دهد).

tag ثابت `notice-<notificationId>` برای جایگزینی ارسال تکراری است. اگر dedup پایدار/محدود native اضافه می‌کنید آن را برای نمایش به کار ببرید، نه برای حذف tap یا صندوق. click_action `NAZARABAD_NOTIFICATION` و channel_id `nazarabad_shop` باید دقیق باشند.

روی tap فقط شناسه و نقش ارسال می‌شود. وب آیتم را از `GET /api/notifications/:id` برای همان نشست می‌گیرد؛ مقصد ارسالی خارجی/Intent نادیده گرفته می‌شود. مشتری به جزئیات سفارش واقعی مالک می‌رود. کلیک سرد پیش از login در `getInitialNotification` باقی بماند. اگر چند نقش در یک APK دارید، ابتدا صفحه نقش مربوط را باز کنید و سپس login همان نقش را انجام دهید؛ فایل reference خودکار دامنه/حساب را عوض نمی‌کند.

## تست روی گوشی (پیش از انتشار الزامی)

Android 12 و 13+؛ allow/deny مجوز؛ باز/پس‌زمینه/force-close و cold tap؛ login/logout و تغییر حساب؛ دو دستگاه یک حساب؛ onNewToken؛ قطع اینترنت و اتصال دوباره؛ خاموشی کانال؛ سفارش دیگری و نشست منقضی؛ لینک خارجی/iframe نامعتبر؛ پذیرش FCM بدون تحویل گوشی؛ تصویر در inbox. جزئیات نتیجه را کنار `NOTIFICATION_TEST_REPORT.md` ثبت کنید. force-stop دستی Android می‌تواند دریافت را تا بازکردن دوباره متوقف کند؛ آن را با تضمین ارسال اشتباه نگیرید.

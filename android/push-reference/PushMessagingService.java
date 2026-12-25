package ir.nazarabadshop.push;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

/** Replace MainActivity.class and R.drawable.ic_stat_notification with your app's values. */
public class PushMessagingService extends FirebaseMessagingService {
  @Override public void onNewToken(@NonNull String token){
    // A package-scoped broadcast; Activity registers RECEIVER_NOT_EXPORTED while alive.
    // Activity.onResume must also call FirebaseMessaging.getInstance().getToken(),
    // so refresh while the WebView was closed is not lost. Never log the token.
    sendBroadcast(new Intent(getPackageName()+".PUSH_TOKEN_CHANGED").setPackage(getPackageName()).putExtra("token",token));
  }
  @Override public void onMessageReceived(@NonNull RemoteMessage message){
    String id=message.getData().get("notificationId"),role=message.getData().get("role");
    if(id==null||!id.matches("[0-9]{1,16}")||role==null||!role.matches("customer|seller|courier"))return;
    // FCM notification+data: Android displays background messages automatically;
    // this callback displays foreground messages only. Never display from JS too.
    if(message.getNotification()==null)return;
    NotificationManager manager=getSystemService(NotificationManager.class);
    if(Build.VERSION.SDK_INT>=26)manager.createNotificationChannel(new NotificationChannel("nazarabad_shop","اعلان‌های نظرآباد شاپ",NotificationManager.IMPORTANCE_HIGH));
    Intent open=getPackageManager().getLaunchIntentForPackage(getPackageName());
    if(open==null)return;
    open.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
    open.setData(android.net.Uri.parse("nazarabad-internal://notification/"+role+"/"+id));
    open.putExtra("notificationId",id).putExtra("role",role);
    PendingIntent tap=PendingIntent.getActivity(this,0,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    // Fixed local icon must be replaced with a proper white silhouette in the APK.
    NotificationCompat.Builder notification=new NotificationCompat.Builder(this,"nazarabad_shop")
      .setSmallIcon(getApplicationInfo().icon).setContentTitle(message.getNotification().getTitle())
      .setContentText(message.getNotification().getBody()).setStyle(new NotificationCompat.BigTextStyle().bigText(message.getNotification().getBody()))
      .setContentIntent(tap).setAutoCancel(true).setPriority(NotificationCompat.PRIORITY_HIGH);
    // Stable tag replaces duplicates from at-least-once transport retries.
    try {manager.notify("notice-"+id,0,notification.build());}catch(SecurityException ignored){/* inbox remains available */}
  }
}

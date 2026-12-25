package ir.nazarabadshop.push;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.google.firebase.messaging.FirebaseMessaging;
import org.json.JSONObject;
import java.security.SecureRandom;
import java.util.Set;
import java.util.UUID;

/** Requires AndroidX WebKit. Do NOT replace with unrestricted addJavascriptInterface. */
public final class NazarabadPushBridge {
  public static final int PERMISSION_REQUEST = 7401;
  private static final Set<String> ORIGINS = Set.of(
    "https://my.nazarabadshop.ir", "https://sel.nazarabadshop.ir",
    "https://cor.nazarabadshop.ir", "https://admin.nazarabadshop.ir");
  private final Activity activity;
  private final WebView web;
  private final SharedPreferences prefs;
  private String token = "";
  private JSONObject initialClick;

  public NazarabadPushBridge(Activity activity, WebView web) {
    this.activity=activity; this.web=web;
    prefs=activity.getSharedPreferences("nazarabad_push_private",Activity.MODE_PRIVATE);
    if(!prefs.contains("deviceId")) {
      byte[] bytes=new byte[32]; new SecureRandom().nextBytes(bytes);
      StringBuilder secret=new StringBuilder(); for(byte b:bytes)secret.append(String.format("%02x",b & 255));
      prefs.edit().putString("deviceId",UUID.randomUUID().toString()).putString("deviceSecret",secret.toString()).apply();
    }
    if(!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return;
    WebViewCompat.addWebMessageListener(web,"NazarabadPushHost",ORIGINS,(view,message,origin,isMainFrame,reply)->{
      if(!isMainFrame || !ORIGINS.contains(origin.toString()) || !trusted())return;
      if("permission".equals(message.getData()) && Build.VERSION.SDK_INT>=33)
        ActivityCompat.requestPermissions(activity,new String[]{Manifest.permission.POST_NOTIFICATIONS},PERMISSION_REQUEST);
      // No access tokens, private keys, arbitrary URLs, or account IDs cross this channel.
    });
    FirebaseMessaging.getInstance().getToken().addOnSuccessListener(value->{token=value;publish("nazarabad:push-token");});
  }
  private boolean trusted(){
    try {android.net.Uri uri=android.net.Uri.parse(web.getUrl());return ORIGINS.contains(uri.getScheme()+"://"+uri.getAuthority());}
    catch(Exception ignored){return false;}
  }
  private String permission(){
    return Build.VERSION.SDK_INT<33 || ContextCompat.checkSelfPermission(activity,Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED?"granted":"denied";
  }
  /** Call from the existing WebViewClient.onPageFinished, never replace its existing routing. */
  public void onPageReady(){publish("nazarabad:push-token");}
  public void onPermissionResult(){publish("nazarabad:push-permission");}
  /** Call on main thread from app's local token-refresh receiver while activity is running. */
  public void onTokenChanged(String value){token=value;publish("nazarabad:push-token-changed");}
  private void publish(String event){
    activity.runOnUiThread(()->{
      if(!trusted() || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER))return;
      try {
        JSONObject device=new JSONObject().put("deviceId",prefs.getString("deviceId", "")).put("deviceSecret",prefs.getString("deviceSecret", "")).put("token",token);
        String origin=android.net.Uri.parse(web.getUrl()).getScheme()+"://"+android.net.Uri.parse(web.getUrl()).getAuthority();
        String js="(function(){if(window!==top||location.origin!=="+JSONObject.quote(origin)+")return;"
          +"var device="+JSONObject.quote(device.toString())+",permission="+JSONObject.quote(permission())+",click="+JSONObject.quote(initialClick==null?"":initialClick.toString())+";"
          +"window.NazarabadPush={isAvailable:function(){return true},getToken:function(){return device},getPermissionStatus:function(){return permission},requestPermission:function(){NazarabadPushHost.postMessage('permission')},getInitialNotification:function(){var c=click;click='';return c},onAuthChanged:function(state){var d=JSON.parse(state);window.dispatchEvent(new CustomEvent('nazarabad:push-auth',{detail:d}));window.dispatchEvent(new CustomEvent(d.loggedIn?'nazarabad:push-login':'nazarabad:push-logout',{detail:d}))}};"
          +"window.dispatchEvent(new Event("+JSONObject.quote(event)+"));"
          +(initialClick==null?"":"window.dispatchEvent(new CustomEvent('nazarabad:notification-click',{detail:JSON.parse(click)}));")+"})();";
        web.evaluateJavascript(js,null);initialClick=null;
      }catch(Exception ignored){/* no token/secret logging */}
    });
  }
  /** Call from Activity.onCreate AND onNewIntent. Never navigate to an Intent URL. */
  public void handleIntent(Intent intent){
    if(intent==null)return;
    String id=intent.getStringExtra("notificationId"),role=intent.getStringExtra("role");
    if(id==null||!id.matches("[0-9]{1,16}")||role==null||!role.matches("customer|seller|courier"))return;
    try {initialClick=new JSONObject().put("notificationId",id).put("role",role);publish("nazarabad:push-token");}catch(Exception ignored){}
    intent.removeExtra("notificationId");intent.removeExtra("role");
  }
}

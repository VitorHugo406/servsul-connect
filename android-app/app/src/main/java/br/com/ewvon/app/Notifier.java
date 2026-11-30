package br.com.ewvon.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.Rect;
import android.graphics.RectF;
import android.os.Build;
import android.service.notification.StatusBarNotification;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import androidx.core.content.LocusIdCompat;
import androidx.core.content.pm.ShortcutInfoCompat;
import androidx.core.content.pm.ShortcutManagerCompat;
import androidx.core.graphics.drawable.IconCompat;
import java.util.Collections;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;

/** Builds the native notifications (messages, notices, birthdays and the incoming-call screen). */
final class Notifier {
    static final String CH_SERVICE = "servico", CH_MSG = "mensagens", CH_NOTICE = "avisos", CH_CALL = "chamadas";
    private Notifier() { }

    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        NotificationChannel s = new NotificationChannel(CH_SERVICE, "Conexão do ewvon", NotificationManager.IMPORTANCE_MIN);
        s.setDescription("Mantém o app conectado para receber mensagens e ligações."); s.setShowBadge(false);
        NotificationChannel m = new NotificationChannel(CH_MSG, "Mensagens", NotificationManager.IMPORTANCE_HIGH);
        NotificationChannel a = new NotificationChannel(CH_NOTICE, "Avisos e aniversários", NotificationManager.IMPORTANCE_HIGH);
        NotificationChannel k = new NotificationChannel(CH_CALL, "Ligações", NotificationManager.IMPORTANCE_HIGH);
        k.setSound(null, null); k.enableVibration(false); k.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);   // the ringer plays the sound itself, non-stop
        nm.createNotificationChannel(s); nm.createNotificationChannel(m); nm.createNotificationChannel(a); nm.createNotificationChannel(k);
    }

    static PendingIntent open(Context c, String url, int code) {
        Intent i = new Intent(c, AppActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra("url", url == null ? "/" : url);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static Notification foreground(Context c) {
        channels(c);
        return new NotificationCompat.Builder(c, CH_SERVICE).setSmallIcon(R.drawable.ic_stat).setContentTitle("ewvon conectado")
                .setContentText("Recebendo mensagens e ligações").setOngoing(true).setPriority(NotificationCompat.PRIORITY_MIN)
                .setContentIntent(open(c, "/", 1)).build();
    }

    private static Bitmap fetch(String url) {
        if (url == null || !url.startsWith("https://")) return null;
        try {
            HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection(); h.setConnectTimeout(4000); h.setReadTimeout(4000);
            return BitmapFactory.decodeStream(h.getInputStream());
        } catch (Exception e) { return null; }
    }

    /** Round crop for avatars (the conversation icon and the sender's photo). */
    private static Bitmap circle(Bitmap src) {
        if (src == null) return null;
        int n = Math.min(src.getWidth(), src.getHeight());
        Bitmap out = Bitmap.createBitmap(n, n, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(out); Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        cv.drawOval(new RectF(0, 0, n, n), p);
        p.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_IN));
        int l = (src.getWidth() - n) / 2, t = (src.getHeight() - n) / 2;
        cv.drawBitmap(src, new Rect(l, t, l + n, t + n), new Rect(0, 0, n, n), p);
        return out;
    }

    /** Chat messages look like WhatsApp: a conversation notification (the person's or group's photo with the app
     *  badge, the conversation name as title, "Sender: message" lines that pile up per conversation). Android 11+
     *  only shows that layout for notifications tied to a long-lived sharing shortcut, so one is pushed per chat. */
    static void showMessage(Context c, JSONObject e, String title, String body, String tag, String url, String icon) {
        channels(c);
        String sender = e.optString("sender", "");
        boolean isGroup = !sender.isEmpty();
        String text = body;
        if (isGroup) { String first = sender.split(" ")[0] + ": "; if (text.startsWith(first)) text = text.substring(first.length()); }
        Bitmap av = circle(fetch(icon));
        IconCompat convIcon = av != null ? IconCompat.createWithBitmap(av) : IconCompat.createWithResource(c, R.mipmap.ic_launcher);
        Person me = new Person.Builder().setName("Você").setKey("me").build();
        Person from = new Person.Builder().setName(isGroup ? sender : title).setKey(isGroup ? "s:" + sender : tag)
                .setIcon(isGroup ? null : convIcon).setImportant(true).build();
        int id = tag.hashCode();
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);

        // keep the earlier lines of this chat (like WhatsApp: "3 novas mensagens")
        NotificationCompat.MessagingStyle style = null;
        if (Build.VERSION.SDK_INT >= 23) {
            for (StatusBarNotification sb : nm.getActiveNotifications()) {
                if (sb.getId() == id) { style = NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(sb.getNotification()); break; }
            }
        }
        if (style == null) style = new NotificationCompat.MessagingStyle(me);
        style.setGroupConversation(isGroup);
        if (isGroup) style.setConversationTitle(title);
        style.addMessage(new NotificationCompat.MessagingStyle.Message(text, System.currentTimeMillis(), from));
        while (style.getMessages().size() > 8) style.getMessages().remove(0);

        Intent open = new Intent(c, AppActivity.class).setAction(Intent.ACTION_VIEW)
                .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra("url", url == null ? "/" : url);
        try {
            ShortcutInfoCompat sc = new ShortcutInfoCompat.Builder(c, tag).setShortLabel(title).setLongLived(true)
                    .setIcon(convIcon).setIntent(open).setLocusId(new LocusIdCompat(tag))
                    .setCategories(Collections.singleton("br.com.ewvon.app.category.CHAT"))
                    .setPerson(isGroup ? new Person.Builder().setName(title).setKey(tag).setIcon(convIcon).build() : from).build();
            ShortcutManagerCompat.pushDynamicShortcut(c, sc);
        } catch (Exception ignored) { }

        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_MSG)
                .setSmallIcon(R.drawable.ic_stat).setStyle(style).setShortcutId(tag).setLocusId(new LocusIdCompat(tag))
                .setCategory(NotificationCompat.CATEGORY_MESSAGE).setAutoCancel(true).setOnlyAlertOnce(false)
                .setPriority(NotificationCompat.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL)
                .setContentIntent(open(c, url, id)).setColor(0xFF2F3CFF);
        if (Build.VERSION.SDK_INT < 30 && av != null) b.setLargeIcon(av);   // older Android: photo beside the text
        nm.notify(id, b.build());
    }

    static void show(Context c, String kind, String title, String body, String tag, String url, String icon) {
        channels(c);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, "message".equals(kind) ? CH_MSG : CH_NOTICE)
                .setSmallIcon(R.drawable.ic_stat).setContentTitle(title).setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body)).setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL)
                .setContentIntent(open(c, url, tag == null ? 2 : tag.hashCode())).setColor(0xFF2F3CFF);
        Bitmap bm = fetch(icon); if (bm != null) b.setLargeIcon(bm);
        ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).notify(tag == null ? (int) System.nanoTime() : tag.hashCode(), b.build());
    }

    static void showCall(Context c, String callId, String title, String body, String url, String icon) {
        channels(c);
        Intent decline = new Intent(c, CallRinger.Receiver.class).setAction("br.com.ewvon.app.DECLINE").putExtra("callId", callId);
        PendingIntent dp = PendingIntent.getBroadcast(c, callId.hashCode(), decline, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent answer = open(c, url, callId.hashCode() + 1);   // "Atender": joins the call
        String pre = url + (url.contains("?") ? "&" : "?") + "pre=1";
        PendingIntent ring = open(c, pre, callId.hashCode() + 2);     // lock-screen / tap: opens the incoming-call screen, never answers by itself
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_CALL)
                .setSmallIcon(R.drawable.ic_stat).setContentTitle(title).setContentText(body).setCategory(NotificationCompat.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_MAX).setOngoing(true).setAutoCancel(false).setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setFullScreenIntent(ring, true).setContentIntent(ring).setColor(0xFF16A34A)
                ;
        // War Room alert: "Ciente" confirms without opening the app (same endpoint as "Recusar"; the server recognises the wr- id), "Visualizar" opens the room.
        if (callId.startsWith("wr-")) b.addAction(0, "Ciente", dp).addAction(0, "Visualizar", answer);
        else b.addAction(0, "Atender", answer).addAction(0, "Recusar", dp);
        Bitmap bm = fetch(icon); if (bm != null) b.setLargeIcon(bm);
        ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).notify(callId.hashCode(), b.build());
    }
}

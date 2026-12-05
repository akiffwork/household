package com.akiffwork.rumah;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

/** Watches notifications for bank payments (RM amount + a "paid" word) and passes them to Rumah. Nothing else leaves the phone. */
public class PayListener extends NotificationListenerService {
    // Chat apps: a friend writing "dah bayar RM50" is not a payment.
    private static final Set<String> SKIP = new HashSet<>(Arrays.asList(
            "com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger", "org.thunderdog.challegram",
            "com.facebook.orca", "com.facebook.katana", "com.instagram.android", "com.discord",
            "com.google.android.gm", "com.microsoft.office.outlook", "com.android.chrome", "com.chrome.beta",
            "com.google.android.apps.dynamite", "jp.naver.line.android", "com.viber.voip", "com.tencent.mm"));
    private final Map<String, Long> recent = new LinkedHashMap<>();
    private android.database.ContentObserver shots;

    // Payment screenshots are watched only while notification access is on (this service is running).
    @Override public void onListenerConnected() { try { if (shots == null) shots = Shot.watch(this); } catch (Exception ignored) { } }
    @Override public void onListenerDisconnected() { if (shots != null) { getContentResolver().unregisterContentObserver(shots); shots = null; } }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            String pkg = sbn.getPackageName();
            if (pkg.equals(getPackageName()) || pkg.startsWith("org.chromium.webapk") || pkg.startsWith("com.android.chrome") || SKIP.contains(pkg) || sbn.isOngoing()) return;
            if (!Pay.linked(this)) return;
            Notification n = sbn.getNotification();
            if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
            Bundle x = n.extras;
            CharSequence title = x.getCharSequence(Notification.EXTRA_TITLE);
            CharSequence big = x.getCharSequence(Notification.EXTRA_BIG_TEXT);
            CharSequence text = big != null ? big : x.getCharSequence(Notification.EXTRA_TEXT);
            String all = ((title == null ? "" : title + " ") + (text == null ? "" : text)).replaceAll("\\s+", " ").trim();
            if (all.isEmpty() || !Pay.RM.matcher(all).find() || !Pay.PAID.matcher(all).find()) return;
            // Rumah's own "Log RM x at y? Tap to add it to Rumah" alert (shown by Chrome or the old installed web app).
            if (all.contains("to Rumah") || all.startsWith("Log RM")) return;
            // Social posts and shares ("sent you a post", "shared a reel") are not payments.
            if (Pay.SOCIAL.matcher(all).find()) return;
            if (Pay.PROMO.matcher(all).find()) return;
            String label = pkg;
            try { label = String.valueOf(getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(pkg, 0))); } catch (Exception ignored) { }
            Pay.seen(this, pkg, label);
            if (!Pay.watched(this, pkg, label)) return;
            if (seen(pkg + "|" + all)) return;
            final String q = "t=" + Pay.enc(all.length() > 400 ? all.substring(0, 400) : all) + "&app=" + Pay.enc(pkg);
            new Thread(() -> Pay.send(getApplicationContext(), q)).start();
        } catch (Exception ignored) { }
    }

    // Banks often post the same notification twice (or update it). Send each text once per 10 minutes.
    private synchronized boolean seen(String k) {
        long now = System.currentTimeMillis();
        recent.entrySet().removeIf(e -> now - e.getValue() > 600000);
        if (recent.containsKey(k)) return true;
        recent.put(k, now);
        return false;
    }
}

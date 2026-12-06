package com.akiffwork.rumah;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.format.DateUtils;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Auto-log setup: link this phone (from Rumah's Auto-log screen), allow notification access, send a test. */
public class PayLinkActivity extends Activity {
    private LinearLayout box;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        take(getIntent());
        ScrollView sv = new ScrollView(this);
        box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int p = dp(22);
        box.setPadding(p, dp(28), p, p);
        sv.addView(box);
        setContentView(sv);
    }

    @Override
    protected void onNewIntent(Intent i) { super.onNewIntent(i); take(i); }

    @Override
    protected void onResume() {
        super.onResume();
        // Samsung and others stop the listener after updates or long sleeps; ask Android to start it again.
        if (allowed() && Build.VERSION.SDK_INT >= 24) try { android.service.notification.NotificationListenerService.requestRebind(new ComponentName(this, PayListener.class)); } catch (Exception ignored) { }
        draw();
    }
    private boolean noSleep() { android.os.PowerManager pm = (android.os.PowerManager) getSystemService(POWER_SERVICE); return pm == null || pm.isIgnoringBatteryOptimizations(getPackageName()); }

    private void take(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u == null) return;
        String k = u.getQueryParameter("k"), base = u.getQueryParameter("u");
        if (k != null && !k.isEmpty() && base != null && base.startsWith("https://")) Pay.link(this, k, base);
    }

    private boolean allowed() {
        String on = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
        return on != null && on.contains(new ComponentName(this, PayListener.class).flattenToString());
    }

    private void draw() {
        box.removeAllViews();
        text("Auto-log payments", 26, true, getColor(R.color.ink));
        text("When you pay with MAE, TNG, CIMB, RHB or any bank app, Rumah catches the payment notification and puts it under \"Payments to log\". You only pick the category. Chats and other notifications are ignored.", 16, false, getColor(R.color.muted));
        boolean linked = Pay.linked(this), ok = allowed();
        step("1", "Linked to your Rumah", linked ? "Done." : "Open Rumah, then Money, Spending, Auto-log, and tap \"Connect this app\".", linked);
        step("2", "Notification access", ok ? "Allowed." : "Tap the button, find Rumah auto-log and switch it on.", ok);
        if (!ok) {
            button("Allow notification access", true, v -> startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)));
            if (Build.VERSION.SDK_INT >= 33) {
                text("If Android says \"Restricted setting\": tap the button below, then the ⋮ menu at the top, then \"Allow restricted settings\". Come back and try again.", 14, false, getColor(R.color.muted));
                button("Open app info", false, v -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))));
            }
        }
        if (ok && !noSleep()) {
            text("Your phone may put Rumah to sleep and miss payments. Tap below and choose Allow (or set battery to Unrestricted).", 14, false, getColor(R.color.muted));
            button("Keep Rumah awake for payments", true, v -> {
                try { startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()))); }
                catch (Exception e) { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); }
            });
        }
        if (linked) {
            String last = Pay.prefs(this).getString("last", "");
            long at = Pay.prefs(this).getLong("lastAt", 0);
            if (!last.isEmpty()) text("Last sent " + DateUtils.getRelativeTimeSpanString(at) + ": " + last, 14, false, getColor(R.color.muted));
            button("Send a test payment", ok, v -> {
                v.setEnabled(false);
                new Thread(() -> {
                    String r = Pay.send(getApplicationContext(), "amt=1&to=" + Pay.enc("Test payment"));
                    runOnUiThread(() -> { v.setEnabled(true); draw(); android.widget.Toast.makeText(this, "ok".equals(r) ? "Sent. Check Payments to log in Rumah." : "Rumah said: " + r, android.widget.Toast.LENGTH_LONG).show(); });
                }).start();
            });
        }
        shots(linked && ok);
        apps();
        button("Back to Rumah", false, v -> {
            Intent i = getPackageManager().getLaunchIntentForPackage(getPackageName());
            if (i != null) startActivity(i);
            finish();
        });
    }

    // Payment screenshots: read on the phone; only the amount, shop name and reference are sent.
    private void shots(boolean ready) {
        text("Payment screenshots", 19, true, getColor(R.color.ink));
        text("Take a screenshot of a \"Successful\" payment page and Rumah adds it to Payments to log. The text is read on this phone; the picture is never uploaded. If the bank also sends a notification for the same payment, you get it once.", 14, false, getColor(R.color.muted));
        android.widget.Switch sw = new android.widget.Switch(this);
        sw.setText("Read payment screenshots"); sw.setTextSize(16); sw.setTextColor(getColor(R.color.ink));
        sw.setEnabled(ready);
        sw.setChecked(Shot.on(this) && Shot.allowed(this));
        sw.setOnCheckedChangeListener((b, on) -> {
            Shot.set(this, on);
            if (on && !Shot.allowed(this)) requestPermissions(new String[]{Shot.permission()}, 7);
        });
        sw.setPadding(0, dp(10), 0, dp(10));
        box.addView(sw);
        if (Shot.on(this) && !Shot.allowed(this)) {
            text("Rumah needs photo access to see new screenshots. Choose \"Allow all\" (\"Select photos\" can't see new screenshots).", 14, false, getColor(R.color.muted));
            button("Allow photo access", true, v -> {
                if (shouldShowRequestPermissionRationale(Shot.permission()) || Pay.prefs(this).getBoolean("askedPhotos", false) == false) { Pay.prefs(this).edit().putBoolean("askedPhotos", true).apply(); requestPermissions(new String[]{Shot.permission()}, 7); }
                else startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
            });
        }
        if (!ready) text("Finish steps 1 and 2 first.", 14, false, getColor(R.color.muted));
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] p, int[] r) { super.onRequestPermissionsResult(code, p, r); draw(); }

    // Apps that showed money-looking notifications. Banks and e-wallets are on by default; the person can change any of them.
    private void apps() {
        java.util.Map<String, ?> all = Pay.prefs(this).getAll();
        java.util.List<String> pkgs = new java.util.ArrayList<>();
        for (String k : all.keySet()) if (k.startsWith("s:")) pkgs.add(k.substring(2));
        text("Apps to watch", 19, true, getColor(R.color.ink));
        if (pkgs.isEmpty()) { text("Bank and e-wallet apps (MAE, CIMB, RHB, TNG, Boost, BigPay and others) are watched by themselves. Any app that shows an RM payment will be listed here so you can switch it on or off.", 14, false, getColor(R.color.muted)); return; }
        java.util.Collections.sort(pkgs, (a, b) -> String.valueOf(all.get("s:" + a)).compareToIgnoreCase(String.valueOf(all.get("s:" + b))));
        text("Only switched-on apps are sent to Rumah. Banks and e-wallets start on, everything else starts off.", 14, false, getColor(R.color.muted));
        for (String pkg : pkgs) {
            String label = String.valueOf(all.get("s:" + pkg));
            android.widget.Switch sw = new android.widget.Switch(this);
            sw.setText(label); sw.setTextSize(16); sw.setTextColor(getColor(R.color.ink));
            sw.setChecked(Pay.watched(this, pkg, label));
            sw.setOnCheckedChangeListener((b, on) -> Pay.setWatched(this, pkg, on));
            sw.setPadding(0, dp(10), 0, dp(10));
            box.addView(sw);
        }
    }

    private void step(String n, String title, String sub, boolean done) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(0, dp(18), 0, 0);
        TextView dot = new TextView(this);
        dot.setText(done ? "✓" : n);
        dot.setGravity(Gravity.CENTER);
        dot.setTextColor(done ? Color.WHITE : getColor(R.color.brand));
        dot.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable g = new GradientDrawable();
        g.setShape(GradientDrawable.OVAL);
        g.setColor(done ? 0xFF6F9572 : Color.TRANSPARENT);
        g.setStroke(dp(2), done ? 0xFF6F9572 : getColor(R.color.brand));
        dot.setBackground(g);
        row.addView(dot, new LinearLayout.LayoutParams(dp(30), dp(30)));
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(14), 0, 0, 0);
        TextView t = new TextView(this); t.setText(title); t.setTextSize(17); t.setTypeface(Typeface.DEFAULT_BOLD); t.setTextColor(getColor(R.color.ink));
        TextView s = new TextView(this); s.setText(sub); s.setTextSize(15); s.setTextColor(getColor(R.color.muted));
        col.addView(t); col.addView(s);
        row.addView(col, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
        box.addView(row);
    }

    private void text(String s, int size, boolean bold, int color) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(size); t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(0, dp(10), 0, 0);
        t.setLineSpacing(0, 1.2f);
        box.addView(t);
    }

    private void button(String label, boolean main, View.OnClickListener on) {
        Button b = new Button(this);
        b.setText(label); b.setAllCaps(false); b.setTextSize(16);
        b.setTextColor(main ? Color.WHITE : getColor(R.color.ink));
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(26));
        g.setColor(main ? getColor(R.color.brand) : Color.WHITE);
        if (!main) g.setStroke(dp(1), 0xFFEADCCD);
        b.setBackground(g);
        b.setOnClickListener(on);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(52));
        lp.topMargin = dp(14);
        box.addView(b, lp);
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
}

package com.akiffwork.rumah;

import android.content.Context;
import android.content.SharedPreferences;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/** The person's private payment link, and sending payment text to it (with a small retry queue for when offline). */
final class Pay {
    static final String PREFS = "pay";
    // Same words the Rumah server accepts: money going out, in English and Malay.
    static final Pattern RM = Pattern.compile("(RM|MYR)\\s?[0-9][0-9,]*(\\.[0-9]{1,2})?|[0-9][0-9,]*(\\.[0-9]{1,2})?\\s?(MYR|RM)\\b", Pattern.CASE_INSENSITIVE);
    static final Pattern PAID = Pattern.compile("paid|payment|sent|spent|purchase|debited|deducted|charged|transaction|pembayaran|bayaran|dibayar|transfer|pindahan|duitnow", Pattern.CASE_INSENSITIVE);
    private static final String SEP = "\u001e";
    // Apps whose name looks like a bank or e-wallet are watched by default. Anything else must be switched on by hand.
    static final Pattern SOCIAL = Pattern.compile("sent you|sent a|shared|a post|a reel|a photo|a video|a link|a message|replied|mentioned|liked|commented", Pattern.CASE_INSENSITIVE);
    static final Pattern PROMO = Pattern.compile("\\b(deals?|vouchers?|promos?|promotions?|coupons?|discounts?|offers?|flash sale|claim|redeem|grab (it|yours|now)|use it|shop now|limited time|free (gift|shipping|delivery))\\b|\\d+\\s?% off", Pattern.CASE_INSENSITIVE);
    static final Pattern FIN = Pattern.compile("bank|maybank|\\bmae\\b|m2u|cimb|octo|rhb|public ?bank|pbe|hong ?leong|hlb|connect|ambank|amonline|bsn|islam|muamalat|affin|alliance|ocbc|uob|hsbc|standard chartered|agro|rakyat|bank ?rakyat|touch ?'?n ?go|tng|ewallet|e-wallet|boost|bigpay|wise|setel|mcash|duitnow|gxbank|gx bank|aeon|ryt|kaf|al rajhi|sc mobile|citi|maybank", Pattern.CASE_INSENSITIVE);

    /** Whether payment notifications from this app are sent to Rumah. */
    static boolean watched(Context c, String pkg, String label) {
        SharedPreferences p = prefs(c);
        if (p.contains("w:" + pkg)) return p.getBoolean("w:" + pkg, false);
        return FIN.matcher(label == null ? "" : label).find();
    }
    static void setWatched(Context c, String pkg, boolean on) { prefs(c).edit().putBoolean("w:" + pkg, on).apply(); }

    /** Remembers apps that showed money-looking notifications, so the person can switch them on or off. */
    static void seen(Context c, String pkg, String label) { prefs(c).edit().putString("s:" + pkg, label == null ? pkg : label).apply(); }

    private Pay() {}

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
    static String key(Context c) { return prefs(c).getString("k", ""); }
    static String base(Context c) { return prefs(c).getString("u", ""); }
    static boolean linked(Context c) { return !key(c).isEmpty() && base(c).startsWith("https://"); }

    static void link(Context c, String k, String u) { prefs(c).edit().putString("k", k).putString("u", u).apply(); }

    static void lastResult(Context c, String what) {
        prefs(c).edit().putString("last", what).putLong("lastAt", System.currentTimeMillis()).apply();
    }

    /** Sends one payment text, then anything still waiting. Call off the main thread. */
    static synchronized String send(Context c, String query) {
        List<String> queue = new ArrayList<>();
        String waiting = prefs(c).getString("queue", "");
        if (!waiting.isEmpty()) for (String q : waiting.split(SEP)) if (!q.isEmpty()) queue.add(q);
        if (query != null) queue.add(query);
        List<String> left = new ArrayList<>();
        String result = "";
        for (String q : queue) {
            try { result = get(base(c) + "?k=" + enc(key(c)) + "&src=Rumah%20app&" + q); }
            catch (Exception e) { left.add(q); result = "offline, will retry"; }
        }
        while (left.size() > 20) left.remove(0);
        prefs(c).edit().putString("queue", String.join(SEP, left)).apply();
        lastResult(c, result);
        return result;
    }

    static String enc(String s) {
        try { return URLEncoder.encode(s, "UTF-8"); } catch (Exception e) { return ""; }
    }

    private static String get(String url) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setConnectTimeout(15000);
        h.setReadTimeout(15000);
        try {
            int code = h.getResponseCode();
            InputStream in = code < 400 ? h.getInputStream() : h.getErrorStream();
            byte[] buf = new byte[512];
            int n = in == null ? 0 : in.read(buf);
            String body = n > 0 ? new String(buf, 0, n, StandardCharsets.UTF_8).trim() : "";
            if (code >= 500) throw new Exception("server " + code);
            return body.isEmpty() ? ("HTTP " + code) : body;
        } finally { h.disconnect(); }
    }
}

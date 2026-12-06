package com.akiffwork.rumah;

import android.Manifest;
import android.content.ContentUris;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.ContentObserver;
import android.database.Cursor;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;

import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Payment screenshots: when a new screenshot appears, read its text on the phone (ML Kit, offline)
 * and, if it is a successful payment receipt, send the amount and who was paid to Rumah.
 * The picture itself never leaves the phone.
 */
final class Shot {
    static final String PREF = "shots";
    private static final Pattern OK = Pattern.compile("\\b(successful(ly)?|success|berjaya|transaction (completed|approved)|payment (completed|received|approved)|approved)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern MONEY_IN = Pattern.compile("\\b(you('ve| have)? received|received from|money in|duit masuk|diterima daripada|top[- ]?up|reload|cash ?back)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern AMT = Pattern.compile("(?:RM|MYR)\\s?([0-9][0-9,]*(?:\\.[0-9]{1,2})?)|([0-9][0-9,]*\\.[0-9]{2})\\s?(?:MYR|RM)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern L_AMT = Pattern.compile("^(amount|total( amount)?|jumlah|amaun|amount paid|you paid|payment amount)\\s*:?$", Pattern.CASE_INSENSITIVE);
    private static final Pattern L_TO = Pattern.compile("^(to|paid to|pay to|transfer to|recipient( name)?|merchant( name)?|payee|beneficiary( name)?|kepada|penerima|nama penerima|bayar kepada|peniaga|receiver)\\s*:?$", Pattern.CASE_INSENSITIVE);
    private static final Pattern L_REF = Pattern.compile("^(reference( id| no\\.?| number)?|ref( id| no\\.?)?|transaction (id|ref(erence)?( no\\.?)?)|no\\.? rujukan|rujukan|invoice no\\.?)\\s*:?$", Pattern.CASE_INSENSITIVE);
    private static final Pattern TO_IN = Pattern.compile("\\b(?:to|at|kepada)\\s+([A-Za-z0-9][^.,]{1,50}?)(?=\\s+(?:on|pada|via|ref)\\b|[.,]|$)", Pattern.CASE_INSENSITIVE);
    private static final Pattern NOT_NAME = Pattern.compile("^(your|you|my|anda|[0-9 *x-]{6,}$)", Pattern.CASE_INSENSITIVE);

    private Shot() {}

    static boolean on(Context c) { return Pay.prefs(c).getBoolean(PREF, false); }
    static void set(Context c, boolean v) { Pay.prefs(c).edit().putBoolean(PREF, v).apply(); }

    static String permission() { return Build.VERSION.SDK_INT >= 33 ? Manifest.permission.READ_MEDIA_IMAGES : Manifest.permission.READ_EXTERNAL_STORAGE; }
    static boolean allowed(Context c) {
        if (c.checkSelfPermission(permission()) == PackageManager.PERMISSION_GRANTED) return true;
        // Android 14 "Select photos" access does not see new screenshots.
        return false;
    }

    /** Watches the photo library while the notification listener runs. */
    static ContentObserver watch(Context c) {
        Handler h = new Handler(Looper.getMainLooper());
        ContentObserver o = new ContentObserver(h) {
            @Override public void onChange(boolean self, Uri uri) {
                if (!on(c) || !allowed(c) || !Pay.linked(c)) return;
                // Give the phone a moment to finish writing the file.
                h.removeCallbacksAndMessages(null);
                h.postDelayed(() -> check(c), 1500);
            }
        };
        c.getContentResolver().registerContentObserver(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, true, o);
        return o;
    }

    private static void check(Context c) {
        String[] cols = Build.VERSION.SDK_INT >= 29
                ? new String[]{MediaStore.Images.Media._ID, MediaStore.Images.Media.DISPLAY_NAME, MediaStore.Images.Media.DATE_ADDED, MediaStore.Images.Media.RELATIVE_PATH}
                : new String[]{MediaStore.Images.Media._ID, MediaStore.Images.Media.DISPLAY_NAME, MediaStore.Images.Media.DATE_ADDED, MediaStore.Images.Media.DATA};
        try (Cursor q = c.getContentResolver().query(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cols, null, null, MediaStore.Images.Media.DATE_ADDED + " DESC")) {
            if (q == null || !q.moveToFirst()) return;
            long id = q.getLong(0), added = q.getLong(2);
            String where = (q.getString(1) + " " + q.getString(3)).toLowerCase(Locale.ROOT);
            if (!where.contains("screenshot")) return;
            if (System.currentTimeMillis() / 1000 - added > 60) return;
            if (Pay.prefs(c).getLong("shotLast", -1) == id) return;
            Pay.prefs(c).edit().putLong("shotLast", id).apply();
            read(c, ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id));
        } catch (Exception ignored) { }
    }

    private static void read(Context c, Uri uri) {
        try {
            InputImage img = InputImage.fromFilePath(c, uri);
            TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS).process(img)
                    .addOnSuccessListener(t -> {
                        String q = parse(lines(t));
                        if (q == null) { Pay.lastResult(c, "screenshot: not a payment"); return; }
                        new Thread(() -> Pay.send(c.getApplicationContext(), q)).start();
                    })
                    .addOnFailureListener(e -> Pay.lastResult(c, "screenshot: could not read"));
        } catch (Exception e) { Pay.lastResult(c, "screenshot: could not open"); }
    }

    /** One entry per line of text, top to bottom, left to right. */
    static final class Line { final String s; final Rect r; Line(String s, Rect r) { this.s = s.trim(); this.r = r == null ? new Rect() : r; } }

    private static List<Line> lines(Text t) {
        List<Line> out = new ArrayList<>();
        for (Text.TextBlock b : t.getTextBlocks()) for (Text.Line l : b.getLines()) out.add(new Line(l.getText(), l.getBoundingBox()));
        out.sort((a, b) -> sameRow(a, b) ? Integer.compare(a.r.left, b.r.left) : Integer.compare(a.r.centerY(), b.r.centerY()));
        return out;
    }

    private static boolean sameRow(Line a, Line b) {
        int h = Math.max(8, Math.min(a.r.height(), b.r.height()));
        return Math.abs(a.r.centerY() - b.r.centerY()) < h * 0.6;
    }

    /** The value for a label: text to its right on the same row, else the line under it. */
    private static String after(List<Line> ls, Pattern label) {
        for (int i = 0; i < ls.size(); i++) {
            Line l = ls.get(i);
            if (!label.matcher(l.s).matches()) continue;
            for (Line o : ls) if (o != l && sameRow(o, l) && o.r.left > l.r.right && !o.s.isEmpty()) return o.s;
            for (int j = i + 1; j < ls.size(); j++) if (!sameRow(ls.get(j), l) && !ls.get(j).s.isEmpty()) return ls.get(j).s;
        }
        return "";
    }

    /** The amount for an Amount / Total label: on its row to the right, or in the next few lines. */
    private static String amountAfter(List<Line> ls) {
        for (int i = 0; i < ls.size(); i++) {
            Line l = ls.get(i);
            if (!L_AMT.matcher(l.s).matches()) continue;
            for (Line o : ls) if (o != l && sameRow(o, l) && o.r.left > l.r.right && !amount(o.s).isEmpty()) return amount(o.s);
            for (int j = i + 1; j < ls.size() && j <= i + 4; j++) if (!amount(ls.get(j).s).isEmpty()) return amount(ls.get(j).s);
        }
        return "";
    }

    private static String amount(String s) {
        Matcher m = AMT.matcher(s);
        if (!m.find()) return "";
        String v = m.group(1) != null ? m.group(1) : m.group(2);
        return v.replace(",", "");
    }

    /** Returns the query to send to Rumah, or null if this does not look like a successful payment. */
    static String parse(List<Line> ls) {
        StringBuilder all = new StringBuilder();
        for (Line l : ls) all.append(l.s).append('\n');
        String s = all.toString();
        if (!OK.matcher(s).find() || MONEY_IN.matcher(s).find() || Pay.PROMO.matcher(s).find()) return null;
        if (s.contains("Payments to log") || s.contains("Tap to add it to Rumah")) return null;
        // A notification shade screenshot holds other apps' prices too: without an Amount label,
        // only trust an amount on the same line as "Successful" or a paid word.
        String amt = amountAfter(ls);
        if (amt.isEmpty()) for (Line l : ls) if (OK.matcher(l.s).find() && !Pay.PROMO.matcher(l.s).find()) { amt = amount(l.s); if (!amt.isEmpty()) break; }
        if (amt.isEmpty()) for (Line l : ls) if (Pay.PAID.matcher(l.s).find() && !Pay.PROMO.matcher(l.s).find()) { amt = amount(l.s); if (!amt.isEmpty()) break; }
        if (amt.isEmpty()) { java.util.Set<String> all2 = new java.util.HashSet<>(); Matcher m = AMT.matcher(s); while (m.find()) all2.add((m.group(1) != null ? m.group(1) : m.group(2)).replace(",", "")); if (all2.size() == 1) amt = all2.iterator().next(); }
        if (amt.isEmpty()) return null;
        String to = after(ls, L_TO);
        if (to.isEmpty()) for (Line l : ls) if (!amount(l.s).isEmpty() && amount(l.s).equals(amt)) { Matcher m = TO_IN.matcher(l.s); if (m.find()) to = m.group(1).trim(); break; }
        if (NOT_NAME.matcher(to).find() || AMT.matcher(to).find()) to = "";
        if (to.length() > 60) to = to.substring(0, 60);
        String ref = after(ls, L_REF).replaceAll("[^A-Za-z0-9-]", "");
        if (ref.length() > 40) ref = ref.substring(0, 40);
        String t = "Paid RM " + amt + (to.isEmpty() ? "" : " to " + to) + " (screenshot)";
        return "amt=" + Pay.enc(amt) + "&to=" + Pay.enc(to) + "&t=" + Pay.enc(t) + (ref.isEmpty() ? "" : "&ref=" + Pay.enc(ref)) + "&shot=1";
    }
}

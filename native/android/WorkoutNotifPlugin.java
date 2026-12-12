package io.github.hassanabdelshafy21.lockin90;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** JS bridge for the workout notification: show(state), clear(), ask() for permission, and "action" events. */
@CapacitorPlugin(name = "WorkoutNotif", permissions = { @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notifications") })
public class WorkoutNotifPlugin extends Plugin {
    static WorkoutNotifPlugin inst;
    private static final String PREFS = "lockin_wo", KEY = "queue";

    @Override public void load() { inst = this; WorkoutService.appVisible = true; remindersChannel(getContext()); drain(); }
    @Override protected void handleOnResume() { super.handleOnResume(); WorkoutService.appVisible = true; drain(); }
    @Override protected void handleOnPause() { super.handleOnPause(); WorkoutService.appVisible = false; }
    @Override protected void handleOnDestroy() { if (inst == this) inst = null; super.handleOnDestroy(); }

    private static JSObject state(JSObject o) {
        WorkoutQueue Q = WorkoutService.Q;
        o.put("mode", WorkoutService.mode); o.put("endAt", WorkoutService.endAt); o.put("rest", Q == null ? 0 : Q.lastRest);
        return o;
    }
    private static org.json.JSONObject logJson(WorkoutQueue.Log l) {
        org.json.JSONObject o = new org.json.JSONObject();
        try { o.put("key", l.key); o.put("exId", l.id); o.put("kg", l.kg); o.put("reps", l.reps); o.put("at", l.at); o.put("typed", l.typed); o.put("skip", l.skip); } catch (org.json.JSONException ignored) { }
        return o;
    }

    /** A button was tapped (the notification has moved on already): tell the app now if it's open, else drain() does later. */
    static void emit(Context c, String id, WorkoutQueue.Log log, long at) {
        boolean live = inst != null && inst.getBridge() != null && WorkoutService.appVisible;
        if (!live) return; // the logs stay saved in the queue until the app comes back
        JSObject o = new JSObject(); o.put("id", id); o.put("at", at);
        if (log != null) { o.put("key", log.key); o.put("exId", log.id); o.put("kg", log.kg); o.put("reps", log.reps); o.put("typed", log.typed); o.put("skip", log.skip); log.sent = true; }
        inst.notifyListeners("action", state(o), true);
        WorkoutService.save(c);
    }

    /** The app is back: hand it every set logged, skipped or undone from the notification while it slept, with their times. */
    private void drain() {
        Context c = getContext();
        SharedPreferences legacy = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); // taps saved by the older version
        String old = legacy.getString(KEY, "");
        if (!old.isEmpty()) { legacy.edit().remove(KEY).apply(); for (String it : old.split(";")) { String[] kv = it.split(":"); if (kv.length == 2) { JSObject o = new JSObject(); o.put("id", kv[0]); try { o.put("at", Long.parseLong(kv[1])); } catch (NumberFormatException e) { continue; } notifyListeners("action", o, true); } } }
        WorkoutService.load(c);
        WorkoutQueue Q = WorkoutService.Q; if (Q == null) return;
        java.util.List<WorkoutQueue.Log> logs = Q.unsent();
        if (logs.isEmpty() && Q.undone.isEmpty()) return;
        org.json.JSONArray a = new org.json.JSONArray(); for (WorkoutQueue.Log l : logs) a.put(logJson(l));
        org.json.JSONArray u = new org.json.JSONArray(); for (String k : Q.undone) u.put(k);
        Q.undone.clear();
        JSObject o = new JSObject(); o.put("id", "drain"); o.put("logs", a.toString()); o.put("undone", u.toString());
        notifyListeners("action", state(o), true);
        WorkoutService.save(c);
    }

    /** The app's state: mode set | rest | over (workout, with the queue: the rest of the workout) or run | runpause | rundone. */
    @PluginMethod public void show(PluginCall call) {
        JSObject d = call.getData();
        String m = d.optString("mode", "set");
        WorkoutService.mode = "work".equals(m) ? "set" : m;
        WorkoutService.title = d.optString("title", "");
        WorkoutService.body = d.optString("body", "");
        if (d.has("endAt")) WorkoutService.endAt = d.optLong("endAt", 0);
        if (d.has("sndOn")) { WorkoutService.sndOn = d.optBoolean("sndOn", true); WorkoutService.sndLoud = d.optBoolean("sndLoud", false); WorkoutService.beep3 = d.optBoolean("beep3", true); WorkoutService.remind = d.optBoolean("remind", true); }
        if ("run".equals(WorkoutService.mode)) {
            try { WorkoutService.segs = new org.json.JSONArray(d.optString("segs", "[]")); } catch (org.json.JSONException e) { WorkoutService.segs = null; }
            WorkoutService.doneText = d.optString("done", ""); WorkoutService.segShown = -1; // a fresh list from the app: no buzz for it
            WorkoutService.Q = null; WorkoutService.qJson = "";
        } else WorkoutService.segs = null;
        if (d.has("queue")) {
            String q = d.optString("queue", "[]");
            WorkoutQueue Q = WorkoutService.parseQueue(q);
            Q.hardDone = d.optInt("hardDone", 0); Q.hardTotal = d.optInt("hardTotal", 0);
            Q.mode = WorkoutService.mode; Q.endAt = WorkoutService.endAt; Q.lastRest = d.optInt("restSec", 0);
            Q.undoKey = d.optString("undoKey", ""); Q.undoId = d.optString("undoId", ""); Q.undoHard = d.optBoolean("undoHard", true);
            WorkoutService.Q = Q; WorkoutService.qJson = q;
            WorkoutService.woName = d.optString("name", ""); WorkoutService.woT0 = d.optLong("t0", 0);
            if ("over".equals(WorkoutService.mode)) WorkoutService.overSince = System.currentTimeMillis();
            if (Q.items.isEmpty() && !"rest".equals(WorkoutService.mode)) { WorkoutService.mode = "done"; Q.mode = "done"; }
        }
        WorkoutService.apply(getContext());
        call.resolve();
    }

    /** Battery: is the app allowed to keep running in the background (so phones that close apps leave the workout alone)? */
    @PluginMethod public void battery(PluginCall call) {
        JSObject r = new JSObject();
        android.os.PowerManager pm = (android.os.PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        r.put("ignoring", pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName()));
        call.resolve(r);
    }
    @PluginMethod public void batteryAsk(PluginCall call) {
        try {
            android.content.Intent i = new android.content.Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, android.net.Uri.parse("package:" + getContext().getPackageName()));
            getActivity().startActivity(i); call.resolve();
        } catch (Exception e) {
            try { getActivity().startActivity(new android.content.Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); call.resolve(); } catch (Exception e2) { call.reject("no settings"); }
        }
    }

    @PluginMethod public void clear(PluginCall call) { WorkoutService.stop(getContext()); call.resolve(); }

    /** Share a PNG (base64 "data") through Android's share sheet, or save it to Pictures/Locked In ("save": true, Android 10+).
     *  The WebView has no Web Share API and ignores downloads, so share images go through here. */
    @PluginMethod public void shareImage(PluginCall call) {
        String data = call.getString("data", ""), name = call.getString("name", "locked-in.png").replaceAll("[^A-Za-z0-9._-]", "_"), text = call.getString("text", "");
        boolean save = Boolean.TRUE.equals(call.getBoolean("save", false));
        try {
            byte[] bytes = android.util.Base64.decode(data, android.util.Base64.DEFAULT);
            Context c = getContext();
            if (save) {
                if (Build.VERSION.SDK_INT < 29) { call.reject("old android"); return; }
                android.content.ContentValues v = new android.content.ContentValues();
                v.put(android.provider.MediaStore.Images.Media.DISPLAY_NAME, name);
                v.put(android.provider.MediaStore.Images.Media.MIME_TYPE, "image/png");
                v.put(android.provider.MediaStore.Images.Media.RELATIVE_PATH, "Pictures/Locked In");
                android.net.Uri uri = c.getContentResolver().insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                if (uri == null) { call.reject("no uri"); return; }
                try (java.io.OutputStream o = c.getContentResolver().openOutputStream(uri)) { o.write(bytes); }
                call.resolve(); return;
            }
            java.io.File dir = new java.io.File(c.getCacheDir(), "share"); dir.mkdirs();
            java.io.File f = new java.io.File(dir, name);
            try (java.io.FileOutputStream o = new java.io.FileOutputStream(f)) { o.write(bytes); }
            android.net.Uri uri = androidx.core.content.FileProvider.getUriForFile(c, c.getPackageName() + ".fileprovider", f);
            android.content.Intent send = new android.content.Intent(android.content.Intent.ACTION_SEND);
            send.setType("image/png");
            send.putExtra(android.content.Intent.EXTRA_STREAM, uri);
            if (!text.isEmpty()) send.putExtra(android.content.Intent.EXTRA_TEXT, text);
            send.setClipData(android.content.ClipData.newRawUri("", uri));
            send.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
            android.content.Intent chooser = android.content.Intent.createChooser(send, null);
            chooser.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(chooser);
            call.resolve();
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    /** Share plain text (a link) through Android's share sheet: the WebView has no navigator.share. */
    @PluginMethod public void shareText(PluginCall call) {
        try {
            android.content.Intent send = new android.content.Intent(android.content.Intent.ACTION_SEND);
            send.setType("text/plain");
            send.putExtra(android.content.Intent.EXTRA_TEXT, call.getString("text", ""));
            String subject = call.getString("subject", "");
            if (!subject.isEmpty()) send.putExtra(android.content.Intent.EXTRA_SUBJECT, subject);
            getActivity().startActivity(android.content.Intent.createChooser(send, null));
            call.resolve();
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    /** Open an https link in the phone's browser (window.open inside the WebView goes nowhere useful). */
    @PluginMethod public void openUrl(PluginCall call) {
        String url = call.getString("url", "");
        if (!url.startsWith("https://")) { call.reject("https only"); return; }
        try {
            android.content.Intent view = new android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url));
            view.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(view);
            call.resolve();
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    // status and navigation bar icons: dark on the light theme, light on the dark one (the app draws edge to edge)
    @PluginMethod public void bars(PluginCall call) {
        final boolean light = Boolean.TRUE.equals(call.getBoolean("light", false));
        getActivity().runOnUiThread(() -> {
            android.view.Window w = getActivity().getWindow();
            androidx.core.view.WindowInsetsControllerCompat c = androidx.core.view.WindowCompat.getInsetsController(w, w.getDecorView());
            c.setAppearanceLightStatusBars(light);
            c.setAppearanceLightNavigationBars(light);
            call.resolve();
        });
    }

    /** Reminders (sent by the tick job through Firebase) use the "reminders" channel; this creates it. */
    static void remindersChannel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        android.app.NotificationChannel ch = new android.app.NotificationChannel("reminders", "Reminders", android.app.NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Water, meals, streak and coach messages");
        c.getSystemService(android.app.NotificationManager.class).createNotificationChannel(ch);
    }

    /** "Send a test": a local notification that looks like a real reminder. */
    @PluginMethod public void ping(PluginCall call) {
        Context c = getContext(); remindersChannel(c);
        android.content.Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        android.app.PendingIntent tap = open == null ? null : android.app.PendingIntent.getActivity(c, 5, open, android.app.PendingIntent.FLAG_IMMUTABLE | android.app.PendingIntent.FLAG_UPDATE_CURRENT);
        androidx.core.app.NotificationCompat.Builder b = new androidx.core.app.NotificationCompat.Builder(c, "reminders")
            .setSmallIcon(R.drawable.ic_stat_notify).setColor(0xFF283A58)
            .setContentTitle(call.getString("title", "Locked In")).setContentText(call.getString("body", ""))
            .setAutoCancel(true).setContentIntent(tap);
        try { androidx.core.app.NotificationManagerCompat.from(c).notify(9072, b.build()); } catch (SecurityException e) { call.reject("not allowed"); return; }
        call.resolve();
    }

    @PluginMethod public void allowed(PluginCall call) {
        JSObject r = new JSObject(); r.put("granted", androidx.core.app.NotificationManagerCompat.from(getContext()).areNotificationsEnabled()); call.resolve(r);
    }

    @PluginMethod public void ask(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED) { JSObject r = new JSObject(); r.put("granted", true); call.resolve(r); return; }
        requestPermissionForAlias("notifications", call, "askDone");
    }

    @PermissionCallback private void askDone(PluginCall call) {
        JSObject r = new JSObject(); r.put("granted", getPermissionState("notifications") == PermissionState.GRANTED); call.resolve(r);
    }
}

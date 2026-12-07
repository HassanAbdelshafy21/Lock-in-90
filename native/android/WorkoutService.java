package io.github.hassanabdelshafy21.lockin90;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.RemoteInput;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The workout notification (Locked In). It runs the workout on its own: the app sends the rest of the workout (the
 * queue); "Done" logs the set, starts its rest and shows what comes next, with the app asleep or closed. At the end of a
 * rest: 3 short beeps for the last 3 seconds, a long one and a buzz. The state is saved on every change, so it comes
 * back if Android closes the app (START_STICKY), and it is posted again if it's swiped away during a workout.
 * Couch to 5K runs: the whole session (segs) is here too, so parts switch and buzz with the screen off.
 */
public class WorkoutService extends Service {
    static final String CH = "workout";
    static final int ID = 9071;
    static final String PREFS = "lockin_wo_state";

    static String mode = "";          // set | rest | over | done (workout) | run | runpause | rundone
    static String title = "", body = "";
    static long endAt = 0;
    static boolean appVisible = false;
    // workout
    static WorkoutQueue Q = null;
    static String qJson = "", woName = "";
    static long woT0 = 0, overSince = 0, updated = 0;
    static boolean sndOn = true, sndLoud = false, beep3 = true, remind = true;
    // Couch to 5K run: [{end, title, body, buzz: run|walk}]
    static JSONArray segs = null;
    static String doneText = "";
    static int segShown = -1;

    static WorkoutService inst;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final Runnable restEnd = this::restEnd;
    private final Runnable runTick = this::refresh;
    private final Runnable nudge = this::nudge;
    private final Runnable[] shortBeeps = { () -> tone(false), () -> tone(false), () -> tone(false) };
    private android.os.PowerManager.WakeLock wl;
    private AudioFocusRequest focus;

    static boolean workout() { return "set".equals(mode) || "rest".equals(mode) || "over".equals(mode) || "done".equals(mode); }
    static boolean on() { return !mode.isEmpty(); }

    /** Push the current state to the notification (starts the service the first time). */
    static void apply(Context c) {
        updated = System.currentTimeMillis(); save(c);
        if (inst != null) { inst.refresh(); return; }
        try { ContextCompat.startForegroundService(c, new Intent(c, WorkoutService.class)); }
        catch (Exception e) { try { NotificationManagerCompat.from(c).notify(ID, build(c)); } catch (SecurityException ignored) { } }
    }

    static void stop(Context c) {
        mode = ""; endAt = 0; segs = null; segShown = -1; Q = null; qJson = ""; woName = "";
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply();
        if (inst != null) { inst.cancelAll(); inst.awake(0); ServiceCompat.stopForeground(inst, ServiceCompat.STOP_FOREGROUND_REMOVE); inst.stopSelf(); }
        NotificationManagerCompat.from(c).cancel(ID);
    }

    @Override public void onCreate() { super.onCreate(); inst = this; channel(this); load(this); }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        load(this);
        int type = Build.VERSION.SDK_INT >= 34 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE : 0;
        ServiceCompat.startForeground(this, ID, build(this), type);
        if (!on()) { stop(this); return START_NOT_STICKY; }
        refresh();
        return START_STICKY; // a workout or run is on: Android brings the service back if it kills it
    }

    @Override public void onDestroy() { cancelAll(); awake(0); abandon(); if (inst == this) inst = null; super.onDestroy(); }
    @Override public IBinder onBind(Intent intent) { return null; }

    private void cancelAll() { h.removeCallbacks(restEnd); h.removeCallbacks(runTick); h.removeCallbacks(nudge); for (Runnable r : shortBeeps) h.removeCallbacks(r); }

    void refresh() {
        cancelAll();
        long now = System.currentTimeMillis();
        if ("rest".equals(mode)) {
            if (endAt <= now) { restEnd(); return; }
            awake(endAt - now + 5000); // the CPU stays awake until 5 s after the rest, so the end comes on time with the screen off
            if (sndOn && beep3) for (int i = 0; i < 3; i++) { long at = endAt - (3 - i) * 1000L; if (at > now) h.postDelayed(shortBeeps[i], at - now); }
            h.postDelayed(restEnd, endAt - now);
        } else if ("run".equals(mode)) runStep();
        else {
            if ("over".equals(mode) && remind && overSince > 0) { long at = overSince + 60000; if (at > now) h.postDelayed(nudge, at - now); }
            if (!"over".equals(mode)) awake(0);
        }
        save(this);
        try { NotificationManagerCompat.from(this).notify(ID, build(this)); } catch (SecurityException ignored) { }
    }

    // the part running now: switch the notification to it, buzz and beep at each switch, wake again at its end
    private void runStep() {
        long now = System.currentTimeMillis(); int cur = -1;
        for (int i = 0; segs != null && i < segs.length(); i++) { if (segs.optJSONObject(i).optLong("end") > now) { cur = i; break; } }
        if (cur < 0) { // the last part is over
            mode = "rundone"; title = doneText.isEmpty() ? "Run done" : doneText; body = "";
            buzz(new long[] { 0, 400, 150, 400, 150, 800 }); tone(true);
            awake(0); segShown = -1; return;
        }
        JSONObject s = segs.optJSONObject(cur);
        if (segShown >= 0 && cur != segShown) {
            boolean run = "run".equals(s.optString("buzz"));
            buzz(run ? new long[] { 0, 600, 250, 600 } : new long[] { 0, 250 });
            tone(false); if (run) h.postDelayed(() -> tone(false), 300);
        }
        segShown = cur; title = s.optString("title"); body = s.optString("body"); endAt = s.optLong("end");
        awake(2 * 3600 * 1000L);
        h.postDelayed(runTick, Math.max(50, endAt - now + 50));
    }

    private void restEnd() {
        if (!"rest".equals(mode) || Q == null) { if ("rest".equals(mode)) { mode = "over"; refresh(); } return; }
        Q.restOver(); mode = Q.mode; endAt = 0; overSince = System.currentTimeMillis();
        buzz(new long[] { 0, 250, 120, 250, 120, 400 }); tone(true); // always here, app open or not (the app itself only beeps on the website)
        updated = overSince; refresh();
        awake(5000);
    }

    // one gentle buzz if the next set hasn't started a minute after the rest (setting, on by default)
    private void nudge() { if ("over".equals(mode)) buzz(new long[] { 0, 200 }); }

    // keeps the CPU awake for ms (0 = let go)
    void awake(long ms) {
        try {
            if (ms > 0) {
                if (wl == null) { android.os.PowerManager pm = (android.os.PowerManager) getSystemService(Context.POWER_SERVICE); wl = pm.newWakeLock(android.os.PowerManager.PARTIAL_WAKE_LOCK, "lockin:workout"); wl.setReferenceCounted(false); }
                wl.acquire(ms);
            } else if (wl != null) { if (wl.isHeld()) wl.release(); wl = null; }
        } catch (Exception ignored) { }
    }

    private void buzz(long[] p) {
        try {
            Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null) { if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createWaveform(p, -1)); else v.vibrate(p, -1); }
        } catch (Exception ignored) { }
    }

    // headphones in: the sound plays in your ears; else the speaker, through the alarm stream when "play on silent" is on
    private boolean headphones(AudioManager am) {
        for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            int t = d.getType();
            if (t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || t == AudioDeviceInfo.TYPE_WIRED_HEADSET || t == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
                || t == AudioDeviceInfo.TYPE_USB_HEADSET || (Build.VERSION.SDK_INT >= 31 && (t == AudioDeviceInfo.TYPE_BLE_HEADSET || t == AudioDeviceInfo.TYPE_BLE_SPEAKER))) return true;
        }
        return false;
    }

    /** A beep: short (last 3 seconds, run/walk switch) or long (rest over, run done). Music dips while it plays. */
    void tone(boolean longOne) {
        if (!sndOn) return;
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            boolean phones = headphones(am);
            if (!phones && !sndLoud && am.getRingerMode() != AudioManager.RINGER_MODE_NORMAL) return; // silent / vibrate: buzz only
            AudioAttributes aa = new AudioAttributes.Builder().setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .setUsage(phones || !sndLoud ? AudioAttributes.USAGE_ASSISTANCE_SONIFICATION : AudioAttributes.USAGE_ALARM).build();
            int rate = 44100, ms = longOne ? 650 : 140, n = rate * ms / 1000;
            short[] pcm = new short[n];
            for (int i = 0; i < n; i++) { double env = Math.min(1, Math.min(i, n - i) / (rate * 0.01)); pcm[i] = (short) (Math.sin(2 * Math.PI * (longOne ? 1046.5 : 880) * i / rate) * 0.6 * env * Short.MAX_VALUE); }
            AudioTrack t = new AudioTrack.Builder().setAudioAttributes(aa)
                .setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(rate).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(n * 2).build();
            t.write(pcm, 0, n);
            if (focus == null) {
                focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(aa).build();
                am.requestAudioFocus(focus);
            }
            t.play();
            h.postDelayed(() -> { try { t.release(); } catch (Exception ignored) { } if (longOne) abandon(); }, ms + 150);
        } catch (Exception ignored) { }
    }

    private void abandon() { try { if (focus != null) { ((AudioManager) getSystemService(Context.AUDIO_SERVICE)).abandonAudioFocusRequest(focus); focus = null; } } catch (Exception ignored) { } }

    static void channel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationChannel ch = new NotificationChannel(CH, "Workout", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("Your current set and the rest countdown during a workout");
        ch.setShowBadge(false);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
    }

    private static PendingIntent act(Context c, String id, int code) {
        Intent i = new Intent(c, WorkoutActionReceiver.class).setAction("lockin.wo." + id);
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static NotificationCompat.Action repsAction(Context c, WorkoutQueue.Item it) {
        RemoteInput ri = new RemoteInput.Builder("reps").setLabel(it.kg > 0 ? "Reps at " + num(it.kg) + " kg" : "Reps").build();
        Intent i = new Intent(c, WorkoutActionReceiver.class).setAction("lockin.wo.reps");
        int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0); // the typed reps are added to it
        return new NotificationCompat.Action.Builder(0, "Reps…", PendingIntent.getBroadcast(c, 6, i, fl)).addRemoteInput(ri).setAllowGeneratedReplies(false).build();
    }

    static String num(double v) { return v == Math.rint(v) ? String.valueOf((long) v) : String.valueOf(Math.round(v * 100) / 100.0); }

    static Notification build(Context c) {
        channel(c);
        Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (open != null) open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        PendingIntent tap = open == null ? null : PendingIntent.getActivity(c, 1, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH)
            .setSmallIcon(R.drawable.ic_stat_notify)
            .setColor(0xFF15171C)
            .setOngoing(true).setOnlyAlertOnce(true).setSilent(true)
            .setCategory("workout")
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(tap)
            .setDeleteIntent(act(c, "deleted", 9)); // swiped away (Android 14+ allows it): posted again while a workout is on
        b.getExtras().putBoolean("android.requestPromotedOngoing", true); // Android 16+: a live chip in the status bar
        String t = title, l1 = body, l2 = "";
        if (workout() && Q != null) {
            WorkoutQueue.Item cur = Q.cur(), nx = Q.after();
            long min = woT0 > 0 ? Math.max(1, (System.currentTimeMillis() - woT0) / 60000) : 0;
            b.setSubText(woName + (min > 0 ? " · " + min + " min" : ""));
            if (Q.hardTotal > 0) b.setProgress(Q.hardTotal, Math.min(Q.hardDone, Q.hardTotal), false);
            if ("done".equals(mode) || cur == null) { t = "Workout done"; l1 = "Open Locked In to finish"; b.setShowWhen(false); }
            else if ("rest".equals(mode)) {
                t = "Rest"; l1 = "Then: " + cur.ex + " · " + cur.set; l2 = cur.target;
                b.setUsesChronometer(true).setChronometerCountDown(true).setWhen(endAt).setShowWhen(true); // Android draws the countdown
                b.addAction(0, "+30 s", act(c, "add30", 2));
                b.addAction(0, "Skip rest", act(c, "skip", 3));
                b.addAction(0, "Undo set", act(c, "undo", 7));
            } else {
                boolean go = "over".equals(mode);
                t = go ? "Go · " + cur.ex : cur.ex + " · " + cur.set;
                l1 = go ? cur.set + " · " + cur.target : cur.target + (cur.last.isEmpty() ? "" : " · last time " + cur.last);
                l2 = go ? (nx != null ? "Then: " + nx.ex : "Last set of the workout") : (nx != null ? "Next: " + nx.ex + " · " + nx.set + " · " + nx.target : "Last set of the workout");
                b.setShowWhen(false);
                b.addAction(0, "✓ Done", act(c, "done", 4));
                if (!cur.doneOnly) b.addAction(repsAction(c, cur));
                if (go) b.addAction(0, "+30 s", act(c, "add30", 2));
                else if (!cur.doneOnly) b.addAction(0, "Skip set", act(c, "skipset", 8));
            }
        } else if ("run".equals(mode)) {
            b.setUsesChronometer(true).setChronometerCountDown(true).setWhen(endAt).setShowWhen(true);
        } else if ("rest".equals(mode)) { // a rest without a queue (older app state)
            b.setUsesChronometer(true).setChronometerCountDown(true).setWhen(endAt).setShowWhen(true);
            b.addAction(0, "+30 s", act(c, "add30", 2)); b.addAction(0, "Skip rest", act(c, "skip", 3));
        } else {
            b.setShowWhen(false);
            if ("set".equals(mode) || "over".equals(mode)) b.addAction(0, "✓ Set done", act(c, "done", 4));
        }
        String big = l2.isEmpty() ? l1 : l1 + "\n" + l2;
        b.setContentTitle(t.isEmpty() ? "Locked In" : t).setContentText(l1).setStyle(new NotificationCompat.BigTextStyle().bigText(big));
        Notification n = b.build();
        if (Build.VERSION.SDK_INT >= 36 && workout() && Q != null && Q.hardTotal > 0) {
            try { // Android 16: the progress-centric style (one segment per hard set)
                Notification.Builder pb = Notification.Builder.recoverBuilder(c, n);
                java.util.List<Notification.ProgressStyle.Segment> seg = new java.util.ArrayList<>();
                for (int i = 0; i < Q.hardTotal; i++) seg.add(new Notification.ProgressStyle.Segment(1).setColor(0xFF0E8FA8));
                pb.setStyle(new Notification.ProgressStyle().setProgressSegments(seg).setProgress(Math.min(Q.hardDone, Q.hardTotal)).setStyledByProgress(true));
                n = pb.build();
            } catch (Throwable ignored) { }
        }
        return n;
    }

    /* ---------- saved state (survives the app being closed by Android) ---------- */
    static void save(Context c) {
        try {
            SharedPreferences.Editor e = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
            if (!on()) { e.clear().apply(); return; }
            e.putString("mode", mode).putString("title", title).putString("body", body).putLong("endAt", endAt).putLong("updated", updated)
                .putString("q", qJson).putString("name", woName).putLong("t0", woT0).putLong("overSince", overSince)
                .putBoolean("sndOn", sndOn).putBoolean("sndLoud", sndLoud).putBoolean("beep3", beep3).putBoolean("remind", remind)
                .putString("segs", segs == null ? "" : segs.toString()).putString("doneText", doneText).putInt("segShown", segShown);
            if (Q != null) e.putInt("pos", Q.pos).putInt("hardDone", Q.hardDone).putInt("hardTotal", Q.hardTotal).putInt("lastRest", Q.lastRest).putString("logs", Q.encLogs())
                .putString("undone", String.join(";", Q.undone)).putString("undoKey", Q.undoKey).putString("undoId", Q.undoId).putBoolean("undoHard", Q.undoHard);
            e.apply();
        } catch (Exception ignored) { }
    }

    /** Back from saved state after Android closed the app (once; stale state older than 4 h clears itself). */
    static void load(Context c) {
        if (on()) return;
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String m = p.getString("mode", ""); if (m.isEmpty()) return;
        long up = p.getLong("updated", 0);
        if (WorkoutQueue.stale(up, System.currentTimeMillis())) { p.edit().clear().apply(); return; }
        mode = m; title = p.getString("title", ""); body = p.getString("body", ""); endAt = p.getLong("endAt", 0); updated = up;
        woName = p.getString("name", ""); woT0 = p.getLong("t0", 0); overSince = p.getLong("overSince", 0);
        sndOn = p.getBoolean("sndOn", true); sndLoud = p.getBoolean("sndLoud", false); beep3 = p.getBoolean("beep3", true); remind = p.getBoolean("remind", true);
        doneText = p.getString("doneText", ""); segShown = p.getInt("segShown", -1);
        try { String s = p.getString("segs", ""); segs = s.isEmpty() ? null : new JSONArray(s); } catch (Exception e) { segs = null; }
        qJson = p.getString("q", "");
        if (!qJson.isEmpty()) {
            Q = parseQueue(qJson); Q.pos = p.getInt("pos", 0); Q.hardDone = p.getInt("hardDone", 0); Q.hardTotal = p.getInt("hardTotal", 0); Q.lastRest = p.getInt("lastRest", 0);
            Q.decLogs(p.getString("logs", "")); Q.mode = mode; Q.endAt = endAt;
            for (String k : p.getString("undone", "").split(";")) if (!k.isEmpty()) Q.undone.add(k);
            Q.undoKey = p.getString("undoKey", ""); Q.undoId = p.getString("undoId", ""); Q.undoHard = p.getBoolean("undoHard", true);
        }
    }

    static WorkoutQueue parseQueue(String json) {
        WorkoutQueue q = new WorkoutQueue();
        try {
            JSONArray a = new JSONArray(json);
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i); WorkoutQueue.Item it = new WorkoutQueue.Item();
                it.key = o.optString("key"); it.id = o.optString("id"); it.ex = o.optString("ex"); it.set = o.optString("set"); it.target = o.optString("target"); it.last = o.optString("last");
                it.kg = o.optDouble("kg", 0); if (Double.isNaN(it.kg)) it.kg = 0; it.reps = o.optInt("reps", 0); it.rest = o.optInt("rest", 0); it.hard = o.optBoolean("hard", true); it.doneOnly = o.optBoolean("doneOnly", false);
                q.items.add(it);
            }
        } catch (Exception ignored) { }
        return q;
    }
}

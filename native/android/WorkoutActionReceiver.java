package io.github.hassanabdelshafy21.lockin90;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import androidx.core.app.RemoteInput;

/**
 * The notification's buttons. The notification moves on by itself (logs the set, starts its rest, shows the next set),
 * even while the app is asleep or closed; the app gets each change at once when it's open, or all of them when it
 * comes back (WorkoutNotifPlugin.drain).
 */
public class WorkoutActionReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent intent) {
        String a = intent.getAction(); if (a == null || !a.startsWith("lockin.wo.")) return;
        String id = a.substring("lockin.wo.".length());
        long now = System.currentTimeMillis();
        WorkoutService.load(c);
        if ("deleted".equals(id)) { if (WorkoutService.on()) WorkoutService.apply(c); return; } // swiped away mid-workout: back it comes
        WorkoutQueue Q = WorkoutService.Q;
        if (Q == null || Q.items.isEmpty()) { legacy(c, id, now); return; }
        WorkoutQueue.Log log = null; String ev = id;
        switch (id) {
            case "done": log = Q.done(now, null); ev = "log"; break;
            case "reps": {
                Bundle r = RemoteInput.getResultsFromIntent(intent); Integer reps = null;
                if (r != null) { CharSequence s = r.getCharSequence("reps"); if (s != null) try { reps = Math.max(0, Integer.parseInt(s.toString().replaceAll("[^0-9]", ""))); } catch (NumberFormatException ignored) { } }
                log = Q.done(now, reps); ev = "log"; break;
            }
            case "skipset": log = Q.skipSet(now); break;
            case "undo": log = Q.undo(); break;
            case "add30": Q.add30(now); break;
            case "skip": Q.restOver(); WorkoutService.overSince = now; break;
            default: return;
        }
        WorkoutService.mode = Q.mode; WorkoutService.endAt = Q.endAt;
        if ("over".equals(Q.mode) && !"skip".equals(id)) WorkoutService.overSince = now;
        WorkoutService.apply(c);
        WorkoutNotifPlugin.emit(c, ev, log, now);
    }

    // an app that hasn't sent a queue yet: the old behaviour (rest starts, the app sends the next set)
    private void legacy(Context c, String id, long now) {
        switch (id) {
            case "done": WorkoutService.title = "Set logged"; WorkoutService.body = "Open the app for the next set"; break;
            case "add30": if ("rest".equals(WorkoutService.mode)) WorkoutService.endAt += 30000; else { WorkoutService.mode = "rest"; WorkoutService.endAt = now + 30000; WorkoutService.title = "Rest"; } break;
            case "skip": WorkoutService.mode = "over"; WorkoutService.title = "Go"; break;
            default: return;
        }
        WorkoutService.apply(c);
        WorkoutNotifPlugin.emit(c, id, null, now);
    }
}

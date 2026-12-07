package io.github.hassanabdelshafy21.lockin90;

import java.util.ArrayList;
import java.util.List;

/**
 * The rest of the workout as the notification runs it, with no Android classes so it can be unit-tested on its own.
 * The app sends the remaining sets (items, in order); "pos" is the set to do now. mode: set (do this set) | rest (the
 * rest after the last logged set; items[pos] is what comes next) | over (rest is over, do items[pos]) | done.
 * Sets logged or skipped here wait in "logs" until the app takes them (drain), with the time they were tapped.
 */
final class WorkoutQueue {
    static final class Item {
        String key = "", id = "", ex = "", set = "", target = "", last = "";
        double kg; int reps, rest; boolean hard = true, doneOnly;
    }
    static final class Log {
        String key = "", id = ""; double kg; int reps; long at; boolean typed, skip, hard = true;
        boolean sent; // the app has it already (it was open): an undo has to tell the app
        String enc() { return key + "|" + id + "|" + kg + "|" + reps + "|" + at + "|" + (typed ? 1 : 0) + "|" + (skip ? 1 : 0) + "|" + (sent ? 1 : 0) + "|" + (hard ? 1 : 0); }
        static Log dec(String s) {
            String[] a = s.split("\\|", -1); if (a.length < 7) return null;
            Log l = new Log(); l.key = a[0]; l.id = a[1];
            try { l.kg = Double.parseDouble(a[2]); l.reps = Integer.parseInt(a[3]); l.at = Long.parseLong(a[4]); } catch (NumberFormatException e) { return null; }
            l.typed = "1".equals(a[5]); l.skip = "1".equals(a[6]); l.sent = a.length > 7 && "1".equals(a[7]); l.hard = a.length <= 8 || "1".equals(a[8]); return l;
        }
    }

    final List<Item> items = new ArrayList<>();
    final List<Log> logs = new ArrayList<>();
    final List<String> undone = new ArrayList<>(); // keys of sets the app had, undone here while the app slept
    int pos = 0, hardDone = 0, hardTotal = 0;
    String mode = "set";
    long endAt = 0;
    int lastRest = 0; // seconds of the rest running now (for +30 s and the progress)
    String undoKey = "", undoId = ""; boolean undoHard = true; // the last set the app ticked itself, so Undo works after a fresh list

    /** Saved state older than 4 hours is from a workout long over: it clears itself instead of coming back. */
    static final long STALE_MS = 4 * 3600 * 1000L;
    static boolean stale(long updated, long now) { return updated <= 0 || now - updated > STALE_MS; }

    Item cur() { return pos >= 0 && pos < items.size() ? items.get(pos) : null; }
    Item after() { return pos + 1 < items.size() ? items.get(pos + 1) : null; }
    boolean finished() { return "done".equals(mode); }

    /** ✓ Done (reps == null) or Reps… (typed reps): log the set at its planned kg, start its rest, move on. */
    Log done(long now, Integer typedReps) {
        Item it = cur(); if (it == null || "rest".equals(mode) || finished()) return null;
        Log l = new Log(); l.key = it.key; l.id = it.id; l.kg = it.kg; l.reps = typedReps != null ? typedReps : it.reps; l.at = now; l.typed = typedReps != null; l.hard = it.hard;
        logs.add(l);
        if (it.hard) hardDone++;
        pos++;
        if (pos >= items.size()) { mode = "done"; endAt = 0; lastRest = 0; return l; }
        if (it.rest > 0) { mode = "rest"; lastRest = it.rest; endAt = now + it.rest * 1000L; }
        else { mode = "set"; endAt = 0; lastRest = 0; }
        return l;
    }

    /** Skip set: on to the next without logging it (the app is told, so it doesn't offer that set again). */
    Log skipSet(long now) {
        Item it = cur(); if (it == null || "rest".equals(mode) || finished()) return null;
        Log l = new Log(); l.key = it.key; l.id = it.id; l.at = now; l.skip = true; logs.add(l);
        pos++; mode = pos >= items.size() ? "done" : "set"; endAt = 0; lastRest = 0;
        return l;
    }

    /** Undo set (during the rest): the last logged set goes back, its rest stops. Returns the undone log (null if none). */
    Log undo() {
        Log l;
        if (!logs.isEmpty()) l = logs.remove(logs.size() - 1);
        else if (!undoKey.isEmpty()) { l = new Log(); l.key = undoKey; l.id = undoId; l.hard = undoHard; l.sent = true; undoKey = ""; undoId = ""; }
        else return null;
        int back = -1; for (int i = 0; i < items.size(); i++) if (items.get(i).key.equals(l.key)) { back = i; break; }
        if (back >= 0) pos = back;
        if (!l.skip && l.hard && hardDone > 0) hardDone--;
        if (l.sent) undone.add(l.key);
        mode = pos >= items.size() ? "done" : "set"; endAt = 0; lastRest = 0;
        return l;
    }

    /** The logs the app hasn't had yet (it was asleep), marked as sent. */
    List<Log> unsent() { List<Log> out = new ArrayList<>(); for (Log l : logs) if (!l.sent) { out.add(l); l.sent = true; } return out; }

    /** +30 s: longer rest, or a fresh 30 s rest when none is running. */
    void add30(long now) {
        if (finished()) return;
        if ("rest".equals(mode)) { endAt += 30000; lastRest += 30; }
        else { mode = "rest"; endAt = now + 30000; lastRest = 30; }
    }

    /** Skip rest, or the rest ran out: do the next set now. */
    void restOver() { if ("rest".equals(mode)) { mode = pos >= items.size() ? "done" : "over"; endAt = 0; } }

    /** The app took the logs (drain or a fresh list): forget them. */
    void clearLogs() { logs.clear(); undone.clear(); }

    String encLogs() { StringBuilder b = new StringBuilder(); for (Log l : logs) b.append(l.enc()).append(';'); return b.toString(); }
    void decLogs(String s) { logs.clear(); if (s == null || s.isEmpty()) return; for (String p : s.split(";")) { if (p.isEmpty()) continue; Log l = Log.dec(p); if (l != null) logs.add(l); } }
}

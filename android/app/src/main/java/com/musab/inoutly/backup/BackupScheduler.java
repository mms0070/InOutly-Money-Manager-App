package com.musab.inoutly.backup;

import android.content.Context;
import android.content.SharedPreferences;
import androidx.work.Constraints;
import androidx.work.Data;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import java.util.Calendar;
import java.util.concurrent.TimeUnit;

/**
 * Schedules the automatic Google Drive backup with WorkManager.
 *
 * One periodic job runs every day at the chosen time (only when there is a network
 * connection, optionally Wi-Fi only). The job itself decides whether a daily, weekly or
 * monthly backup is due, so the schedule survives reboots and app updates.
 */
public final class BackupScheduler {

    static final String PREFS = "inoutly_backup";
    static final String UNIQUE_PERIODIC = "inoutly-drive-backup";
    static final String UNIQUE_ONE_TIME = "inoutly-drive-backup-now";

    private BackupScheduler() {}

    public static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Saves the schedule and (re)enqueues the job only if something changed. */
    public static void update(Context ctx, String frequency, String time, int keep, boolean wifiOnly) {
        SharedPreferences p = prefs(ctx);
        boolean unchanged = frequency.equals(p.getString("frequency", "off"))
            && time.equals(p.getString("time", "21:00"))
            && keep == p.getInt("keep", 10)
            && wifiOnly == p.getBoolean("wifiOnly", false)
            && p.getBoolean("scheduled", false) == !"off".equals(frequency);
        p.edit()
            .putString("frequency", frequency)
            .putString("time", time)
            .putInt("keep", keep)
            .putBoolean("wifiOnly", wifiOnly)
            .apply();
        if (unchanged) return;

        WorkManager wm = WorkManager.getInstance(ctx);
        if ("off".equals(frequency)) {
            wm.cancelUniqueWork(UNIQUE_PERIODIC);
            p.edit().putBoolean("scheduled", false).apply();
            return;
        }
        PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(BackupWorker.class, 1, TimeUnit.DAYS)
            .setInitialDelay(millisUntil(time), TimeUnit.MILLISECONDS)
            .setConstraints(constraints(wifiOnly))
            .addTag("inoutly-backup")
            .build();
        wm.enqueueUniquePeriodicWork(UNIQUE_PERIODIC, ExistingPeriodicWorkPolicy.CANCEL_AND_REENQUEUE, request);
        p.edit().putBoolean("scheduled", true).apply();
    }

    /** Runs a backup as soon as the network allows (used for testing and catch-up). */
    public static void runNow(Context ctx) {
        OneTimeWorkRequest request = new OneTimeWorkRequest.Builder(BackupWorker.class)
            .setConstraints(constraints(false))
            .setInputData(new Data.Builder().putBoolean("force", true).build())
            .build();
        WorkManager.getInstance(ctx).enqueueUniqueWork(UNIQUE_ONE_TIME, ExistingWorkPolicy.REPLACE, request);
    }

    public static void cancelAll(Context ctx) {
        WorkManager.getInstance(ctx).cancelUniqueWork(UNIQUE_PERIODIC);
        prefs(ctx).edit().putBoolean("scheduled", false).apply();
    }

    static Constraints constraints(boolean wifiOnly) {
        return new Constraints.Builder()
            .setRequiredNetworkType(wifiOnly ? NetworkType.UNMETERED : NetworkType.CONNECTED)
            .setRequiresStorageNotLow(true)
            .build();
    }

    /** Milliseconds from now until the next occurrence of HH:mm (local time). */
    static long millisUntil(String hhmm) {
        int h = 21;
        int m = 0;
        try {
            String[] parts = hhmm.split(":");
            h = Integer.parseInt(parts[0]);
            m = Integer.parseInt(parts[1]);
        } catch (Exception ignored) {
            // keep defaults
        }
        Calendar now = Calendar.getInstance();
        Calendar next = (Calendar) now.clone();
        next.set(Calendar.HOUR_OF_DAY, h);
        next.set(Calendar.MINUTE, m);
        next.set(Calendar.SECOND, 0);
        next.set(Calendar.MILLISECOND, 0);
        if (!next.after(now)) next.add(Calendar.DAY_OF_YEAR, 1);
        return next.getTimeInMillis() - now.getTimeInMillis();
    }

    /** Whether a backup is due for the given frequency, based on the last successful one. */
    static boolean isDue(String frequency, long lastSuccessAt, long now) {
        if (lastSuccessAt <= 0) return true;
        long hours = TimeUnit.MILLISECONDS.toHours(now - lastSuccessAt);
        switch (frequency) {
            case "daily":
                return hours >= 20;
            case "weekly":
                return hours >= 6 * 24 + 20;
            case "monthly": {
                Calendar last = Calendar.getInstance();
                last.setTimeInMillis(lastSuccessAt);
                Calendar cur = Calendar.getInstance();
                cur.setTimeInMillis(now);
                return last.get(Calendar.YEAR) != cur.get(Calendar.YEAR) || last.get(Calendar.MONTH) != cur.get(Calendar.MONTH);
            }
            default:
                return false;
        }
    }
}

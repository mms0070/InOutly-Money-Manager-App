package com.musab.inoutly.backup;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.Scope;
import com.google.android.gms.tasks.Tasks;
import com.musab.inoutly.MainActivity;
import com.musab.inoutly.R;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Collections;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.TimeUnit;

/**
 * Background Google Drive backup. Runs even when InOutly is closed.
 *
 * The app keeps an up-to-date snapshot at files/backup/latest.json (same format as a
 * manual backup file). This job uploads that snapshot to the user's private Drive app
 * folder, keeps the newest N copies, and records the result for the app to show.
 */
public class BackupWorker extends Worker {

    static final String SCOPE = "https://www.googleapis.com/auth/drive.appdata";
    private static final String CHANNEL = "backup";

    public BackupWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        SharedPreferences p = BackupScheduler.prefs(ctx);
        boolean force = getInputData().getBoolean("force", false);
        String frequency = p.getString("frequency", "off");
        long now = System.currentTimeMillis();

        if (!force && ("off".equals(frequency) || !BackupScheduler.isDue(frequency, p.getLong("lastSuccessAt", 0), now))) {
            return Result.success();
        }
        p.edit().putLong("lastAttemptAt", now).apply();

        try {
            File snapshot = new File(ctx.getFilesDir(), "backup/latest.json");
            if (!snapshot.exists()) throw new BackupException("Nothing to back up yet — open InOutly once.", false);
            String json = readFile(snapshot);
            String token = accessToken(ctx);
            DriveRest.upload(token, fileName(now), json);
            DriveRest.prune(token, p.getInt("keep", 10));
            p.edit().putLong("lastSuccessAt", System.currentTimeMillis()).remove("lastError").apply();
            return Result.success();
        } catch (BackupException e) {
            if (e.retry && getRunAttemptCount() < 3) return Result.retry();
            p.edit().putString("lastError", e.getMessage()).putLong("lastErrorAt", System.currentTimeMillis()).apply();
            notifyFailure(ctx, e.getMessage());
            return Result.failure();
        }
    }

    /** Silent token: works when the user already granted Drive access in the app. */
    private static String accessToken(Context ctx) throws BackupException {
        AuthorizationRequest request = AuthorizationRequest.builder()
            .setRequestedScopes(Collections.singletonList(new Scope(SCOPE)))
            .build();
        try {
            AuthorizationResult result = Tasks.await(Identity.getAuthorizationClient(ctx).authorize(request), 30, TimeUnit.SECONDS);
            if (result.hasResolution() || result.getAccessToken() == null) {
                throw new BackupException("Google Drive needs you to sign in again. Open InOutly → Backup.", false);
            }
            return result.getAccessToken();
        } catch (BackupException e) {
            throw e;
        } catch (Exception e) {
            throw new BackupException("Could not reach Google. Will try again.", true);
        }
    }

    private static String readFile(File f) throws BackupException {
        try (FileInputStream in = new FileInputStream(f)) {
            byte[] data = new byte[(int) f.length()];
            int off = 0;
            while (off < data.length) {
                int n = in.read(data, off, data.length - off);
                if (n < 0) break;
                off += n;
            }
            return new String(data, 0, off, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new BackupException("Could not read the backup snapshot.", false);
        }
    }

    private static String fileName(long now) {
        return "inoutly-backup-" + new SimpleDateFormat("yyyy-MM-dd_HHmm", Locale.US).format(new Date(now)) + ".json";
    }

    private static void notifyFailure(Context ctx, String message) {
        if (Build.VERSION.SDK_INT >= 33
            && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm != null && nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Backups", NotificationManager.IMPORTANCE_DEFAULT));
        }
        Intent open = new Intent(ctx, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_backup)
            .setColor(0xFFE2C27D)
            .setContentTitle("Backup didn't complete")
            .setContentText(message)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(message))
            .setContentIntent(pi)
            .setAutoCancel(true);
        try {
            NotificationManagerCompat.from(ctx).notify(4201, b.build());
        } catch (SecurityException ignored) {
            // Permission revoked between check and post.
        }
    }
}

package com.musab.inoutly.backup;

import android.Manifest;
import android.accounts.Account;
import android.app.Activity;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.auth.api.identity.RevokeAccessRequest;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Scope;
import java.util.Collections;

/**
 * JS bridge for Google Drive backup on Android:
 *  - authorize: native Google sign-in for the drive.appdata scope (no password ever reaches the app)
 *  - schedule / runNow / getStatus: WorkManager background backups
 *  - requestNotificationPermission: so failed backups can be reported
 */
@CapacitorPlugin(
    name = "DriveBackup",
    permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) }
)
public class DriveBackupPlugin extends Plugin {

    private ActivityResultLauncher<IntentSenderRequest> consentLauncher;
    private PluginCall pendingAuth;

    @Override
    public void load() {
        consentLauncher = getActivity().registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), this::onConsent);
    }

    private AuthorizationRequest request() {
        return AuthorizationRequest.builder()
            .setRequestedScopes(Collections.singletonList(new Scope(BackupWorker.SCOPE)))
            .build();
    }

    @PluginMethod
    public void authorize(PluginCall call) {
        boolean interactive = Boolean.TRUE.equals(call.getBoolean("interactive", true));
        Identity.getAuthorizationClient(getActivity())
            .authorize(request())
            .addOnSuccessListener(result -> {
                if (result.hasResolution()) {
                    if (!interactive || result.getPendingIntent() == null) {
                        call.reject("Google Drive needs you to sign in.", "NEEDS_CONSENT");
                        return;
                    }
                    pendingAuth = call;
                    try {
                        consentLauncher.launch(new IntentSenderRequest.Builder(result.getPendingIntent().getIntentSender()).build());
                    } catch (Exception e) {
                        pendingAuth = null;
                        call.reject("Could not open Google sign-in.", "AUTH_FAILED", e);
                    }
                } else {
                    resolveToken(call, result);
                }
            })
            .addOnFailureListener(e -> call.reject(friendly(e), "AUTH_FAILED", e));
    }

    private void onConsent(ActivityResult r) {
        PluginCall call = pendingAuth;
        pendingAuth = null;
        if (call == null) return;
        if (r.getResultCode() != Activity.RESULT_OK || r.getData() == null) {
            call.reject("Google sign-in was cancelled.", "CANCELLED");
            return;
        }
        try {
            resolveToken(call, Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(r.getData()));
        } catch (ApiException e) {
            call.reject(friendly(e), "AUTH_FAILED", e);
        }
    }

    private void resolveToken(PluginCall call, AuthorizationResult result) {
        String token = result.getAccessToken();
        if (token == null) {
            call.reject("Google did not return Drive access.", "NO_TOKEN");
            return;
        }
        String email = accountEmail(result);
        SharedPreferences.Editor edit = BackupScheduler.prefs(getContext()).edit().putBoolean("connected", true);
        if (email != null) edit.putString("account", email);
        edit.apply();
        JSObject ret = new JSObject();
        ret.put("accessToken", token);
        ret.put("expiresIn", 3300);
        ret.put("email", email);
        call.resolve(ret);
    }

    /** The Google account Drive access was granted for (shown in the app so the user knows where backups go). */
    private static String accountEmail(AuthorizationResult result) {
        try {
            GoogleSignInAccount acc = result.toGoogleSignInAccount();
            if (acc == null) return null;
            if (acc.getEmail() != null) return acc.getEmail();
            Account a = acc.getAccount();
            return a != null ? a.name : null;
        } catch (Exception e) {
            return null;
        }
    }

    private static String friendly(Exception e) {
        if (e instanceof ApiException) {
            int code = ((ApiException) e).getStatusCode();
            if (code == CommonStatusCodes.DEVELOPER_ERROR) {
                return "Google sign-in isn't set up for this build yet (OAuth client for com.musab.inoutly is missing).";
            }
            if (code == CommonStatusCodes.NETWORK_ERROR) return "No internet connection.";
        }
        return "Google sign-in failed. Please try again.";
    }

    @PluginMethod
    public void schedule(PluginCall call) {
        String frequency = call.getString("frequency", "off");
        String time = call.getString("time", "21:00");
        Integer keep = call.getInt("keep", 10);
        Boolean wifiOnly = call.getBoolean("wifiOnly", false);
        BackupScheduler.update(getContext(), frequency, time, keep == null ? 10 : keep, Boolean.TRUE.equals(wifiOnly));
        call.resolve();
    }

    @PluginMethod
    public void runNow(PluginCall call) {
        BackupScheduler.runNow(getContext());
        call.resolve();
    }

    /** Called after a successful manual backup from the app, so the background job doesn't repeat it. */
    @PluginMethod
    public void markBackedUp(PluginCall call) {
        Long at = call.getLong("at", System.currentTimeMillis());
        BackupScheduler.prefs(getContext()).edit().putLong("lastSuccessAt", at == null ? System.currentTimeMillis() : at).remove("lastError").apply();
        call.resolve();
    }

    /**
     * Stops background backups and revokes InOutly's Drive access for the account, so the next
     * "Connect" asks again (and lets the user pick another account). Backups already on Drive stay.
     */
    @PluginMethod
    public void signOut(PluginCall call) {
        SharedPreferences p = BackupScheduler.prefs(getContext());
        String email = call.getString("account", p.getString("account", null));
        BackupScheduler.cancelAll(getContext());
        p.edit().putBoolean("connected", false).remove("account").apply();
        if (email == null || email.isEmpty()) {
            call.resolve();
            return;
        }
        RevokeAccessRequest req = RevokeAccessRequest.builder()
            .setAccount(new Account(email, "com.google"))
            .setScopes(Collections.singletonList(new Scope(BackupWorker.SCOPE)))
            .build();
        Identity.getAuthorizationClient(getContext())
            .revokeAccess(req)
            .addOnCompleteListener(t -> call.resolve());
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        SharedPreferences p = BackupScheduler.prefs(getContext());
        JSObject ret = new JSObject();
        ret.put("connected", p.getBoolean("connected", false));
        ret.put("account", p.getString("account", null));
        ret.put("scheduled", p.getBoolean("scheduled", false));
        ret.put("frequency", p.getString("frequency", "off"));
        ret.put("time", p.getString("time", "21:00"));
        ret.put("lastSuccessAt", p.getLong("lastSuccessAt", 0));
        ret.put("lastAttemptAt", p.getLong("lastAttemptAt", 0));
        ret.put("lastErrorAt", p.getLong("lastErrorAt", 0));
        ret.put("lastError", p.getString("lastError", null));
        call.resolve(ret);
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationPermissionResult");
    }

    @PermissionCallback
    private void notificationPermissionResult(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", getPermissionState("notifications") == PermissionState.GRANTED);
        call.resolve(ret);
    }
}

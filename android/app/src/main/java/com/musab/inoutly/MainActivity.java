package com.musab.inoutly;

import android.os.Bundle;
import android.view.View;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.musab.inoutly.backup.DriveBackupPlugin;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // App-specific native plugins must be registered before the bridge starts.
        registerPlugin(DriveBackupPlugin.class);
        registerPlugin(WindowBackgroundPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        hideScrollBarUntilTouched(getBridge().getWebView());
    }

    /** Android shows the scroll bar for a second when a window opens, which here is on top of the app's opening. */
    private static void hideScrollBarUntilTouched(View page) {
        page.setVerticalScrollBarEnabled(false);
        page.setOnTouchListener((view, event) -> {
            view.setVerticalScrollBarEnabled(true);
            view.setOnTouchListener(null);
            return false;
        });
    }
}

package com.musab.inoutly;

import android.os.Bundle;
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
    }
}

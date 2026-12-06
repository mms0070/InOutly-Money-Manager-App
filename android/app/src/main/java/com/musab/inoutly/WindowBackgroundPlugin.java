package com.musab.inoutly;

import android.content.res.Configuration;
import android.graphics.Color;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Paints the strips behind the status bar and the gesture bar in the app's theme colour.
 *
 * On WebView versions before 140, Capacitor's SystemBars pads the window instead of letting the
 * page draw behind the bars, so those strips show the window background. That background is
 * fixed to near-black, which hid the dark status-bar icons in light theme. SystemBars resets the
 * colour whenever it restyles the bars, so the web side calls setColor after SystemBars.setStyle,
 * and the colour is applied again after a configuration change.
 */
@CapacitorPlugin(name = "WindowBackground")
public class WindowBackgroundPlugin extends Plugin {

    private Integer color;

    @PluginMethod
    public void setColor(PluginCall call) {
        String value = call.getString("color");
        if (value == null) {
            call.reject("color is required");
            return;
        }
        try {
            color = Color.parseColor(value);
        } catch (IllegalArgumentException e) {
            call.reject("Invalid color: " + value);
            return;
        }
        getBridge().executeOnMainThread(() -> {
            applyColor();
            call.resolve();
        });
    }

    @Override
    protected void handleOnConfigurationChanged(Configuration newConfig) {
        super.handleOnConfigurationChanged(newConfig);
        // SystemBars resets the background in its own handler; post so this runs after it.
        getActivity().getWindow().getDecorView().post(this::applyColor);
    }

    private void applyColor() {
        if (color != null) {
            getActivity().getWindow().getDecorView().setBackgroundColor(color);
        }
    }
}

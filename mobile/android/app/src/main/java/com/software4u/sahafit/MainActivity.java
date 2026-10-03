package com.software4u.sahafit;

import android.graphics.Color;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.BridgeActivity;

/**
 * Edge to edge on every Android version, as Android 15 and later already do for an app targeting SDK 35+: the
 * SystemBars plugin (capacitor.config.ts) keeps the page clear of the bars, which show the dark window background of
 * the theme. Transparent bars with light icons, the same style as the plugin's. After super.onCreate, once
 * BridgeActivity has set the app theme.
 */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this, SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT));
    }
}

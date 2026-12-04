package com.mossandkettle.game;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MossClockPlugin.class);
        registerPlugin(MossBillingPlugin.class);
        registerPlugin(MossGamesPlugin.class);
        super.onCreate(savedInstanceState);
    }
}

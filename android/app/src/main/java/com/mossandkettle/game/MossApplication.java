package com.mossandkettle.game;

import android.app.Application;
import com.google.android.gms.games.PlayGamesSdk;

public class MossApplication extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        String gpgsId = getString(R.string.game_services_project_id).trim();
        if (!gpgsId.isEmpty() && !"0000000000".equals(gpgsId)) {
            PlayGamesSdk.initialize(this);
        }
    }
}

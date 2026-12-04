package com.mossandkettle.game;

import android.app.Activity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.games.SnapshotsClient;
import com.google.android.gms.games.snapshot.Snapshot;
import com.google.android.gms.games.snapshot.SnapshotMetadataChange;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "MossGames")
public class MossGamesPlugin extends Plugin {

    private boolean isGpgsConfigured() {
        String id = getContext().getString(R.string.game_services_project_id).trim();
        return !id.isEmpty() && !"0000000000".equals(id);
    }

    @PluginMethod
    public void signIn(PluginCall call) {
        if (!isGpgsConfigured()) {
            JSObject ret = new JSObject();
            ret.put("signedIn", false);
            call.resolve(ret);
            return;
        }
        Activity activity = getActivity();
        if (activity == null) {
            JSObject ret = new JSObject();
            ret.put("signedIn", false);
            call.resolve(ret);
            return;
        }
        PlayGames.getGamesSignInClient(activity)
                .isAuthenticated()
                .addOnCompleteListener(task -> {
                    boolean authed = task.isSuccessful()
                            && task.getResult() != null
                            && task.getResult().isAuthenticated();
                    JSObject ret = new JSObject();
                    ret.put("signedIn", authed);
                    call.resolve(ret);
                });
    }

    @PluginMethod
    public void saveSnapshot(PluginCall call) {
        if (!isGpgsConfigured()) {
            JSObject ret = new JSObject();
            ret.put("saved", false);
            call.resolve(ret);
            return;
        }
        String name = call.getString("name", "moss_and_kettle_primary_save_v1");
        String data = call.getString("data", "");
        String desc = call.getString("description", "Moss & Kettle Forest Save");
        Activity activity = getActivity();
        if (activity == null || data == null || data.isEmpty()) {
            JSObject ret = new JSObject();
            ret.put("saved", false);
            call.resolve(ret);
            return;
        }

        SnapshotsClient client = PlayGames.getSnapshotsClient(activity);
        client.open(name, true, SnapshotsClient.RESOLUTION_POLICY_MOST_RECENTLY_MODIFIED)
                .addOnSuccessListener(dataOrConflict -> {
                    Snapshot snapshot = dataOrConflict.getData();
                    if (snapshot == null) {
                        JSObject ret = new JSObject();
                        ret.put("saved", false);
                        call.resolve(ret);
                        return;
                    }
                    snapshot.getSnapshotContents().writeBytes(data.getBytes(StandardCharsets.UTF_8));
                    SnapshotMetadataChange metadataChange = new SnapshotMetadataChange.Builder()
                            .setDescription(desc != null ? desc : "Moss & Kettle Save")
                            .build();
                    client.commitAndClose(snapshot, metadataChange)
                            .addOnSuccessListener(meta -> {
                                JSObject ret = new JSObject();
                                ret.put("saved", true);
                                call.resolve(ret);
                            })
                            .addOnFailureListener(e -> {
                                JSObject ret = new JSObject();
                                ret.put("saved", false);
                                call.resolve(ret);
                            });
                })
                .addOnFailureListener(e -> {
                    JSObject ret = new JSObject();
                    ret.put("saved", false);
                    call.resolve(ret);
                });
    }

    @PluginMethod
    public void loadSnapshot(PluginCall call) {
        if (!isGpgsConfigured()) {
            JSObject ret = new JSObject();
            ret.put("data", JSObject.NULL);
            call.resolve(ret);
            return;
        }
        String name = call.getString("name", "moss_and_kettle_primary_save_v1");
        Activity activity = getActivity();
        if (activity == null) {
            JSObject ret = new JSObject();
            ret.put("data", JSObject.NULL);
            call.resolve(ret);
            return;
        }

        SnapshotsClient client = PlayGames.getSnapshotsClient(activity);
        client.open(name, false, SnapshotsClient.RESOLUTION_POLICY_MOST_RECENTLY_MODIFIED)
                .addOnSuccessListener(dataOrConflict -> {
                    try {
                        Snapshot snapshot = dataOrConflict.getData();
                        if (snapshot == null) {
                            JSObject ret = new JSObject();
                            ret.put("data", JSObject.NULL);
                            call.resolve(ret);
                            return;
                        }
                        byte[] bytes = snapshot.getSnapshotContents().readFully();
                        JSObject ret = new JSObject();
                        ret.put("data", new String(bytes, StandardCharsets.UTF_8));
                        call.resolve(ret);
                    } catch (Exception ex) {
                        JSObject ret = new JSObject();
                        ret.put("data", JSObject.NULL);
                        call.resolve(ret);
                    }
                })
                .addOnFailureListener(e -> {
                    JSObject ret = new JSObject();
                    ret.put("data", JSObject.NULL);
                    call.resolve(ret);
                });
    }

    @PluginMethod
    public void unlockAchievement(PluginCall call) {
        String achievementId = call.getString("achievementId");
        Activity activity = getActivity();
        if (!isGpgsConfigured() || activity == null || achievementId == null || achievementId.isEmpty()) {
            JSObject ret = new JSObject();
            ret.put("unlocked", false);
            call.resolve(ret);
            return;
        }
        PlayGames.getAchievementsClient(activity).unlock(achievementId);
        JSObject ret = new JSObject();
        ret.put("unlocked", true);
        call.resolve(ret);
    }
}

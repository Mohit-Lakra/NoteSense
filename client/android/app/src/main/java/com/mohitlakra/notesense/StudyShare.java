package com.mohitlakra.notesense;

import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.util.Base64;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "StudyShare")
public class StudyShare extends Plugin {
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private SharedPreferences prefs() { return getContext().getSharedPreferences("pending_share", 0); }
    @Override public void load() { accept(getActivity().getIntent()); }
    @Override protected void handleOnNewIntent(Intent intent) { accept(intent); }

    private void accept(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        if (uri == null || !"content".equals(uri.getScheme()) ||
            (getContext().getPackageName()+".fileprovider").equals(uri.getAuthority())) return;
        intent.setAction(Intent.ACTION_MAIN);
        io.execute(() -> {
            String id = UUID.randomUUID().toString();
            File file = new File(getContext().getFilesDir(), id);
            try {
                String type = getContext().getContentResolver().getType(uri);
                if (!"application/pdf".equals(type) && !"image/jpeg".equals(type) && !"image/png".equals(type))
                    throw new IOException("Choose a PDF, PNG or JPEG.");
                try (InputStream in = getContext().getContentResolver().openInputStream(uri);
                     OutputStream out = new FileOutputStream(file)) {
                    if (in == null) throw new IOException("File unavailable.");
                    byte[] buf = new byte[8192];
                    int total = 0, count;
                    while ((count = in.read(buf)) != -1) {
                        total += count;
                        if (total > 5*1024*1024) throw new IOException("Shared file exceeds 5 MiB.");
                        out.write(buf, 0, count);
                    }
                }
                String old = prefs().getString("id", null);
                prefs().edit().putString("id", id).putString("type", type).commit();
                if (old != null) new File(getContext().getFilesDir(), old).delete();
                notifyListeners("pending", new JSObject());
            } catch (Exception e) {
                file.delete();
                getActivity().runOnUiThread(() -> android.widget.Toast.makeText(getContext(),
                    "Could not import this file. Choose a PDF, JPEG or PNG up to 5 MiB.", android.widget.Toast.LENGTH_LONG).show());
            }
        });
    }

    @PluginMethod public void peek(PluginCall call) {
        io.execute(() -> {
            JSObject result = new JSObject();
            String id = prefs().getString("id", null);
            if (id != null) {
                result.put("id", id);
                result.put("type", prefs().getString("type", ""));
                if (call.getBoolean("withData", false)) {
                    try (InputStream in = new FileInputStream(new File(getContext().getFilesDir(), id));
                         ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                        byte[] buf = new byte[8192]; int n;
                        while ((n = in.read(buf)) != -1) bytes.write(buf,0,n);
                        result.put("data", Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP));
                    } catch (IOException e) { call.reject("Shared file unavailable."); return; }
                }
            }
            call.resolve(result);
        });
    }

    @PluginMethod public void clear(PluginCall call) {
        io.execute(() -> {
            String id = prefs().getString("id", null);
            if (id != null && id.equals(call.getString("id"))) {
                prefs().edit().clear().commit();
                new File(getContext().getFilesDir(), id).delete();
            }
            call.resolve();
        });
    }
}

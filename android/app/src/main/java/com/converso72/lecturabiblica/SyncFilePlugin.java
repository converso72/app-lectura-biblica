package com.converso72.lecturabiblica;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Native Android Storage Access Framework (SAF) plugin for syncing reading progress
 * with a JSON file stored directly in Google Drive (or any cloud/local folder)
 * without requiring Google Cloud Console or OAuth Client IDs.
 */
@CapacitorPlugin(name = "SyncFile")
public class SyncFilePlugin extends Plugin {
    private static final String PREFS_NAME = "biblia365_sync_file_prefs";
    private static final String KEY_URI = "sync_file_uri";
    private static final String KEY_NAME = "sync_file_name";
    private static final String PENDING_CREATE_CONTENT_KEY = "pending_create_content";

    private SharedPreferences getPrefs() {
        return getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private String queryDisplayName(Uri uri) {
        String result = "biblia365-sync.json";
        try (Cursor cursor = getContext().getContentResolver().query(
                uri,
                new String[]{OpenableColumns.DISPLAY_NAME},
                null,
                null,
                null
        )) {
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String name = cursor.getString(idx);
                    if (name != null && !name.trim().isEmpty()) {
                        result = name.trim();
                    }
                }
            }
        } catch (Exception ignored) {
            // Fall back to default filename
        }
        return result;
    }

    private void persistUriPermission(Uri uri, Intent data) {
        int takeFlags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
        if (data != null) {
            int granted = data.getFlags() & takeFlags;
            if (granted != 0) {
                takeFlags = granted;
            }
        }
        try {
            getContext().getContentResolver().takePersistableUriPermission(uri, takeFlags);
        } catch (SecurityException ignored) {
            // Fallback: try read-only persistable permission if provider restricts write persistence
            try {
                getContext().getContentResolver().takePersistableUriPermission(
                        uri,
                        Intent.FLAG_GRANT_READ_URI_PERMISSION
                );
            } catch (SecurityException ignored2) {
                // Provider may not support persistable permissions
            }
        }
    }

    private String readTextFromUri(Uri uri) throws Exception {
        ContentResolver resolver = getContext().getContentResolver();
        try (InputStream is = resolver.openInputStream(uri)) {
            if (is == null) {
                throw new Exception("No se pudo abrir el archivo de sincronización.");
            }
            StringBuilder sb = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(
                    new InputStreamReader(is, StandardCharsets.UTF_8)
            )) {
                char[] buf = new char[4096];
                int n;
                while ((n = reader.read(buf)) != -1) {
                    sb.append(buf, 0, n);
                }
            }
            return sb.toString();
        }
    }

    private void writeTextToUri(Uri uri, String content) throws Exception {
        ContentResolver resolver = getContext().getContentResolver();
        byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
        OutputStream os = null;
        try {
            try {
                os = resolver.openOutputStream(uri, "rwt");
            } catch (Exception e) {
                os = resolver.openOutputStream(uri, "wt");
            }
            if (os == null) {
                throw new Exception("No se pudo escribir en el archivo seleccionado.");
            }
            os.write(bytes);
            os.flush();
        } finally {
            if (os != null) {
                try {
                    os.close();
                } catch (Exception ignored) {
                }
            }
        }
    }

    @PluginMethod
    public void getLinkedFile(PluginCall call) {
        SharedPreferences prefs = getPrefs();
        String uriStr = prefs.getString(KEY_URI, null);
        String name = prefs.getString(KEY_NAME, null);
        JSObject ret = new JSObject();
        ret.put("linked", uriStr != null && !uriStr.isEmpty());
        if (uriStr != null) ret.put("uri", uriStr);
        if (name != null) ret.put("name", name);
        call.resolve(ret);
    }

    @PluginMethod
    public void pickSyncFile(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                "application/json",
                "text/plain",
                "application/octet-stream"
        });
        intent.addFlags(
                Intent.FLAG_GRANT_READ_URI_PERMISSION |
                Intent.FLAG_GRANT_WRITE_URI_PERMISSION |
                Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION |
                Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
        );
        startActivityForResult(call, intent, "handlePickFileResult");
    }

    @ActivityCallback
    private void handlePickFileResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("Selección cancelada.");
            return;
        }
        Intent data = result.getData();
        Uri uri = data.getData();
        if (uri == null) {
            call.reject("No se seleccionó ningún archivo.");
            return;
        }

        persistUriPermission(uri, data);
        String name = queryDisplayName(uri);

        getPrefs().edit()
                .putString(KEY_URI, uri.toString())
                .putString(KEY_NAME, name)
                .apply();

        JSObject ret = new JSObject();
        ret.put("uri", uri.toString());
        ret.put("name", name);
        call.resolve(ret);
    }

    @PluginMethod
    public void createSyncFile(PluginCall call) {
        String suggestedName = call.getString("fileName", "biblia365-sync.json");
        String initialContent = call.getString("content", "");

        getPrefs().edit()
                .putString(PENDING_CREATE_CONTENT_KEY, initialContent)
                .apply();

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_TITLE, suggestedName);
        intent.addFlags(
                Intent.FLAG_GRANT_READ_URI_PERMISSION |
                Intent.FLAG_GRANT_WRITE_URI_PERMISSION |
                Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
        );
        startActivityForResult(call, intent, "handleCreateFileResult");
    }

    @ActivityCallback
    private void handleCreateFileResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        String pendingContent = getPrefs().getString(PENDING_CREATE_CONTENT_KEY, "");
        getPrefs().edit().remove(PENDING_CREATE_CONTENT_KEY).apply();

        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("Creación cancelada.");
            return;
        }

        Intent data = result.getData();
        Uri uri = data.getData();
        if (uri == null) {
            call.reject("No se pudo crear el archivo.");
            return;
        }

        persistUriPermission(uri, data);
        String name = queryDisplayName(uri);

        try {
            if (pendingContent != null && !pendingContent.isEmpty()) {
                writeTextToUri(uri, pendingContent);
            }
        } catch (Exception e) {
            call.reject("Archivo creado, pero no se pudo escribir: " + e.getMessage());
            return;
        }

        getPrefs().edit()
                .putString(KEY_URI, uri.toString())
                .putString(KEY_NAME, name)
                .apply();

        JSObject ret = new JSObject();
        ret.put("uri", uri.toString());
        ret.put("name", name);
        call.resolve(ret);
    }

    @PluginMethod
    public void readSyncFile(PluginCall call) {
        String uriStr = getPrefs().getString(KEY_URI, null);
        if (uriStr == null || uriStr.isEmpty()) {
            call.reject("No hay ningún archivo de sincronización vinculado.");
            return;
        }
        try {
            String content = readTextFromUri(Uri.parse(uriStr));
            JSObject ret = new JSObject();
            ret.put("content", content);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No se pudo leer el archivo. Es posible que debas seleccionarlo de nuevo: " + e.getMessage());
        }
    }

    @PluginMethod
    public void writeSyncFile(PluginCall call) {
        String uriStr = getPrefs().getString(KEY_URI, null);
        String content = call.getString("content", "");
        if (uriStr == null || uriStr.isEmpty()) {
            call.reject("No hay ningún archivo de sincronización vinculado.");
            return;
        }
        try {
            writeTextToUri(Uri.parse(uriStr), content != null ? content : "");
            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No se pudo guardar en el archivo vinculado: " + e.getMessage());
        }
    }

    @PluginMethod
    public void clearSyncFile(PluginCall call) {
        SharedPreferences prefs = getPrefs();
        String uriStr = prefs.getString(KEY_URI, null);
        if (uriStr != null && !uriStr.isEmpty()) {
            try {
                Uri uri = Uri.parse(uriStr);
                getContext().getContentResolver().releasePersistableUriPermission(
                        uri,
                        Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                );
            } catch (Exception ignored) {
            }
        }
        prefs.edit().remove(KEY_URI).remove(KEY_NAME).apply();
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }
}

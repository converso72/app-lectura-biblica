package com.converso72.lecturabiblica;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageDecoder;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Native Android plugin for:
 * 1. Saving generated verse card PNGs directly to Gallery (Pictures/Biblia365).
 * 2. Sharing the exact PNG image via FileProvider to WhatsApp or any Android app.
 * 3. Picking a background photo reliably from the device Gallery.
 */
@CapacitorPlugin(name = "ShareMedia")
public class ShareMediaPlugin extends Plugin {

    private byte[] decodeBase64Image(String dataOrBase64) throws IllegalArgumentException {
        String clean = dataOrBase64;
        int commaIdx = clean.indexOf(',');
        if (commaIdx >= 0) {
            clean = clean.substring(commaIdx + 1);
        }
        return Base64.decode(clean, Base64.DEFAULT);
    }

    private String sanitizeFileName(String raw) {
        String safe = (raw == null || raw.trim().isEmpty())
                ? "biblia365_versiculo.png"
                : raw.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (!safe.toLowerCase().endsWith(".png")) {
            safe = safe + ".png";
        }
        return safe;
    }

    @PluginMethod
    public void savePngToGallery(PluginCall call) {
        String base64 = call.getString("base64");
        String fileName = sanitizeFileName(call.getString("fileName", "biblia365_versiculo.png"));
        if (base64 == null || base64.isEmpty()) {
            call.reject("Imagen vacía.");
            return;
        }

        try {
            byte[] bytes = decodeBase64Image(base64);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = getContext().getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Images.Media.DISPLAY_NAME, fileName);
                values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                values.put(
                        MediaStore.Images.Media.RELATIVE_PATH,
                        Environment.DIRECTORY_PICTURES + "/Biblia365"
                );
                values.put(MediaStore.Images.Media.IS_PENDING, 1);

                Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    call.reject("No se pudo crear el archivo en la Galería.");
                    return;
                }

                try (OutputStream os = resolver.openOutputStream(uri)) {
                    if (os == null) {
                        throw new Exception("No se pudo abrir la Galería para escribir.");
                    }
                    os.write(bytes);
                    os.flush();
                }

                values.clear();
                values.put(MediaStore.Images.Media.IS_PENDING, 0);
                resolver.update(uri, values, null, null);

                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("location", "Galería → Biblia365/" + fileName);
                call.resolve(ret);
            } else {
                File dir = new File(
                        Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES),
                        "Biblia365"
                );
                if (!dir.exists() && !dir.mkdirs()) {
                    call.reject("No se pudo crear la carpeta Pictures/Biblia365.");
                    return;
                }
                File outFile = new File(dir, fileName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(bytes);
                    fos.flush();
                }
                MediaScannerConnection.scanFile(
                        getContext(),
                        new String[]{outFile.getAbsolutePath()},
                        new String[]{"image/png"},
                        null
                );

                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("location", "Pictures/Biblia365/" + fileName);
                call.resolve(ret);
            }
        } catch (Exception e) {
            call.reject("Error al guardar la imagen: " + e.getMessage());
        }
    }

    @PluginMethod
    public void shareImage(PluginCall call) {
        String base64 = call.getString("base64");
        String fileName = sanitizeFileName(call.getString("fileName", "biblia365_versiculo.png"));
        String text = call.getString("text", "");
        String targetPackage = call.getString("targetPackage", null);

        if (base64 == null || base64.isEmpty()) {
            call.reject("Imagen vacía.");
            return;
        }

        try {
            byte[] bytes = decodeBase64Image(base64);

            File cacheDir = new File(getContext().getCacheDir(), "shared_images");
            if (!cacheDir.exists()) {
                //noinspection ResultOfMethodCallIgnored
                cacheDir.mkdirs();
            }

            // Use a unique filename per share so WhatsApp/Android never reuses a cached old image!
            String base = fileName.replaceFirst("(?i)\\.png$", "");
            File outFile = new File(cacheDir, base + "_" + System.currentTimeMillis() + ".png");
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(bytes);
                fos.flush();
            }

            String authority = getContext().getPackageName() + ".fileprovider";
            Uri contentUri = FileProvider.getUriForFile(getContext(), authority, outFile);

            Intent shareIntent = new Intent(Intent.ACTION_SEND);
            shareIntent.setType("image/png");
            shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
            if (text != null && !text.isEmpty()) {
                shareIntent.putExtra(Intent.EXTRA_TEXT, text);
            }
            shareIntent.setClipData(ClipData.newRawUri("Versículo", contentUri));
            shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            Activity activity = getActivity();
            if (activity == null) {
                call.reject("Actividad no disponible.");
                return;
            }

            if (targetPackage != null && !targetPackage.isEmpty()) {
                shareIntent.setPackage(targetPackage);
                try {
                    activity.startActivity(shareIntent);
                    JSObject ret = new JSObject();
                    ret.put("ok", true);
                    ret.put("mode", "direct");
                    call.resolve(ret);
                    return;
                } catch (ActivityNotFoundException ignored) {
                    // Try WhatsApp Business if standard WhatsApp is missing
                    if ("com.whatsapp".equals(targetPackage)) {
                        try {
                            shareIntent.setPackage("com.whatsapp.w4b");
                            activity.startActivity(shareIntent);
                            JSObject ret = new JSObject();
                            ret.put("ok", true);
                            ret.put("mode", "direct_business");
                            call.resolve(ret);
                            return;
                        } catch (ActivityNotFoundException ignored2) {
                            // Fall through to general chooser
                        }
                    }
                    shareIntent.setPackage(null);
                }
            }

            Intent chooser = Intent.createChooser(shareIntent, "Compartir versículo");
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            activity.startActivity(chooser);

            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("mode", "chooser");
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Error al compartir la imagen: " + e.getMessage());
        }
    }

    @PluginMethod
    public void shareTextFile(PluginCall call) {
        String content = call.getString("content", "");
        String rawName = call.getString("fileName", "informe_lectura_biblia365.txt");
        String mimeType = call.getString("mimeType", "text/plain");
        String title = call.getString("title", "Exportar informe de progreso");

        String safeName = (rawName == null || rawName.trim().isEmpty())
                ? "informe_lectura_biblia365.txt"
                : rawName.replaceAll("[^a-zA-Z0-9._-]", "_");

        try {
            File cacheDir = new File(getContext().getCacheDir(), "shared_reports");
            if (!cacheDir.exists()) {
                //noinspection ResultOfMethodCallIgnored
                cacheDir.mkdirs();
            }

            File outFile = new File(cacheDir, safeName);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write((content != null ? content : "").getBytes(StandardCharsets.UTF_8));
                fos.flush();
            }

            String authority = getContext().getPackageName() + ".fileprovider";
            Uri contentUri = FileProvider.getUriForFile(getContext(), authority, outFile);

            Intent shareIntent = new Intent(Intent.ACTION_SEND);
            shareIntent.setType(mimeType != null ? mimeType : "text/plain");
            shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
            shareIntent.putExtra(Intent.EXTRA_SUBJECT, title);
            shareIntent.setClipData(ClipData.newRawUri(title, contentUri));
            shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            Activity activity = getActivity();
            if (activity == null) {
                call.reject("Actividad no disponible.");
                return;
            }

            Intent chooser = Intent.createChooser(shareIntent, title);
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            activity.startActivity(chooser);

            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Error al exportar el informe: " + e.getMessage());
        }
    }

    @PluginMethod
    public void pickBackgroundImage(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
        intent.setType("image/*");
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        startActivityForResult(call, Intent.createChooser(intent, "Elegir foto de fondo"), "handlePickImageResult");
    }

    @ActivityCallback
    private void handlePickImageResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("Selección cancelada.");
            return;
        }
        Uri uri = result.getData().getData();
        if (uri == null) {
            call.reject("No se seleccionó ninguna imagen.");
            return;
        }

        try {
            ContentResolver resolver = getContext().getContentResolver();
            Bitmap bitmap;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                ImageDecoder.Source source = ImageDecoder.createSource(resolver, uri);
                bitmap = ImageDecoder.decodeBitmap(source, (decoder, info, s) -> {
                    decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                    int w = info.getSize().getWidth();
                    int h = info.getSize().getHeight();
                    int maxDim = Math.max(w, h);
                    if (maxDim > 1600) {
                        float scale = 1600f / maxDim;
                        decoder.setTargetSize(
                                Math.max(1, Math.round(w * scale)),
                                Math.max(1, Math.round(h * scale))
                        );
                    }
                });
            } else {
                try (InputStream is = resolver.openInputStream(uri)) {
                    bitmap = BitmapFactory.decodeStream(is);
                }
                if (bitmap != null) {
                    int maxDim = Math.max(bitmap.getWidth(), bitmap.getHeight());
                    if (maxDim > 1600) {
                        float scale = 1600f / maxDim;
                        bitmap = Bitmap.createScaledBitmap(
                                bitmap,
                                Math.max(1, Math.round(bitmap.getWidth() * scale)),
                                Math.max(1, Math.round(bitmap.getHeight() * scale)),
                                true
                        );
                    }
                }
            }

            if (bitmap == null) {
                call.reject("No se pudo decodificar la imagen seleccionada.");
                return;
            }

            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.JPEG, 86, baos);
            String encoded = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);

            JSObject ret = new JSObject();
            ret.put("dataUrl", "data:image/jpeg;base64," + encoded);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No se pudo cargar la foto: " + e.getMessage());
        }
    }
}

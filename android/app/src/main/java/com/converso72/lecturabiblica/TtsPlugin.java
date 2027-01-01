package com.converso72.lecturabiblica;

import android.content.Intent;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Native Android Text-To-Speech plugin using the device's own TTS engine
 * (Google Speech Services, Samsung TTS, etc.) for offline, customizable
 * verse-by-verse Bible reading.
 */
@CapacitorPlugin(name = "BibleTts")
public class TtsPlugin extends Plugin implements TextToSpeech.OnInitListener {

    private TextToSpeech tts;
    private boolean ready = false;
    private boolean initFailed = false;
    private final List<Runnable> pendingActions = new ArrayList<>();

    private synchronized void ensureInit(Runnable onReady, Runnable onFail) {
        if (ready && tts != null) {
            onReady.run();
            return;
        }
        if (initFailed) {
            onFail.run();
            return;
        }
        pendingActions.add(() -> {
            if (ready && tts != null) {
                onReady.run();
            } else {
                onFail.run();
            }
        });
        if (tts == null) {
            try {
                tts = new TextToSpeech(getContext().getApplicationContext(), this);
            } catch (Exception e) {
                initFailed = true;
                flushPending();
            }
        }
    }

    @Override
    public void onInit(int status) {
        synchronized (this) {
            if (status == TextToSpeech.SUCCESS && tts != null) {
                try {
                    Locale esLocale = new Locale("es", "ES");
                    int langRes = tts.setLanguage(esLocale);
                    if (langRes == TextToSpeech.LANG_MISSING_DATA
                            || langRes == TextToSpeech.LANG_NOT_SUPPORTED) {
                        tts.setLanguage(new Locale("es"));
                    }
                    tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override
                        public void onStart(String utteranceId) {
                            emitTtsEvent("start", utteranceId, null);
                        }

                        @Override
                        public void onDone(String utteranceId) {
                            emitTtsEvent("done", utteranceId, null);
                        }

                        @Override
                        @Deprecated
                        public void onError(String utteranceId) {
                            emitTtsEvent("error", utteranceId, "Error al reproducir voz.");
                        }

                        @Override
                        public void onError(String utteranceId, int errorCode) {
                            emitTtsEvent("error", utteranceId, "Error TTS (" + errorCode + ")");
                        }

                        @Override
                        public void onStop(String utteranceId, boolean interrupted) {
                            emitTtsEvent("stop", utteranceId, null);
                        }
                    });
                    ready = true;
                } catch (Exception e) {
                    initFailed = true;
                }
            } else {
                initFailed = true;
            }
        }
        flushPending();
    }

    private void flushPending() {
        List<Runnable> copy;
        synchronized (this) {
            copy = new ArrayList<>(pendingActions);
            pendingActions.clear();
        }
        for (Runnable r : copy) {
            r.run();
        }
    }

    private void emitTtsEvent(String type, String utteranceId, String message) {
        JSObject data = new JSObject();
        data.put("type", type);
        data.put("utteranceId", utteranceId != null ? utteranceId : "");
        if (message != null) {
            data.put("message", message);
        }
        notifyListeners("ttsEvent", data);
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        ensureInit(
                () -> {
                    JSObject ret = new JSObject();
                    ret.put("available", true);
                    call.resolve(ret);
                },
                () -> {
                    JSObject ret = new JSObject();
                    ret.put("available", false);
                    call.resolve(ret);
                }
        );
    }

    @PluginMethod
    public void getVoices(PluginCall call) {
        ensureInit(
                () -> {
                    JSArray result = new JSArray();
                    try {
                        Set<Voice> voices = tts.getVoices();
                        if (voices != null && !voices.isEmpty()) {
                            List<Voice> filtered = new ArrayList<>();
                            for (Voice v : voices) {
                                if (v == null || v.getLocale() == null) continue;
                                String lang = v.getLocale().getLanguage();
                                if ("es".equalsIgnoreCase(lang)) {
                                    filtered.add(v);
                                }
                            }
                            if (filtered.isEmpty()) {
                                filtered.addAll(voices);
                            }
                            Collections.sort(filtered, Comparator
                                    .comparing((Voice v) -> v.isNetworkConnectionRequired())
                                    .thenComparing(v -> v.getLocale().toString())
                                    .thenComparing(Voice::getName));

                            for (Voice v : filtered) {
                                JSObject obj = new JSObject();
                                obj.put("id", v.getName());
                                String country = v.getLocale().getDisplayCountry(new Locale("es", "ES"));
                                String label = v.getLocale().getDisplayLanguage(new Locale("es", "ES"));
                                if (country != null && !country.isEmpty()) {
                                    label = label + " (" + country + ")";
                                }
                                if (v.isNetworkConnectionRequired()) {
                                    label = label + " · red";
                                }
                                obj.put("name", label + " — " + v.getName());
                                obj.put("lang", v.getLocale().toLanguageTag());
                                obj.put("isLocal", !v.isNetworkConnectionRequired());
                                result.put(obj);
                            }
                        }
                    } catch (Exception ignored) {
                    }
                    JSObject ret = new JSObject();
                    ret.put("voices", result);
                    call.resolve(ret);
                },
                () -> {
                    JSObject ret = new JSObject();
                    ret.put("voices", new JSArray());
                    call.resolve(ret);
                }
        );
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        if (text == null || text.trim().isEmpty()) {
            call.reject("Texto vacío.");
            return;
        }
        float rate = call.getFloat("rate", 1.0f);
        String voiceId = call.getString("voiceId", "");
        String utteranceId = call.getString("utteranceId", "v_" + System.currentTimeMillis());

        ensureInit(
                () -> {
                    try {
                        float safeRate = Math.max(0.5f, Math.min(2.5f, rate));
                        tts.setSpeechRate(safeRate);
                        tts.setPitch(1.0f);

                        if (voiceId != null && !voiceId.trim().isEmpty()) {
                            Set<Voice> voices = tts.getVoices();
                            if (voices != null) {
                                for (Voice v : voices) {
                                    if (v != null && voiceId.equals(v.getName())) {
                                        tts.setVoice(v);
                                        break;
                                    }
                                }
                            }
                        }

                        int res = tts.speak(
                                text.trim(),
                                TextToSpeech.QUEUE_FLUSH,
                                null,
                                utteranceId
                        );
                        if (res == TextToSpeech.ERROR) {
                            call.reject("No se pudo iniciar la lectura en voz alta.");
                            return;
                        }
                        JSObject ret = new JSObject();
                        ret.put("ok", true);
                        ret.put("utteranceId", utteranceId);
                        call.resolve(ret);
                    } catch (Exception e) {
                        call.reject("Error TTS: " + e.getMessage());
                    }
                },
                () -> call.reject("El motor de voz (TTS) no está disponible en este dispositivo.")
        );
    }

    @PluginMethod
    public void stop(PluginCall call) {
        try {
            if (tts != null && ready) {
                tts.stop();
            }
        } catch (Exception ignored) {
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void openTtsSettings(PluginCall call) {
        try {
            Intent intent = new Intent("com.android.settings.TTS_SETTINGS");
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No se pudieron abrir los ajustes de voz: " + e.getMessage());
        }
    }

    @Override
    protected void handleOnDestroy() {
        synchronized (this) {
            if (tts != null) {
                try {
                    tts.stop();
                    tts.shutdown();
                } catch (Exception ignored) {
                }
                tts = null;
                ready = false;
            }
        }
        super.handleOnDestroy();
    }
}

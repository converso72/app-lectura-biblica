# Lectura Bíblica Anual (Biblia 365)

Aplicación **Web (PWA) y Android nativa (Smartphone y Tablet)** en **React + TypeScript + Vite + Capacitor** para seguimiento diario de lectura bíblica capítulo a capítulo (con **Plan de lectura Julio Martínez** integrado, lector **RVR1960 / NTV**, recuperación de capítulos pendientes y generador de planes alternativos con IA).

## Versión Android (Smartphone y Tablet)

La app utiliza **Capacitor** sobre el mismo código base con diseño adaptativo y soporte completo para pantallas pequeñas, medianas y grandes (`small`, `normal`, `large`, `xlarge`), rotación libre y multiventana:

- **Smartphone Android (`< 768px`)**: barra de navegación inferior, lector bíblico a pantalla completa, respeto de áreas seguras (notch / barra de gestos), sincronización de barra de estado según el tema de lectura (papel, sepia o noche) y manejo nativo del botón **Atrás**.
- **Tablet Android (`>= 768px`, vertical y horizontal)**:
  - Barra lateral de navegación (*Navigation Rail* de `88px` en vertical y barra lateral expandida de `232px` en horizontal).
  - Tarjetas de lectura y capítulos pendientes en **2 columnas** y mapa anual en **2–3 columnas**.
  - **Lector bíblico en pantalla dividida** (*master-detail* a partir de `900px`) para ver las lecturas del día a la izquierda y leer los capítulos a la derecha, con botón para expandir a pantalla completa cuando quieras.
- **Recursos nativos incluidos**: iconos adaptativos (`mdpi`–`xxxhdpi`), pantallas de inicio (*splash screen*) en vertical y horizontal, y `AndroidManifest.xml` configurado para smartphones y tablets Android.

### Compilar el APK de Android

Requisitos: Node.js 18+, Java JDK 17/21 y Android SDK (API 34).

```bash
npm install
npm run android:apk
```

El APK compilado se genera en:
```text
android/app/build/outputs/apk/debug/app-debug.apk
```

Otros comandos útiles:
- Sincronizar cambios web con el proyecto Android: `npm run android:sync`
- Generar Android App Bundle (`.aab`) para Google Play: `npm run android:bundle`
- Abrir en Android Studio: `npx cap open android`

## Cómo ejecutar la versión Web / PWA

1. Instala las dependencias (requiere Node.js):
   ```bash
   npm install
   ```
2. Inicia el servidor de desarrollo:
   ```bash
   npm run dev -- --host
   ```
3. Para compilar la versión de producción (PWA):
   ```bash
   npm run build
   ```

## Notas al cambiar de dispositivo
- Si ya tenías lecturas marcadas o planes creados en otro dispositivo, puedes ir a **Ajustes → Exportar respaldo** y pulsar **Importar respaldo** en tu smartphone o tablet Android.

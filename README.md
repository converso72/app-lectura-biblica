# Lectura Bíblica Anual (Biblia 365)

Aplicación **Web (PWA) y Android nativa (Smartphone y Tablet)** en **React + TypeScript + Vite + Capacitor** para seguimiento diario de lectura bíblica capítulo a capítulo (lector **RVR1960 / NTV**, recuperación de capítulos pendientes, **5 planes integrados**, generador de planes alternativos con IA y **sincronización con Google Drive** entre dispositivos).

## Descargar APK (Android Smartphone y Tablet)

- **Último APK compilado (`.zip` con `app-debug.apk` dentro):**
  [Descargar Biblia 365 Android (Artifact #18326854015)](https://github.com/converso72/app-lectura-biblica/actions/runs/52959662699/artifacts/18326854015)
- **Página de la compilación:**
  [GitHub Actions · Run #52959662699](https://github.com/converso72/app-lectura-biblica/actions/runs/52959662699)
- **Todas las compilaciones automáticas futuras:**
  [GitHub Actions · Build Android APK](https://github.com/converso72/app-lectura-biblica/actions/workflows/android-apk.yml)

> *(Para descargar artefactos de GitHub Actions hay que tener sesión iniciada en GitHub.)*

### Cómo instalarlo en tu smartphone o tablet Android
1. Descarga el `.zip` y descomprime **`app-debug.apk`**.
2. Ábrelo desde **Archivos / Descargas**.
3. Si Android lo solicita, activa **“Permitir desde esta fuente”** y pulsa **Instalar**.

## Planes de lectura integrados (365 días)

Puedes cambiar de plan en cualquier momento desde **Ajustes → Plan de lectura activo**; cada plan conserva su propio progreso:

1. **Plan de lectura Julio Martínez** — Plan anual completo con AT, NT, Salmo y Proverbio.
2. **La Biblia en un año (Clásico)** — Recorrido continuo de `Génesis 1` a `Apocalipsis 22` (`1.189` capítulos, 3–4 cap./día).
3. **Robert Roberts (Bible Companion)** — 3 lecturas diarias: AT **1×** (`929` cap.) y NT **2×** (`520` cap.).
4. **Robert Murray M’Cheyne** — 4 lecturas diarias: AT **1×** (`929` cap.), NT **2×** (`520` cap.) y Salmos **2×** (`300` cap.).
5. **Plan Cronológico 365** — Secuencia histórica aproximada de AT (`929` cap.) y NT (`260` cap.).

## Sincronización con Google Drive entre varios dispositivos

La app incluye sincronización multi-dispositivo con **fusión inteligente por capítulo** (sin perder lecturas hechas sin conexión en el móvil o la tablet):

- **Modo directo (recomendado, sin Google Cloud):** en **Ajustes → Sincronización con Google Drive**, pulsa **Crear archivo nuevo en Google Drive** en el primer dispositivo para guardar `biblia365-sync.json`, y en los demás dispositivos pulsa **Elegir archivo en Google Drive** seleccionando ese mismo archivo. En Android se usa *Storage Access Framework* con permisos persistentes y sincronización automática al marcar capítulos o abrir la app.
- **Modo avanzado (API OAuth de Google Drive):** disponible plegado en la misma tarjeta si prefieres usar `appDataFolder` con un *Google OAuth Client ID* propio.

## Versión Android (Smartphone y Tablet)

La app utiliza **Capacitor** sobre el mismo código base con diseño adaptativo y soporte completo para pantallas `small`, `normal`, `large` y `xlarge`, rotación libre y multiventana:

- **Smartphone Android (`< 768px`)**: barra de navegación inferior, lector bíblico a pantalla completa, respeto de áreas seguras (notch / barra de gestos), sincronización de barra de estado según el tema de lectura (papel, sepia o noche) y manejo nativo del botón **Atrás**.
- **Tablet Android (`>= 768px`, vertical y horizontal)**:
  - Barra lateral de navegación (*Navigation Rail* de `88px` en vertical y barra lateral expandida de `232px` en horizontal).
  - Tarjetas de lectura y capítulos pendientes en **2 columnas** y mapa anual en **2–3 columnas**.
  - **Lector bíblico en pantalla dividida** (*master-detail* a partir de `900px`) para ver las lecturas del día a la izquierda y leer los capítulos a la derecha, con botón para expandir a pantalla completa cuando quieras.
- **Recursos nativos incluidos**: iconos adaptativos (`mdpi`–`xxxhdpi`), pantallas de inicio (*splash screen*) en vertical y horizontal, plugin nativo `SyncFilePlugin` y `AndroidManifest.xml` configurado para smartphones y tablets Android.

### Compilar el APK localmente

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
- Además de la sincronización automática con Google Drive, puedes usar **Ajustes → Exportar respaldo** / **Importar respaldo** en cualquier momento.

# Lectura Bíblica Anual (Biblia 365)

Aplicación PWA en **React + TypeScript + Vite** para seguimiento diario de lectura bíblica capítulo a capítulo (con **Plan de lectura Julio Martínez** integrado, lector **RVR1960 / NTV**, recuperación de capítulos pendientes y generador de planes alternativos con IA).

## Cómo ejecutar en un nuevo PC (ej. `ryzen5`)

1. Abre esta carpeta como **Workspace** en **Antigravity** (`File → Open Folder...`).
2. Instala las dependencias (requiere Node.js):
   ```powershell
   npm install
   ```
3. Inicia el servidor de desarrollo:
   ```powershell
   npm run dev -- --host
   ```
4. Para compilar la versión de producción (PWA):
   ```powershell
   npm run build
   ```

## Notas al cambiar de dispositivo
- Si ya tenías lecturas marcadas o planes creados en el otro PC, puedes ir a **Ajustes → Exportar respaldo** en el navegador antiguo y pulsar **Importar respaldo** en el nuevo.

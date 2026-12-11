# Documentación Técnica: Dashboard KPI Diario, Rendimiento Percibido y Resiliencia del Mapa
## ChileBiteFront — Analítica por Lotes, Navbar Instantánea, Skeletons y Fallback 2D con Leaflet

**Fecha:** Diciembre 2026

---

## 1. Resumen Ejecutivo

Esta entrega consolida mejoras transversales en administración, telemetría, velocidad percibida en toda la aplicación y compatibilidad del visor de mapas del Marketplace:

1. **Tablero Administrativo de KPIs (`/admin/dashboard`) y Opiniones (`/admin/opiniones`):** ingesta de eventos por lotes diarios, encuestas reales CSAT/SUS y auditoría nutricional e inventario sin unidades desde Supabase.
2. **Carga Instantánea de Navegación y Skeletons Globales:** renderizado inmediato de `NavbarFallback.astro` en el slot SSR de `<Navbar client:only="react">`, eliminación de spinners bloqueantes y reemplazo por skeletons estructurados en vistas autenticadas y formularios.
3. **Resiliencia del Mapa (`/marketplace` y `/marketplace/[id]`):** corrección de colisión `Map` vs `globalThis.Map`, detección segura de soporte WebGL2 antes de instanciar MapLibre GL y visor interactivo 2D de respaldo con Leaflet (`LeafletLocaleMap.tsx`) para navegadores con aceleración gráfica desactivada.
4. **Limpieza del Repositorio:** eliminación de código/imports sin uso, componentes huérfanos y scripts SQL sueltos ya aplicados en Supabase.

---

## 2. Arquitectura y Flujos Implementados

### 2.1 Analítica KPI y Encuestas CSAT/SUS

```mermaid
flowchart LR
    UI["Calculadora / Recetas / Copilot"] -->|Cola batched| AC["analyticsClient.js"]
    FB["FeedbackBanner.jsx"] -->|CSAT 1-5 + SUS 0-100| APIF["POST /api/analytics/feedback"]
    AC -->|POST lote <= 50 eventos| APIE["POST /api/analytics/event"]
    APIE --> DB[("Supabase: analytics_events / user_feedback / daily_rollups")]
    APIF --> DB
    DB --> APID["GET /api/admin/dashboard"]
    APID --> DASH["/admin/dashboard + /admin/opiniones"]
```

- **Backend API:**
  - [event.js](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/pages/api/analytics/event.js): valida lotes de hasta `50` eventos (`MAX_BATCH_EVENTS = 50`) y degrada sin errores si falta la tabla en Supabase.
  - [feedback.js](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/pages/api/analytics/feedback.js): almacena calificaciones CSAT (`1-5`), puntaje SUS opcional (`0-100`) y comentario asociado al contexto.
  - [dashboard.js](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/pages/api/admin/dashboard.js): consolida KPIs diarios, auditoría nutricional y métricas de catálogo para administradores.
- **Frontend Admin y Utilidades:**
  - [dashboardAnalytics.js](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/shared/utils/dashboardAnalytics.js) y [analyticsClient.js](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/lib/analyticsClient.js).
  - [AdminDashboard.jsx](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/features/admin/components/AdminDashboard.jsx), [DashboardCharts.jsx](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/features/admin/components/DashboardCharts.jsx), [DashboardDetailModals.jsx](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/features/admin/components/DashboardDetailModals.jsx), [DashboardSkeleton.jsx](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/features/admin/components/DashboardSkeleton.jsx) y [DashboardFallback.astro](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/features/admin/components/DashboardFallback.astro).
  - [FeedbackExplorer.jsx](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/features/admin/components/FeedbackExplorer.jsx) en `/admin/opiniones` y enlace directo `?filter=missing_unit` / `#demanda-ingredientes` en [IngredientManager.jsx](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/features/admin/components/IngredientManager.jsx).

### 2.2 Navegación Instantánea, Skeletons y Pre-optimización Vite

- Creado [NavbarFallback.astro](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/shared/layout/NavbarFallback.astro) e integrado en el slot `fallback` de todas las páginas Astro para evitar que la barra de navegación aparezca vacía durante la hidratación de React.
- Eliminados estados de carga en la barra superior ([Navbar.jsx](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/shared/layout/Navbar.jsx)) usando lectura inmediata de pista local en `sessionStorage`/`localStorage` y caché inicial en [MacroCalculator.jsx](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/features/macros/MacroCalculator.jsx).
- Reemplazados spinners de carga inicial por skeletons estructurales en páginas Astro y vistas de Perfil, Colección, Ajustes, Comentarios, Autenticación y retorno Webpay.
- Añadidos `'clsx'`, `'tailwind-merge'` y `'framer-motion'` a `vite.optimizeDeps.include` en [astro.config.mjs](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/astro.config.mjs).

### 2.3 Visor de Mapas Resiliente (MapLibre 3D + Fallback Interactivo 2D Leaflet)

```mermaid
flowchart TD
    M["Componente Map (src/components/ui/map.tsx)"] --> CHK{"¿hasWebGL2Support()?"}
    CHK -- Sí --> ML["Cargar maplibre-gl + mapa vectorial 3D"]
    ML -- Falla painter / GPU --> ERR["setMapError(...)"]
    CHK -- No --> ERR
    ERR --> FB["Renderizar prop fallback (LeafletLocaleMap.tsx)"]
    FB --> LF["Cargar Leaflet 2D + pines por categoría + tarjeta flotante"]
```

- [LocalesMapPreview.tsx](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/features/locales/components/LocalesMapPreview.tsx): corregido el uso de `globalThis.Map` para fusionar locales propios y estáticos sin colisionar con el componente `<Map>`.
- [map.tsx](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/components/ui/map.tsx): incorporada detección previa `hasWebGL2Support()`, prop opcional `fallback` y manejo controlado de `mapError` en lugar de relanzar `GPUInitializationError` durante el render.
- [LeafletLocaleMap.tsx](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/features/locales/components/LeafletLocaleMap.tsx): conectado como fallback en [LocalesMapPreview.tsx](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/features/locales/components/LocalesMapPreview.tsx) y [SellerLocationMap.tsx](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/features/locales/components/SellerLocationMap.tsx) para mostrar mapa 2D interactivo sin requerir WebGL2.

### 2.4 Limpieza de Código y Archivos Obsoletos

- Eliminados archivos SQL/plan sueltos de la raíz del repositorio (`supabase_dashboard_analytics_migration.sql`, `supabase_ingredient_requests_migration.sql`, `supabase_payments_migration.sql`, `SUPABASE_NUEVO_FLUJO_IDENTIDADES_PLAN.md`) y componente huérfano `LocaleBadge.tsx`.
- Removidas funciones sin uso (`uploadAvatar`, `getEmbedUrl`, `BRAND_DARK`, `ScrollPerspectiveShowcase`) e imports no utilizados en componentes de React/Astro. (`DashboardHeaderSkeleton` fue restaurada en [DashboardSkeleton.jsx](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/features/admin/components/DashboardSkeleton.jsx) porque `DashboardFullSkeleton` la requiere en el render inicial, junto con ajustes responsive para evitar overflow en móvil.)

---

## 3. Verificación y Pruebas

- **`npm test` (`Recetas/`):** `27/27` pruebas unitarias aprobadas (`tests/copilot.test.mjs` y `tests/dashboardAnalytics.test.mjs`; `0` fallidas, `0` omitidas).
- **`npm run build` (`Recetas/`):** `astro build` completado con código de salida `0`.

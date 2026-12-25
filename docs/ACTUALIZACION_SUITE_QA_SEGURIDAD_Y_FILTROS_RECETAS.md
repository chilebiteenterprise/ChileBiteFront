# Documentación Técnica: Suite QA Integral, Seguridad/Rate Limiting y Filtros Multiselección Facetados
## ChileBiteFront — Protección Anti-Abuso, Correcciones E2E/WCAG y Rediseño de Filtros del Recetario

**Fecha:** Diciembre 2026

---

## 1. Resumen Ejecutivo

Esta entrega fortalece la seguridad, estabilidad, accesibilidad y experiencia de búsqueda de `ChileBiteFront/Recetas` en cuatro frentes:

1. **Seguridad y Rate Limiting Global:** middleware de control de tasa (`src/middleware.js` + `src/lib/rateLimit.js`) con ventanas diferenciadas por tipo de ruta, soporte automático para Upstash Redis REST en producción distribuida y cabeceras HTTP endurecidas en `vercel.json`.
2. **Filtros Multiselección y Conteo Facetado en `/recipes`:** selector unificado `FilterMultiSelect.jsx` (con portal flotante, buscador, íconos por categoría y chips removibles) para **Origen / País**, **Estilo de Vida** y **Tipo de Plato**, con intersección estricta `AND` entre grupos y recálculo dinámico de cantidades por opción.
3. **Correcciones Integrales UI/UX, E2E, WCAG 2.1 AA y Web Vitals:** solución de hallazgos en Home (modo claro), mapas (`ChileMap.jsx`, Marketplace), blog (`/blog/pirque-maipo`), rutas de autenticación (`/auth/login`, `/auth/forgot-password`), `<!doctype html>` en las 25 páginas `.astro` y optimización WebP de `public/images/Sitio.webp` (`156 KB`).
4. **Suite QA Reutilizable y Limpieza:** pruebas automatizadas unitarias, E2E en Chrome (desktop y móvil), accesibilidad WCAG 2.1 A/AA, seguridad (SAST/DAST), carga/concurrencia y Lighthouse bajo `Recetas/tests/`, además de la desinstalación de dependencias heredadas de HeroUI v2 (`@heroui/system`, `@heroui/theme`, `@heroui/toast`).

---

## 2. Arquitectura de Rate Limiting y Seguridad

```mermaid
flowchart LR
    REQ["Petición HTTP (Cliente / Bot)"] --> MW["src/middleware.js"]
    MW --> RULE["getRateLimitRule(pathname)"]
    RULE -- "Asset estático" --> NEXT["Pasar sin conteo"]
    RULE -- "API / SSR" --> STORE{"¿UPSTASH_REDIS_REST_*?"}
    STORE -- "Sí (Producción distribuida)" --> REDIS["Upstash Redis REST (INCR + PEXPIRE)"]
    STORE -- "No (Local / Fallback)" --> MEM["Memoria local (Map por IP + ventana)"]
    REDIS --> DEC{"¿Excede límite?"}
    MEM --> DEC
    DEC -- "Sí" --> R429["HTTP 429 + Retry-After + X-RateLimit-*"]
    DEC -- "No" --> APP["Endpoint Astro / SSR"]
```

- **Archivos clave:**
  - `Recetas/src/middleware.js`: intercepta peticiones SSR y API, identifica IP real (`x-vercel-forwarded-for`, `x-forwarded-for`, `cf-connecting-ip`) y responde `429 Too Many Requests` con cabeceras estándar `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining` y `X-RateLimit-Reset`.
  - `Recetas/src/lib/rateLimit.js`: define reglas diferenciadas (más estrictas en `/api/copilot` y `/api/payments/*`, intermedias en `/api/analytics/*` y `/api/admin/*`, amplias en SSR) con backend dual (Upstash Redis REST o memoria local).
  - `Recetas/vercel.json`: aplica cabeceras de seguridad (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).
  - Validación y endurecimiento en `Recetas/src/pages/api/copilot.js`, `Recetas/src/pages/api/payments/create.js`, `Recetas/src/pages/api/payments/locale.js`, `Recetas/src/pages/api/admin/autocomplete-ingredient.js` y `Recetas/src/lib/webpayService.js`.

---

## 3. Filtros Multiselección con Conteo Facetado (`/recipes`)

```mermaid
flowchart TD
    ALL["Catálogo de Recetas (Supabase)"] --> BASE["facetBase (RecipeGrid.jsx): búsqueda + favoritas + dificultad"]
    BASE --> RF["RecipeFilters.jsx (useMemo facetado)"]
    RF --> C1["countryCounts: respeta Tipo + Estilo"]
    RF --> C2["tipoCounts: respeta País + Estilo"]
    RF --> C3["estiloCounts: respeta País + Tipo + Estilos ya elegidos"]
    C1 --> UI["FilterMultiSelect.jsx (Portal flotante + Buscador + Chips ×)"]
    C2 --> UI
    C3 --> UI
    BASE --> FILT["filteredRecipes: País (OR) AND Tipo (OR) AND Estilo (AND)"]
    FILT --> GRID["Grid paginado de RecipeCard"]
```

- **Componentes nuevos y actualizados:**
  - `Recetas/src/features/recipes/components/FilterMultiSelect.jsx`: selector unificado (`h-11`, `text-sm`) con popover renderizado vía `createPortal` (evitando recorte por `overflow-y-auto` del panel lateral y ajustándose automáticamente hacia arriba si no hay espacio inferior), buscador interno para listas extensas, botón `Limpiar selección` y chips removibles (`×`).
  - `Recetas/src/features/recipes/components/categoryIcons.js`: mapa dinámico de íconos `lucide-react` para categorías de *Estilo de Vida* y *Tipo de Plato* con fallback automático a `Tag` para categorías nuevas creadas en Supabase.
  - `Recetas/src/features/recipes/components/RecipeFilters.jsx` y `Recetas/src/features/recipes/components/RecipeGrid.jsx`: separación de estados (`selectedCountries`, `selectedTipos`, `selectedEstilos`), intersección estricta `AND` entre grupos, conteos facetados dinámicos y alineación superior del sidebar desktop (`md:top-[5.5rem]`) respecto a la navbar.
  - `Recetas/src/features/recipes/components/RecipeToolbar.jsx` y `FireContainer.jsx`: cabecera limpia en `/recipes` (manteniendo `<h1 class="sr-only">` por SEO/accesibilidad), barra móvil armonizada con botones cuadrados `44×44px` y contraste reforzado para llamas inactivas de dificultad.
- **Base de datos (Supabase):** normalización SQL aplicada directamente sobre `core_pais`, `core_tipoplato`, `core_receta` y `core_ingrediente`, permitiendo eliminar el parche temporal `recipeTextNormalizer.js`.

---

## 4. Correcciones E2E, Accesibilidad WCAG, Rendimiento y Limpieza

- **HTML semántico y rutas:** añadido `<!doctype html>` en las 25 páginas `.astro` y creada `Recetas/src/pages/auth/login.astro` para evitar `404` en enlaces directos de acceso.
- **UI, Mapas y Contenido:**
  - Home (`HeroSection`, `ValuePropsSection`, `GallerySection`, `CalculatorPreviewSection`, `CommunitySection`) y `CookieConsent.jsx` corregidos para respetar el modo claro.
  - `ChileMap.jsx` migrado a OpenStreetMap interactivo; deduplicación de comunas en `LocaleCard.tsx`, `SellerCatalogView.tsx` y `SellerLocationMap.tsx`.
  - Restaurado `/blog/pirque-maipo` en `Recetas/src/content/blog/pirque-maipo.md` con `VideoEmbed.astro` (reemplazando `pirque-maipo.mdx`).
  - Corregido `z-index` en `CopilotChat.jsx`, fallback de portapapeles en `RecipeDetail.jsx`, clones accesibles (`aria-hidden`) e imágenes en `AffiliateCarousel.jsx`, y campana accesible en `404.astro`.
- **Rendimiento y limpieza:**
  - `Recetas/public/images/Sitio.webp` optimizada a `156 KB` WebP (`< 400 KB`).
  - Desinstaladas dependencias obsoletas de HeroUI v2 (`@heroui/system`, `@heroui/theme`, `@heroui/toast`) y eliminada la entrada `'@heroui/toast'` de `vite.optimizeDeps.include` en `Recetas/astro.config.mjs`.

---

## 5. Suite QA Reutilizable y Resultados de Verificación

Desde `ChileBiteFront/Recetas` se pueden re-ejecutar todas las pruebas en cualquier momento:

```bash
npm run test:unit      # Pruebas unitarias (Copilot, Dashboard KPI, Rate Limiting)
npm run check          # Verificación estática Astro + TypeScript
npm run test:security  # Pruebas API de seguridad + ESLint Security SAST + npm audit
npm run test:e2e       # Playwright Chrome (desktop 1440x900 + móvil 390x844)
npm run test:a11y      # Auditoría WCAG 2.1 A/AA con axe-core (9 rutas)
npm run test:load      # Concurrencia, Autocannon y k6
npm run test:perf      # Lighthouse Core Web Vitals y presupuestos de assets
npm run test:all       # Orquestador maestro (tests/run-all.mjs)
```

### Resultados verificados antes de esta entrega
- `npm run test:unit`: **30/30** pruebas aprobadas.
- `npm run check`: **0 errores** (`164` archivos).
- `npm run test:security`: **PASSED**.
- `npm run test:e2e`: **61/61** pruebas aprobadas en Chrome desktop y móvil (incluyendo flujo multiselección `Aderezos untables` + `Sin Gluten` con conteo facetado `1` y botón `Limpiar filtros`).
- `npm run test:a11y`: **9/9** rutas aprobadas sin violaciones WCAG 2.1 A/AA.
- `npm run build`: compilación de producción exitosa (`exit code 0`).

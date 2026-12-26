# Documentación Técnica: Transición Circular de Tema con View Transitions API

- **Tipo de Actualización:** `feat(theme, ui)` / Feature (Experiencia de Usuario, Animación y Estabilidad Visual)
- **Fecha:** 2026-12-25
- **Módulos Afectados:** Sistema Global de Estilos, Navegación (`Navbar`), Ajustes de Apariencia (`AppearanceSection`) y Suite de Pruebas Unitarias
- **Tecnologías:** View Transitions API, Web Animations API (WAAPI), React 19 (`flushSync`), TailwindCSS v4, HeroUI v3

---

## 1. Resumen y Justificación

Anteriormente, al alternar entre modo claro (`:root`) y modo oscuro (`html.dark`) en **ChileBiteFront**, la mutación directa de la clase `.dark` sobre `<html>` provocaba que distintos componentes cambiaran de color a velocidades dispares (`transition-colors duration-200`, `transition-all duration-300` o cambio instantáneo), generando parpadeos y estados intermedios inconsistentes. Asimismo, el switch de `AppearanceSection.jsx` inicializaba su estado únicamente desde `localStorage`, pudiendo quedar desincronizado respecto a la preferencia del sistema (`prefers-color-scheme: dark`) o a cambios disparados desde el `Navbar`.

Con esta actualización se implementó una **transición circular (`Circular Clip-Path Reveal`)** basada en la **View Transitions API** nativa del navegador:
1. El navegador toma una captura estática (*snapshot*) del tema actual.
2. Se bloquean temporalmente todas las transiciones CSS individuales para aplicar la nueva paleta en un único frame sincronizado.
3. La capa nueva (`::view-transition-new(root)`) se expande siempre en círculo desde las coordenadas exactas `(x, y)` del botón que desencadenó el evento hasta cubrir la esquina más lejana de la pantalla.

---

## 2. Arquitectura y Flujo de Ejecución

```mermaid
sequenceDiagram
    participant U as Usuario (Clic / Touch / Teclado)
    participant B as Botón de Tema (Navbar / Ajustes)
    participant T as themeTransition.js
    participant D as DOM (html[data-theme-transitioning])
    participant V as View Transitions + WAAPI

    U->>B: Activa cambio de tema
    B->>T: toggleThemeWithTransition(event, { flush: flushSync })
    T->>T: resolveTransitionOrigin() + computeMaxRadius()
    T->>D: setAttribute("data-theme-transitioning", "true")
    Note over D: Activa view-transition-name: root y transition: none !important
    T->>V: document.startViewTransition(() => flushSync(applyTheme))
    V-->>T: transition.ready
    T->>V: root.animate(clipPath: circle(0px) -> circle(maxRadius), 500ms, ease-in-out)
    V-->>T: transition.finished
    T->>D: removeAttribute("data-theme-transitioning")
    Note over D: Restaura transiciones normales y compatibilidad con HeroUI Toasts
```

---

## 3. Componentes y Archivos Clave

### 3.1. Utilidad Central: `Recetas/src/shared/utils/themeTransition.js`

Centraliza la lectura, suscripción y conmutación animada del tema:

- **`resolveTransitionOrigin(eventOrElement, viewport)`**:
  - Obtiene el centro geométrico (`rect.left + rect.width / 2`, `rect.top + rect.height / 2`) del botón disparador (`currentTarget`), garantizando que la expansión nazca concéntrica al botón incluso cuando se activa mediante teclado (`Enter` o `Space`, donde `clientX` y `clientY` son `0`).
  - Incluye fallback a coordenadas de puntero (`clientX`, `clientY`) o al centro del viewport.
- **`computeMaxRadius(x, y, viewportWidth, viewportHeight)`**:
  - Calcula `Math.hypot(Math.max(x, width - x), Math.max(y, height - y))` para cubrir el `100%` de cualquier pantalla (escritorio panorámico, tablet o móvil).
- **`subscribeToThemeChange(onChange)`**:
  - Sincroniza reactivamente cualquier componente suscrito mediante `MutationObserver` sobre el atributo `class` de `document.documentElement`.
- **`toggleThemeWithTransition(eventOrElement, options)`**:
  - Ejecuta `flushSync` dentro del callback de `document.startViewTransition` para que el árbol de React y la clase `html.dark` se actualicen en el mismo snapshot.
  - Controla colisiones por clics rápidos consecutivos con un contador de generación (`activeTransitionId`), evitando rechazos no manejados (`AbortError`) o limpieza prematura del atributo transitorio.
  - Respeta `prefers-reduced-motion: reduce` y navegadores sin `startViewTransition`, aplicando igualmente el bloqueo de 2 frames de transiciones CSS para evitar parpadeos.

### 3.2. Reglas Globales y Compatibilidad con HeroUI v3 (`Recetas/src/styles/global.css`)

`@heroui/styles` define `:root { view-transition-name: none; }` en `@layer base` para aislar las View Transitions de sus notificaciones `<Toast />`. Para convivir sin romper los Toasts:

- `html[data-theme-transitioning]` restaura `view-transition-name: root` **únicamente** mientras dura la transición de tema y vuelve a `none` apenas concluye `transition.finished`.
- `html[data-theme-transitioning] *` aplica `transition: none !important` durante el cambio para que ningún componente arrastre transiciones de color desfasadas dentro del círculo revelado.
- `::view-transition-old(root)` y `::view-transition-new(root)` desactivan el crossfade por defecto (`animation: none`) y el modo aditivo (`mix-blend-mode: normal`), asignando `z-index: 9999` a la nueva vista para un corte circular limpio.

### 3.3. Puntos de Integración UI

1. **`Recetas/src/shared/layout/Navbar.jsx`**:
   - **Popover de escritorio:** botón `Alternar modo oscuro` conectado a `toggleThemeWithTransition` con micro-interacción táctil `active:scale-95`.
   - **Menú móvil:** botón `Alternar modo oscuro` ajustado a área táctil accesible de `44×44px` (`min-w-11 min-h-11`) y conectado al mismo motor circular.
2. **`Recetas/src/features/settings/components/sections/AppearanceSection.jsx`**:
   - Switch accesible (`role="switch"`, `aria-checked`, `aria-label="Alternar modo oscuro"`) sincronizado bidireccionalmente con `html.dark` mediante `subscribeToThemeChange` y conectado a `toggleThemeWithTransition`.

---

## 4. Cobertura de Pruebas y Verificación

- **Pruebas unitarias (`Recetas/tests/themeTransition.test.mjs`):**
  - Verificación de cálculo de centro geométrico desde `currentTarget` (incluyendo eventos de teclado con `clientX = 0, clientY = 0`), fallback a coordenadas de puntero/viewport y radio hipotenusa hasta la esquina más lejana (`33/33` pruebas aprobadas con `npm test`).
- **Compilación de producción (`npm run build`):**
  - Build SSR + prerender estático con `@astrojs/vercel` completado con código `0`.
- **Verificación visual en navegador real (Playwright MCP):**
  - Confirmado el arco circular `clip-path` en `::view-transition-new(root)` expandiéndose desde el botón tanto de Claro → Oscuro como de Oscuro → Claro en escritorio (`1440×900`), tablet (`768×1024`) y móvil (`390×844` y `320×640`, sin overflow horizontal).
  - Verificada la degradación sin movimiento espacial bajo `prefers-reduced-motion: reduce` y `0` errores en consola.

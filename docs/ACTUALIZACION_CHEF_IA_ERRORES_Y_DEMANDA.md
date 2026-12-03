# 📖 Documentación Técnica: Estabilidad, Errores Controlados y Seguimiento de Demanda en Chef IA
## ChileBiteFront — Endurecimiento de Chat IA, Gemini 3.5 Flash con Esquema Estricto y Panel Admin

**Módulos Afectados:**
- `Recetas/src/shared/utils/copilotHelpers.js`
- `Recetas/src/shared/utils/geminiClient.js`
- `Recetas/src/pages/api/copilot.js`
- `Recetas/src/pages/api/admin/autocomplete-ingredient.js`
- `Recetas/src/features/macros/CopilotChat.jsx`
- `Recetas/src/features/macros/MacroCalculator.jsx`
- `Recetas/src/features/admin/components/IngredientManager.jsx`
- `Recetas/tests/copilot.test.mjs`
- `supabase_ingredient_requests_migration.sql`

**Fecha:** Diciembre 2026

---

## 1. Problema Resuelto

1. **Errores técnicos crudos en el chat:** El modelo `gemini-flash-latest` (`gemini-3.8-flash` sin `response_schema`) tardaba entre 17s y 39s por intento y devolvía JSON corrupto (ej. `Expected ',' or ']' after array element in JSON at position 3234`), exponiendo `err.message` directamente al usuario.
2. **Descuento injusto de cuota:** Existía el riesgo de que fallos o respuestas sin receta útil afectaran la percepción de consumo del límite mensual del usuario.
3. **Pérdida silenciosa de ingredientes faltantes:** Al pedir un alimento inexistente en `core_ingrediente` o al cargar una receta al plato, se omitían ingredientes sin informar al usuario ni registrar la demanda para administración.
4. **Sobrescritura y unidades inconsistentes:** Al presionar *"Usar esta receta →"* se limpiaba el plato actual antes de validar si la receta podía cargarse, y no se contrastaban las unidades sugeridas con `unitRules.js`.

---

## 2. Arquitectura y Flujo Implementado

```mermaid
flowchart TD
    U[Usuario envía consulta en CopilotChat.jsx] --> T[fetch /api/copilot con timeout 25s]
    T --> C{¿Catálogo core_ingrediente en caché?}
    C -- No --> DB[(Consultar Supabase + cache 5 min)]
    C -- Sí --> G[callGeminiStructured]
    DB --> G
    G --> M1[Intento 1: gemini-3.5-flash thinkingBudget=0 + response_schema]
    M1 -- Fallo / Timeout / JSON inválido --> M2[Intento 2: gemini-flash-lite-latest]
    M2 -- Fallo --> M3[Intento 3: gemini-3.5-flash-lite]
    M3 -- Fallo definitivo --> ERR[Error controlado 502/504 + botón Reintentar]
    M1 -- OK --> V{¿Ingredientes existen en catálogo?}
    V -- Todos ausentes / Aviso faltante --> LOG[Registrar demanda en ingredient_requests]
    LOG --> AVISO[Mostrar aviso amigable sin descontar ai_usage_log]
    V -- Receta válida --> QUOTA[Registrar 1 uso en ai_usage_log y responder 200]
```

### 2.1 Cliente Compartido de IA ([geminiClient.js](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/shared/utils/geminiClient.js))
- Unifica las llamadas estructuradas de `copilot.js` y `autocomplete-ingredient.js`.
- Aplica `AbortSignal.timeout(15000)` por intento, `response_schema` estricto y fallback automático entre modelos Flash rápidos.

### 2.2 Lista Blanca Estricta y Emparejamiento ([copilotHelpers.js](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/shared/utils/copilotHelpers.js))
- `sanitizeCopilotErrorMessage` utiliza una **lista blanca estricta** (`COPILOT_MESSAGES`, avisos `"Lo lamento, ... no tenemos ..."` y mensajes de cuota mensual): cualquier error técnico desconocido o mensaje HTTP no controlado se transforma automáticamente en un mensaje amigable.
- `findBestIngredientMatch` normaliza tildes y formas singulares/plurales en español por palabra completa, evitando sustituciones erróneas (como `"sal"` $\rightarrow$ `"Salmón"` o `"papa"` $\rightarrow$ `"Papaya"`).

### 2.3 Protección de Cuota y Experiencia en Chat ([CopilotChat.jsx](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/features/macros/CopilotChat.jsx) y [MacroCalculator.jsx](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/features/macros/MacroCalculator.jsx))
- En backend (`copilot.js`), errores HTTP, timeouts (`504`), bloqueos de seguridad y avisos de ingrediente ausente (`isNoResultNotice`) devuelven `usage: currentUsage` sin insertar en `ai_usage_log`.
- En frontend:
  - Burbujas con error recuperable incluyen botón **Reintentar** para reenviar la consulta fallida sin duplicar turnos.
  - `FormattedChatText` renderiza Markdown básico (`**negritas**`, `*cursivas*`, `` `código` ``, encabezados y listas) usando nodos React seguros.
  - Al cargar una receta en un plato que ya tiene ingredientes (`currentItemsCount > 0`), el usuario puede elegir **Reemplazar plato**, **Agregar al plato** o **Cancelar**, y las unidades pasan por `getAvailableUnitsForIngredient` de `unitRules.js`.

### 2.4 Telemetría de Ingredientes Faltantes ([supabase_ingredient_requests_migration.sql](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/supabase_ingredient_requests_migration.sql) e [IngredientManager.jsx](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/src/features/admin/components/IngredientManager.jsx))
- La tabla `public.ingredient_requests` (con `GRANT SELECT, INSERT, UPDATE TO authenticated` y RLS) acumula las solicitudes únicas por `nombre_normalizado`.
- El panel `/admin/ingredient-manager` muestra permanentemente la sección **"Ingredientes solicitados en Chef IA"** con botón **Actualizar**, acción **Crear con IA** (que abre el modal y autocompleta macros) y actualización automática a `'agregado'` cuando el administrador guarda el ingrediente.

---

## 3. Verificación y Pruebas

- **Suite automatizada (`npm test` en `Recetas/`):** `18/18` pruebas aprobadas en [copilot.test.mjs](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/Recetas/tests/copilot.test.mjs) (con mocks de `fetch` para Gemini y Supabase).
- **Compilación (`npm run build`):** `astro build` completado con código `0`.
- **Migración requerida en Supabase:** ejecutar [supabase_ingredient_requests_migration.sql](file:///c:/Users/chrys/Documents/Github/ChileBite/ChileBiteFront/supabase_ingredient_requests_migration.sql) en el SQL Editor para habilitar la persistencia en `public.ingredient_requests` (el chat degrada sin errores si aún no se ejecuta).

# Suite Reutilizable de QA, Seguridad, Carga y Rendimiento — ChileBiteFront

Esta suite permite re-ejecutar con un solo comando todas las pruebas automatizadas sobre **ChileBiteFront (`Recetas`)** en local (o contra staging usando `BASE_URL`).

## Comandos Rápidos (desde `ChileBiteFront/Recetas`)

| Comando | Qué prueba |
|---|---|
| `npm run test:all` | Ejecuta **todas** las suites en orden y genera `test-results/summary-report.md`. |
| `npm run test:unit` | Pruebas unitarias y mocks de Copilot/Analytics (`node --test tests/*.test.mjs`). |
| `npm run check` | Verificación estática de tipos Astro + TypeScript (`astro check`). |
| `npm run test:e2e` | Pruebas E2E de rutas, botones, consola, red y responsive en Chrome Desktop y Móvil. |
| `npm run test:e2e:headed` | Igual que `test:e2e`, pero **abriendo Chrome visible** para verlo en directo. |
| `npm run test:a11y` | Auditoría WCAG 2.1 A/AA con **axe-core** en rutas públicas. |
| `npm run test:security` | SQLi/XSS/Auth Bypass, cabeceras HTTP, SAST (`eslint-plugin-security`) y `npm audit`. |
| `npm run test:load` | Concurrencia HTTP, Race Condition TOCTOU (mocked), **Autocannon** y **Grafana k6**. |
| `npm run test:perf` | **Lighthouse** (Performance, A11y, Best Practices, SEO) y revisión de tamaños en `dist/`. |

## Opciones Útiles

- **Ejecutar solo algunas suites con el runner maestro:**
  ```powershell
  node tests/run-all.mjs --only=unit,security,e2e
  node tests/run-all.mjs --skip=perf,load
  ```
- **Apuntar a una URL de staging (en lugar de levantar `localhost:4321`):**
  ```powershell
  $env:BASE_URL="https://staging.tu-dominio.cl"
  npm run test:e2e
  ```
- **Ejecutar Grafana k6 en modo carga pesada:**
  ```powershell
  $env:K6_MODE="heavy"
  npm run test:load
  ```

> **Advertencia de seguridad:** Las pruebas de carga/estrés (`test:load`) y seguridad (`test:security`) están diseñadas para atacar únicamente endpoints locales seguros sin enviar escrituras masivas a Supabase, Gemini ni Webpay. No ejecutes perfiles `heavy` contra producción sin autorización.

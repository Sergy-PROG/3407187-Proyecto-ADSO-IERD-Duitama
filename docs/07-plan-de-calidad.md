# 07 · Plan de aseguramiento de calidad

**Criterio 10 de la lista de chequeo** («plan de aseguramiento de calidad con estándares, métricas y herramientas de análisis estático configuradas») · **Responsable sugerido:** Integrante 5

## 1. Objetivo y alcance
Asegurar que cada cambio al sistema cumpla estándares de código, pase las pruebas y no introduzca vulnerabilidades, mediante controles **automáticos** (CI) y **humanos** (revisión cruzada).

## 2. Estándares

| Área | Estándar | Cómo se hace cumplir |
|---|---|---|
| Código | ESLint (reglas recomendadas) en backend y frontend; `.editorconfig` (UTF-8, LF, 2 espacios) | `npm run lint` en CI: **0 errores** o el PR no se fusiona |
| Estructura | Backend por capas: `routes` → `controllers` → `services` → `config/utils`; reglas de negocio críticas en la **base de datos** (triggers, CHECK, llaves) | Revisión de PR |
| Nombres | Archivos y funciones en español claro del dominio; un controlador por módulo | Revisión de PR |
| Errores | Toda validación falla con un mensaje claro (400/403/404/409), **nunca un 500 por un dato del usuario**; los errores inesperados se registran | `utils/http.cjs`, `utils/dbErrors.cjs`; pruebas |
| Seguridad | Secretos solo en variables de entorno; contraseñas con bcrypt; rutas protegidas por rol; consultas **parametrizadas** (sin concatenar datos del usuario) | `.gitignore`, revisión de PR, pruebas de permisos |
| Git | Ramas `feature/*`, `fix/*`, `docs/*`; **Conventional Commits** (`feat(pagos): ...`); PR obligatorio con revisión de **otro** integrante | `.github/pull_request_template.md`, `CODEOWNERS` |
| Documentación | Todo cambio de comportamiento actualiza `docs/` | Casilla del PR |

## 3. Herramientas de análisis y control (configuradas en el repositorio)

| Herramienta | Qué controla | Configuración |
|---|---|---|
| **ESLint** | Errores y estilo del código (backend y frontend) | `backend/eslint.config.js`, `frontend/eslint.config.js` |
| **Jest** + Supertest | 144 pruebas automáticas contra una base real | `backend/package.json` |
| **Cobertura de Jest** | % de código ejercitado, con **umbrales que hacen fallar el CI** si bajan | `coverageThreshold`: sentencias 80, ramas 70, funciones 90, líneas 85 |
| **npm audit** | Vulnerabilidades en dependencias (job `seguridad` del CI) | `.github/workflows/ci.yml` |
| **GitHub Actions** | Ejecuta todo lo anterior + build del frontend + validación de Docker en cada push/PR | `.github/workflows/ci.yml` |
| **Vite build** | El frontend debe compilar; vigila el tamaño del paquete | `npm run build` |
| **CODEOWNERS / plantilla de PR** | Responsable por ruta y lista de verificación del PR | `.github/` |

## 4. Métricas y umbrales

| Métrica | Umbral de aceptación | Resultado actual | Cumple |
|---|---|---|:-:|
| Pruebas automáticas que pasan | 100 % | 144 / 144 | ✔ |
| Errores de lint (backend / frontend) | 0 | 0 / 0 | ✔ |
| Cobertura de líneas | ≥ 85 % | 89,4 % | ✔ |
| Cobertura de funciones | ≥ 90 % | 94,3 % | ✔ |
| Cobertura de sentencias | ≥ 80 % | 84,4 % | ✔ |
| Cobertura de ramas | ≥ 70 % | 74,8 % | ✔ |
| Vulnerabilidades altas/críticas en dependencias de **producción** | 0 | 0 | ✔ |
| Tamaño del paquete inicial del frontend | < 250 kB | 191 kB (63 kB comprimido) | ✔ |
| Defectos críticos abiertos al cierre | 0 | 0 | ✔ |
| Avisos de lint (frontend) | Tendencia a la baja | 9 (heredados) | ◐ |

## 5. Proceso de calidad

1. **Antes del PR:** el autor ejecuta lint, pruebas y build localmente.
2. **PR:** CI automático. Si falla, no se fusiona.
3. **Revisión cruzada:** la revisa un integrante **distinto** (lo pide `CODEOWNERS`); deja comentarios reales.
4. **Defectos:** *issue* con severidad y pasos; la corrección incluye una **prueba que lo habría detectado**.
5. **Cierre de entrega:** se ejecuta `08-informe-verificacion-calidad.md` con cifras nuevas.

## 6. Definición de «terminado» (DoD)
- Cumple su criterio de aceptación · pruebas nuevas o actualizadas · CI en verde · revisado por otro integrante · documentación actualizada · sin secretos en el código · el autor **puede explicarlo**.

## 7. Mejoras previstas
Pruebas E2E de la interfaz (Playwright), eliminar los 9 avisos de lint, análisis estático de seguridad (CodeQL), actualización mayor de las herramientas de desarrollo con vulnerabilidades moderadas.

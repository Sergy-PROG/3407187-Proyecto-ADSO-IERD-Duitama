# 06 · Plan de implantación

**Proyecto:** Escuela de Fútbol IERD Duitama · **Criterio 2 de la lista de chequeo** («plan de implantación documentado: secuencia, responsables y criterios de éxito»).

## 1. Objetivo
Poner el sistema en funcionamiento en un entorno accesible por los usuarios de la escuela, con datos iniciales, personas capacitadas y un plan de reversa si algo falla.

## 2. Estrategia
**Implantación por fases con piloto**: primero un grupo pequeño (un curso y sus acudientes) en modo de pagos **simulado o sandbox**; cuando funcione sin incidentes se abre a toda la escuela y, solo entonces, se evalúa activar cobros reales.

## 3. Secuencia, responsables y criterios de éxito

| # | Fase | Actividades | Responsable | Criterio de éxito (verificable) |
|---|---|---|---|---|
| 1 | **Preparación del servidor** | Contratar/definir servidor, dominio, firewall, Docker | Integrante 3 | `docker --version` y dominio apuntando al servidor |
| 2 | **Configuración** | Crear `.env.production` (claves, SMTP, dominio), definir el primer administrador | Integrante 3 + 1 | Archivo con permisos 600; secretos guardados aparte |
| 3 | **Despliegue** | `docker compose -f docker-compose.prod.yml up -d --build` | Integrante 3 | `/api/health` responde por HTTPS; 4 servicios en ejecución |
| 4 | **Datos iniciales** | Crear categorías, canchas, cursos, horarios, profesores y revisar los valores de pago | Integrante 5 | Catálogos cargados; el administrador los ve |
| 5 | **Correo** | Configurar SMTP (Mailtrap para pruebas, proveedor real para producción) | Integrante 1 | Correo de restablecimiento recibido |
| 6 | **Pagos** | Modo simulado/sandbox; probar un pago aprobado y uno rechazado | Integrante 3 | Casos CP-08, CP-09, CP-12 aprobados |
| 7 | **Respaldos** | Programar `backup.sh` diario y copia externa; **ensayo de restauración** | Integrante 2 | Respaldo verificado + restauración comparada |
| 8 | **Pruebas de aceptación** | Ejecutar los casos manuales (`02-plan-de-pruebas.md`) con datos de demostración | Todos (por módulo) | 100 % de CP aprobados o defectos documentados |
| 9 | **Capacitación** | Sesión de 1 h para la escuela por rol, con el manual de usuario | Integrante 4 | Asistentes ejecutan solos: registrar hijo, pagar, tomar asistencia |
| 10 | **Piloto** | Un curso real (≈15 familias) durante 1–2 semanas | Integrante 5 | Sin incidentes críticos; defectos registrados y priorizados |
| 11 | **Apertura general** | Comunicar a todos los acudientes; publicar noticia | Escuela + equipo | Registro de acudientes funcionando; soporte atendido |
| 12 | **Decisión de cobros reales** | Con aprobación de la escuela y cuenta Wompi verificada: llaves de producción y prueba en sandbox previa | Escuela + Integrante 3 | Pago real de bajo valor conciliado; devolución probada |

## 4. Cronograma sugerido (ajustar a la fecha real de entrega)

| Día | Hito |
|---|---|
| D-7 | Servidor + dominio + despliegue (fases 1–3) |
| D-6 | Datos iniciales, correo, pagos de prueba (4–6) |
| D-5 | Respaldos y ensayo de restauración (7) |
| D-4 | Pruebas de aceptación completas, capturas del manual (8) |
| D-3 | Corrección de defectos; revisión cruzada de documentos |
| D-2 | Ensayo general de la sustentación (cada integrante explica el sistema completo) |
| D-1 | Congelar versión (`main` etiquetada), respaldo, verificación de la URL pública |
| D | Sustentación |

## 5. Plan de reversa (si algo falla en producción)

1. Avisar a los usuarios (noticia) y, si es grave, detener el backend: `docker compose -f docker-compose.prod.yml stop backend`.
2. Volver a la versión anterior: `git checkout <etiqueta-anterior>` y reconstruir.
3. Si hubo cambio de base de datos: `scripts/restore.sh <respaldo previo al despliegue>`.
4. Verificar `/api/health` y los casos CP-04, CP-08, CP-14.
5. Documentar el incidente y la causa en un *issue*.

Regla: **siempre se hace un respaldo antes de desplegar**.

## 6. Riesgos de la implantación

| Riesgo | Prob. | Impacto | Mitigación |
|---|:-:|:-:|---|
| Wompi no aprueba el comercio a tiempo | Media | Alto | Sustentar y operar en modo simulado/sandbox; los cobros reales no son requisito de la lista de chequeo |
| Correo no configurado o que cae en spam | Media | Medio | Mailtrap para la demostración; dominio y SPF/DKIM del proveedor en producción |
| Pérdida de datos | Baja | Alto | Respaldo diario + copia externa + ensayo de restauración |
| Resistencia de los usuarios / dudas de uso | Media | Medio | Capacitación, manual con capturas, piloto |
| Un integrante no puede explicar el sistema completo | Media | Alto | Rotación de explicaciones y guía de sustentación (`10-plan-de-equipo-y-git.md`) |
| Servidor caído | Baja | Alto | `restart: always`, `/api/health`, plan de reversa |

## 7. Criterios de aceptación de la implantación (todos deben cumplirse)

- [ ] URL pública con HTTPS funcionando y evidencia anexa.
- [ ] 144 pruebas automáticas en verde en CI sobre la versión desplegada.
- [ ] Casos manuales críticos (CP-01, 04, 05, 08, 09, 13, 14, 23) aprobados.
- [ ] Respaldo diario programado y **una restauración ensayada**.
- [ ] Correo de restablecimiento recibido en una bandeja real.
- [ ] Capacitación realizada y manual entregado con capturas.
- [ ] Cada integrante puede explicar el sistema completo.

# Decisiones técnicas

## 2026-03-11 - Insumos de catálogo y logo
- **Decisión:** Usar los archivos provistos en `documentos/` como insumos oficiales y copiarlos a `docs/insumos/` con los nombres requeridos (`catalogo_comercial_amaristo_actualizado2.xlsx`, `logo_amaristo_circular.png`).
- **Motivo:** Los archivos con nombres exactos no estaban presentes; el usuario confirmó explícitamente su uso.
- **Impacto:** El prototipo usa el logo provisto y el catálogo demo provisto.

## 2026-03-11 - Formato real del catálogo
- **Decisión:** Adaptar el importador al formato real del Excel provisto (15 hojas: `LEEME`, 12 categorías, `REVISION`, `CONTROL`; 1 fila de encabezado; 13 columnas; 450 filas de producto).
- **Motivo:** La especificación describía un formato distinto (12 hojas, 3 filas de encabezado, 2 columnas). El usuario confirmó adaptar la lectura manteniendo reglas de negocio.
- **Impacto:** Se ignoran hojas no-categoría; se procesan y reportan las 450 filas en `docs/revision-catalogo.csv`; no se inventan datos.

## 2026-03-11 - Moneda
- **Decisión:** Almacenar importes en céntimos enteros (`number` entero) y centralizar conversiones y redondeo en `packages/domain/src/value-objects/money.ts`.
- **Motivo:** Evitar errores de punto flotante y cumplir la regla de precisión monetaria.
- **Impacto:** Todos los cálculos de precios, IGV, descuentos y márgenes usan céntimos.

## 2026-03-11 - Roles simulados
- **Decisión:** Implementar selector de rol en cabecera con persistencia local (solo UI), sin autenticación.
- **Motivo:** Cumplir la especificación de Fase 1.
- **Impacto:** La UI muestra/oculta acciones y datos sensibles según rol; no es seguridad real.

## 2026-12-22 - Estructura del proyecto
- **Decisión:** Monorepo pnpm con un solo frontend (`apps/web`) y un paquete de dominio puro (`packages/domain`); no hay segundo proyecto ni `apps/api`.
- **Motivo:** Evitar duplicidad y mantener la dirección de dependencias Pantalla → Hook → Repositorio → Dexie.
- **Impacto:** Las rutas de `src/app/App.tsx` apuntan directamente a los módulos reales en `src/features/*`.

## 2026-12-22 - Modelo de inventario y stock
- **Decisión:** Separar `Product` de `Sku` y calcular el stock desde `Movement` (kardex) en lugar de almacenar un campo editable de stock; consumir lotes por FEFO.
- **Motivo:** Garantizar que kardex, stock y valorización cuadren siempre, incluida la anulación de ventas.
- **Impacto:** Toda entrada, venta, merma o anulación genera movimientos y ajusta lotes dentro de una transacción Dexie.

## 2026-12-22 - Navegación lateral
- **Decisión:** Reemplazar la navbar horizontal por una sidebar vertical fija (250 px, contraíble a 72 px, drawer en móvil) con configuración centralizada en `apps/web/src/app/navigation/navigation.ts` e iconos Lucide.
- **Motivo:** Reestructuración solicitada sin modificar rutas, módulos, reglas ni persistencia.
- **Impacto:** `Sidebar` filtra enlaces según `ROLE_PERMISSIONS`; `AppHeader` queda independiente con breadcrumb, título, aviso demo y selector de rol.

## 2026-12-22 - Datos demo deterministas
- **Decisión:** Generar el conjunto demo con semilla fija (`mulberry32`) a partir del catálogo procesado: 60 clientes, 12 meses de ventas con pico en julio/diciembre, cotizaciones en todos los estados, mermas de todos los motivos, lotes por vencer y SKU en alerta.
- **Motivo:** Permitir reproducible la demostración y el botón `Restaurar datos de demostración` sin backend.
- **Impacto:** La base local `amaristo-crm` se siembra una sola vez al arrancar si no existe configuración guardada.

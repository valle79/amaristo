# Comercial Amaristo CRM (Fase 1)

Prototipo frontend funcional con datos de demostración y persistencia local (IndexedDB/Dexie). Sin backend, autenticator real ni integraciones externas.

## Requisitos
- Node.js 20+
- pnpm 10+

## Instalación

```bash
pnpm install
```

## Comandos
- `pnpm dev` — ejecuta la web en `http://localhost:5173`
- `pnpm build` — compila dominio y web
- `pnpm lint` — verificación TypeScript
- `pnpm test` — pruebas unitarias del dominio
- `pnpm test:e2e` — pruebas Playwright
- `pnpm seed:catalogo` — procesa el Excel real, genera `apps/web/src/data/seed/catalogo.json` y `docs/revision-catalogo.csv`

## Arquitectura
- `apps/web`: React + Vite + CSS Modules (presentación).
- `apps/web/src/features`: pantallas por módulo.
- `apps/web/src/data`: Dexie, repositorios, acciones de aplicación, hooks TanStack Query y semilla demo determinista.
- `packages/domain`: entidades, reglas puras, esquemas Zod, contratos de repositorio y servicios.
- Dirección de dependencias: Pantalla → Hook → Repositorio (interfaz) → Dexie; los componentes no acceden a Dexie directamente.

## Estado
Fase 1 completa a nivel de prototipo: cabecera con logo original, selector de rol simulado, aviso `Prototipo · datos de demostración`, módulos funcionales de Parte del día, Clientes, Inventario, Cotizador, Ventas y Configuración, stock calculado desde kardex, alertas FEFO/vencimiento y restauración de datos demo.

## Demostración (5 min)
1. Abrir `pnpm dev` y rotar el selector `Rol (simulado)` para ver permisos y ocultamiento de costos/márgenes.
2. En **Clientes**, abrir una ficha, registrar una interacción y pulsar **Cotizar**.
3. En **Cotizador**, crear una cotización, revisar descuentos por volumen/fidelidad y margen, enviarla, aprobarla (si requiere) y **Convertir a venta**.
4. En **Inventario**, revisar **Alertas**, **Kardex** y **Lotes**, y registrar una entrada o merma.
5. En **Parte del día**, revisar KPIs y gráficos; en **Configuración**, guardar reglas o **Restaurar datos de demostración**.

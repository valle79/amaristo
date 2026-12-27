import { describe, expect, it } from 'vitest';
import { defaultConfig, generateOperationalTasks, applyTaskState, defaultTaskStateStore, upsertTaskState, type Client, type Lot, type Movement, type Product, type Quote, type Sale, type Sku } from '../src/index';

const now = '2026-12-26T12:00:00.000Z';

const product: Product = {
  id: 'p1', name: 'Agua sin gas 300 ml', brand: 'Amaristo', category: 'Bebidas', active: true, createdAt: now, updatedAt: now,
};
const sku: Sku = {
  id: 's1', productId: 'p1', code: 'AGU-300', presentation: 'Botella 300 ml', minStock: 12, optimalStock: 60,
  unitsPerPack: 12, variant: 'Original', priceCents: 300, averageCostCents: 150, active: true, createdAt: now, updatedAt: now,
};
const lot: Lot = { id: 'l1', skuId: 's1', code: 'L-1', quantity: 5, expiresAt: '2026-12-28T00:00:00Z', createdAt: now };
const movements: Movement[] = [
  { id: 'm1', date: now, skuId: 's1', lotId: 'l1', type: 'Apertura de inventario', quantity: 5, unitCostCents: 150, reason: 'Conteo', document: 'AP-1', user: 'Admin' },
];
const client: Client = {
  id: 'c1', reasonName: 'Comercial Los Andes SAC', tradeName: 'Comercial Los Andes', documentType: 'RUC', documentNumber: '20123456789',
  type: 'Bodega', contactName: 'Juan', phone: '987654321', district: 'Lima', seller: 'Williams', contactConsent: true,
  preferredChannel: 'WhatsApp', channels: [], stage: 'En riesgo', loyaltyLevel: 'Corona Bronce', active: true,
  createdAt: '2025-01-01T00:00:00Z', updatedAt: now, lastContactAt: '2026-10-01T00:00:00Z',
};
const quote: Quote = {
  id: 'q1', number: 'COT-00125', clientId: 'c1', clientName: 'Comercial Los Andes', clientLoyaltyLevel: 'Corona Bronce',
  status: 'Enviada', issuedAt: '2026-12-20T00:00:00Z', validUntil: '2026-12-27T00:00:00Z', seller: 'Williams', sellerRole: 'Vendedor',
  lines: [], appliedRules: { volumeRate: 0, loyaltyRate: 0, manualRate: 0 },
  totals: { subtotalCents: 0, discountCents: 0, totalCents: 0, baseCents: 0, igvCents: 0, costCents: 0, marginRate: 0 },
  requiresAdminApproval: false, createdAt: '2026-12-20T00:00:00Z', updatedAt: '2026-12-20T00:00:00Z',
};

describe('motor de tareas operativas', () => {
  const base = { now, role: 'Administrador' as const, config: defaultConfig(), products: [product], skus: [sku], lots: [lot], movements, clients: [client], quotes: [quote], sales: [] as Sale[] };

  it('detecta stock bajo mínimo, lote por vencer, cliente en riesgo y cotización por vencer', () => {
    const tasks = generateOperationalTasks(base);
    const fps = tasks.map((t) => t.fingerprint);
    expect(fps).toContain('inv_low_s1');
    expect(fps).toContain('lot_expiring_l1');
    expect(fps).toContain('cli_risk_c1');
    expect(fps).toContain('quote_expiring_q1');
    expect(tasks.find((t) => t.fingerprint === 'inv_low_s1')?.priority).toBe('URGENTE');
    expect(tasks.every((t) => t.status === 'pending')).toBe(true);
  });

  it('detecta stock agotado como CRITICA', () => {
    const tasks = generateOperationalTasks({ ...base, movements: [] });
    const t = tasks.find((x) => x.fingerprint === 'inv_zero_s1');
    expect(t?.priority).toBe('CRITICA');
    expect(t?.description).toContain('Stock mínimo: 12');
  });

  it('no genera tareas duplicadas', () => {
    const tasks = generateOperationalTasks(base);
    expect(new Set(tasks.map((t) => t.fingerprint)).size).toBe(tasks.length);
  });

  it('respeta permisos por rol y módulos desactivados', () => {
    const almacen = generateOperationalTasks({ ...base, role: 'Almacén' });
    expect(almacen.every((t) => t.module === 'inventario' || t.module === 'compras')).toBe(true);
    const onlyInv = generateOperationalTasks({ ...base, prefs: { modules: { inventario: true, clientes: false, cotizaciones: false, ventas: false, compras: false } } });
    expect(onlyInv.every((t) => t.module === 'inventario')).toBe(true);
  });

  it('mantiene estado completado y pospuesto sin perder el historial', () => {
    const generated = generateOperationalTasks(base);
    let store = defaultTaskStateStore();
    const target = generated[0];
    store = upsertTaskState(store, target.fingerprint, { status: 'completed', completedAt: now, completedBy: 'Administrador' }, now);
    const applied = applyTaskState(generated, store, now);
    expect(applied.find((t) => t.fingerprint === target.fingerprint)?.status).toBe('completed');
    expect(applied.find((t) => t.fingerprint === target.fingerprint)?.completedBy).toBe('Administrador');
    expect(applied.length).toBe(generated.length);
  });
});



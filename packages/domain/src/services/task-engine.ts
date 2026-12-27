import type { Client } from '../entities/client';
import type { Lot, Movement, Product, Sku } from '../entities/inventory';
import type { Quote } from '../entities/quote';
import type { Sale } from '../entities/sale';
import type { OperationalTask, TaskModule, TaskPriority } from '../entities/task';
import type { Config } from '../rules/config';
import { stockFromMovements, calculateReorderPoint } from '../rules/inventory';
import { DEFAULT_NOTIFICATION_PREFERENCES, priorityWeight, sortTasks, taskRuleConfig, type NotificationPreferences } from '../rules/tasks';
import { canAccessModule, type ModuleKey } from '../rules/commercial';
import type { Role } from '../entities/client';

export interface TaskEngineInput {
  now: string;
  role: Role;
  config: Config;
  prefs?: Partial<NotificationPreferences>;
  products: Product[];
  skus: Sku[];
  lots: Lot[];
  movements: Movement[];
  clients: Client[];
  quotes: Quote[];
  sales: Sale[];
}

function makeTask(base: Omit<OperationalTask, 'id' | 'createdAt' | 'updatedAt' | 'detectedAt' | 'status'> & { id?: string }, now: string): OperationalTask {
  return {
    id: base.id ?? `task_${base.fingerprint}`,
    createdAt: now,
    updatedAt: now,
    detectedAt: now,
    status: 'pending',
    ...base,
  };
}

function daysSince(iso: string, now: string): number {
  return Math.max(0, Math.floor((new Date(now).getTime() - new Date(iso).getTime()) / 86400000));
}

function addDays(iso: string, days: number): string {
  const d = new Date(iso);
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

function moduleAllowed(prefs: NotificationPreferences, module: TaskModule): boolean {
  return prefs.modules[module] !== false;
}

function roleCanSee(role: Role, module: TaskModule): boolean {
  const map: Record<TaskModule, ModuleKey> = {
    inventario: 'inventory',
    clientes: 'clients',
    cotizaciones: 'quote',
    ventas: 'sales',
    compras: 'inventory',
  };
  return canAccessModule(role, map[module]);
}

export function generateOperationalTasks(input: TaskEngineInput): OperationalTask[] {
  const prefs = { ...DEFAULT_NOTIFICATION_PREFERENCES, ...(input.prefs ?? {}), modules: { ...DEFAULT_NOTIFICATION_PREFERENCES.modules, ...(input.prefs?.modules ?? {}) } };
  const rules = taskRuleConfig(input.config, prefs);
  const { now, role } = input;
  const tasks: OperationalTask[] = [];
  const productById = new Map(input.products.map((p) => [p.id, p]));
  const skuById = new Map(input.skus.map((s) => [s.id, s]));

  const push = (t: Omit<OperationalTask, 'id' | 'createdAt' | 'updatedAt' | 'detectedAt' | 'status'>) => {
    if (!moduleAllowed(prefs, t.module)) return;
    if (!roleCanSee(role, t.module)) return;
    tasks.push(makeTask(t, now));
  };

  // INVENTARIO: stock agotado / bajo mínimo / reposición
  for (const sku of input.skus) {
    const product = productById.get(sku.productId);
    if (!product || !product.active || !sku.active) continue;
    const stock = stockFromMovements(input.movements, sku.id);
    const name = `${product.name}${sku.presentation ? ` ${sku.presentation}` : ''}${sku.variant ? ` / ${sku.variant}` : ''}`.trim();
    const base = { module: 'inventario' as const, entityType: 'sku', entityId: sku.id, entityLabel: name, route: '/inventario', actionLabel: 'Ver inventario' };
    if (stock === 0) {
      push({
        ...base,
        fingerprint: `inv_zero_${sku.id}`,
        type: 'stock_agotado',
        priority: 'CRITICA',
        title: `Stock agotado: ${name}`,
        description: `Stock actual: 0. Stock mínimo: ${sku.minStock}. El producto no tiene unidades disponibles para la venta.`,
        recommendedAction: 'Gestionar reposición o compra urgente del producto.',
        dueAt: now,
        metadata: { skuCode: sku.code, stock, minStock: sku.minStock },
      });
    } else if (stock <= sku.minStock) {
      push({
        ...base,
        fingerprint: `inv_low_${sku.id}`,
        type: 'stock_bajo_minimo',
        priority: 'URGENTE',
        title: `Stock bajo mínimo: ${name}`,
        description: `Stock actual: ${stock}. Stock mínimo: ${sku.minStock}. Se recomienda reponer antes del quiebre.`,
        recommendedAction: 'Planificar reposición y revisar proveedor/costo.',
        dueAt: now,
        metadata: { skuCode: sku.code, stock, minStock: sku.minStock },
      });
    } else {
      // reorder point (solo si hay consumo)
      const windowStart = addDays(now, -30);
      const units30d = input.sales
        .filter((s) => s.status === 'Confirmada' && s.soldAt >= windowStart)
        .flatMap((s) => s.lines)
        .filter((l) => l.skuId === sku.id)
        .reduce((a, l) => a + l.quantity, 0);
      const daily = units30d / 30;
      const reorderPoint = calculateReorderPoint(daily, input.config.replenishmentDays, input.config.safetyStockDays);
      if (reorderPoint > 0 && stock <= reorderPoint) {
        push({
          ...base,
          fingerprint: `inv_reorder_${sku.id}`,
          type: 'reposicion_sugerida',
          priority: 'IMPORTANTE',
          title: `Reponer pronto: ${name}`,
          description: `Stock actual: ${stock}. Punto de reposición: ${reorderPoint} (consumo 30 días: ${units30d}).`,
          recommendedAction: 'Generar orden de compra o reabastecer.',
          dueAt: addDays(now, input.config.replenishmentDays),
          metadata: { skuCode: sku.code, stock, reorderPoint, units30d },
        });
      }
    }
  }

  // LOTES por vencer / vencidos
  const expiryLimit = addDays(now, rules.expirySoonDays);
  for (const lot of input.lots) {
    if (!lot.expiresAt || lot.quantity <= 0) continue;
    const sku = skuById.get(lot.skuId);
    const product = sku ? productById.get(sku.productId) : undefined;
    const name = product ? `${product.name}${sku?.presentation ? ` ${sku.presentation}` : ''}` : lot.skuId;
    const base = { module: 'inventario' as const, entityType: 'lot', entityId: lot.id, entityLabel: name, route: '/inventario', actionLabel: 'Ver lotes' };
    if (lot.expiresAt < now) {
      push({
        ...base,
        fingerprint: `lot_expired_${lot.id}`,
        type: 'lote_vencido',
        priority: 'CRITICA',
        title: `Lote vencido: ${name}`,
        description: `Lote ${lot.code} venció el ${lot.expiresAt.slice(0, 10)} con ${lot.quantity} unidades.`,
        recommendedAction: 'Retirar/regularizar lote vencido. No vender.',
        dueAt: lot.expiresAt,
        metadata: { lotCode: lot.code, quantity: lot.quantity, expiresAt: lot.expiresAt },
      });
    } else if (lot.expiresAt <= expiryLimit) {
      push({
        ...base,
        fingerprint: `lot_expiring_${lot.id}`,
        type: 'lote_por_vencer',
        priority: 'URGENTE',
        title: `Lote por vencer: ${name}`,
        description: `Lote ${lot.code} vence el ${lot.expiresAt.slice(0, 10)} (${daysSince(now, lot.expiresAt) * -1} días) con ${lot.quantity} unidades.`,
        recommendedAction: 'Priorizar rotación/venta o plan de salida.',
        dueAt: lot.expiresAt,
        metadata: { lotCode: lot.code, quantity: lot.quantity, expiresAt: lot.expiresAt },
      });
    }
  }

  // CLIENTES: seguimiento por inactividad / en riesgo
  for (const client of input.clients) {
    if (!client.active) continue;
    const lastContact = client.lastContactAt ?? client.lastPurchaseAt ?? client.createdAt;
    const daysNoContact = daysSince(lastContact, now);
    const base = { module: 'clientes' as const, entityType: 'client', entityId: client.id, entityLabel: client.tradeName, route: '/clientes', actionLabel: 'Ver cliente' };
    if (client.stage === 'En riesgo') {
      push({
        ...base,
        fingerprint: `cli_risk_${client.id}`,
        type: 'cliente_en_riesgo',
        priority: 'URGENTE',
        title: `Cliente en riesgo: ${client.tradeName}`,
        description: `Sin compra/contacto reciente (${daysNoContact} días). Etapa actual: En riesgo.`,
        recommendedAction: 'Contactar con oferta o pedido habitual.',
        dueAt: now,
        metadata: { daysNoContact, stage: client.stage },
      });
    } else if (client.stage === 'Inactivo') {
      push({
        ...base,
        fingerprint: `cli_inactive_${client.id}`,
        type: 'cliente_inactivo',
        priority: 'IMPORTANTE',
        title: `Cliente inactivo: ${client.tradeName}`,
        description: `Cliente inactivo (${daysNoContact} días sin contacto/compra).`,
        recommendedAction: 'Campaña de recuperación o llamada de seguimiento.',
        dueAt: now,
        metadata: { daysNoContact, stage: client.stage },
      });
    } else if (daysNoContact >= rules.clientFollowUpDays) {
      push({
        ...base,
        fingerprint: `cli_followup_${client.id}_${Math.floor(daysNoContact / rules.clientFollowUpDays)}`,
        type: 'cliente_seguimiento',
        priority: 'INFORMATIVA',
        title: `Seguimiento comercial: ${client.tradeName}`,
        description: `Han pasado ${daysNoContact} días desde el último contacto/compra.`,
        recommendedAction: 'Realizar seguimiento comercial.',
        dueAt: addDays(lastContact, rules.clientFollowUpDays),
        metadata: { daysNoContact },
      });
    }
  }

  // COTIZACIONES: pendientes, por vencer, vencidas, aprobadas
  for (const quote of input.quotes) {
    const base = { module: 'cotizaciones' as const, entityType: 'quote', entityId: quote.id, entityLabel: quote.number, route: '/cotizador', actionLabel: 'Abrir cotización' };
    const validUntil = quote.validUntil;
    const ageDays = daysSince(quote.issuedAt, now);
    if (quote.status === 'Enviada' || quote.status === 'Borrador') {
      if (validUntil < now && quote.status === 'Enviada') {
        push({
          ...base,
          fingerprint: `quote_expired_${quote.id}`,
          type: 'cotizacion_vencida',
          priority: 'URGENTE',
          title: `Cotización vencida: ${quote.number}`,
          description: `Cliente: ${quote.clientName}. Venció el ${validUntil.slice(0, 10)}. Estado: ${quote.status}.`,
          recommendedAction: 'Contactar al cliente y renovar o cerrar la cotización.',
          dueAt: validUntil,
          metadata: { clientName: quote.clientName, status: quote.status },
        });
      } else if (validUntil >= now && validUntil <= addDays(now, 2) && quote.status === 'Enviada') {
        push({
          ...base,
          fingerprint: `quote_expiring_${quote.id}`,
          type: 'cotizacion_por_vencer',
          priority: 'IMPORTANTE',
          title: `Cotización por vencer: ${quote.number}`,
          description: `Cliente: ${quote.clientName}. Vence el ${validUntil.slice(0, 10)}.`,
          recommendedAction: 'Dar seguimiento antes del vencimiento.',
          dueAt: validUntil,
          metadata: { clientName: quote.clientName, status: quote.status },
        });
      } else if (ageDays >= rules.quoteFollowUpDays && quote.status === 'Enviada') {
        push({
          ...base,
          fingerprint: `quote_followup_${quote.id}`,
          type: 'cotizacion_pendiente',
          priority: 'IMPORTANTE',
          title: `Seguimiento cotización: ${quote.number}`,
          description: `Cliente: ${quote.clientName}. Cotización enviada hace ${ageDays} días, sin cierre.`,
          recommendedAction: 'Contactar al cliente para confirmar decisión.',
          dueAt: addDays(quote.issuedAt, rules.quoteFollowUpDays),
          metadata: { clientName: quote.clientName, status: quote.status, ageDays },
        });
      } else if (quote.status === 'Borrador') {
        push({
          ...base,
          fingerprint: `quote_draft_${quote.id}`,
          type: 'cotizacion_borrador',
          priority: 'INFORMATIVA',
          title: `Cotización en borrador: ${quote.number}`,
          description: `Cliente: ${quote.clientName}. Borrador pendiente de envío.`,
          recommendedAction: 'Revisar y enviar la cotización.',
          dueAt: validUntil,
          metadata: { clientName: quote.clientName, status: quote.status },
        });
      }
    } else if (quote.status === 'Aprobada') {
      push({
        ...base,
        fingerprint: `quote_approved_${quote.id}`,
        type: 'cotizacion_aprobada',
        priority: 'IMPORTANTE',
        title: `Cotización aprobada por convertir: ${quote.number}`,
        description: `Cliente: ${quote.clientName}. Aprobada, pendiente de convertir a venta/facturación.`,
        recommendedAction: 'Convertir cotización a venta o continuar proceso comercial.',
        dueAt: now,
        metadata: { clientName: quote.clientName, status: quote.status },
      });
    }
  }

  // VENTAS: confirmar/seguimiento básico (ventas confirmadas recientes sin entrega no modelada; usamos pendientes operativas mínimas)
  // No hay estado "pendiente" en Sale (solo Confirmada/Anulada) -> evitamos inventar. Solo recompra informativa.
  for (const client of input.clients) {
    if (!client.active) continue;
    const clientSales = input.sales.filter((s) => s.clientId === client.id && s.status === 'Confirmada').sort((a, b) => b.soldAt.localeCompare(a.soldAt));
    if (clientSales.length < 2) continue;
    const last = clientSales[0];
    const gap = daysSince(last.soldAt, now);
    // frecuencia promedio
    const dates = clientSales.map((s) => new Date(s.soldAt).getTime()).sort((a, b) => a - b);
    const avg = Math.max(1, Math.round((dates[dates.length - 1] - dates[0]) / (dates.length - 1) / 86400000));
    if (gap >= Math.max(30, Math.round(avg * 1.2)) && client.stage === 'Recurrente') {
      push({
        module: 'ventas',
        fingerprint: `sale_rebuy_${client.id}`,
        type: 'oportunidad_recompra',
        priority: 'INFORMATIVA',
        title: `Oportunidad de recompra: ${client.tradeName}`,
        description: `Última compra hace ${gap} días (frecuencia promedio ${avg} días).`,
        recommendedAction: 'Ofrecer reposición de productos habituales.',
        entityType: 'client',
        entityId: client.id,
        entityLabel: client.tradeName,
        route: '/ventas',
        actionLabel: 'Ver ventas',
        dueAt: addDays(last.soldAt, avg),
        metadata: { daysSinceLast: gap, avgDays: avg },
      });
    }
  }

  // dedupe by fingerprint (keep highest priority / earliest due)
  const byFp = new Map<string, OperationalTask>();
  for (const t of tasks) {
    const prev = byFp.get(t.fingerprint);
    if (!prev) { byFp.set(t.fingerprint, t); continue; }
    const better = priorityWeight(t.priority) > priorityWeight(prev.priority)
      || (priorityWeight(t.priority) === priorityWeight(prev.priority) && (t.dueAt ?? '9999') < (prev.dueAt ?? '9999'));
    if (better) byFp.set(t.fingerprint, t);
  }

  return sortTasks([...byFp.values()]);
}


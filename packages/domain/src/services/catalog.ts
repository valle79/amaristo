import type { CatalogAuditEntry, CatalogChange, Lot, Movement, Product, Sku } from '../entities/inventory';
import { isStockIn } from '../rules/inventory';
import {
  catalogImportRowSchema,
  initialStockImportRowSchema,
  skuCodeSchema,
  type CatalogImportRow,
  type ExistingProductPolicy,
  type InitialStockImportRow,
} from '../schemas/catalog';

export const IMPORTABLE_SKU_FIELDS = [
  'variant',
  'presentation',
  'unitsPerPack',
  'priceCents',
  'minStock',
  'optimalStock',
  'barcode',
  'active',
  'notes',
] as const;

export const IMPORTABLE_PRODUCT_FIELDS = ['name', 'brand', 'category', 'barcode', 'active'] as const;

export function normalizeCatalogKey(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-PE');
}

export function productKey(input: { name: string; brand: string; category: string }): string {
  return `${normalizeCatalogKey(input.category)}|${normalizeCatalogKey(input.brand)}|${normalizeCatalogKey(input.name)}`;
}

export function generateSkuCode(params: {
  brand: string;
  category: string;
  existingCodes: Iterable<string>;
}): string {
  const used = new Set(
    Array.from(params.existingCodes, (c) => c.trim().toUpperCase()),
  );
  const brandLetters = params.brand
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase();
  const prefixLetter = (brandLetters.slice(0, 2) || 'GN').padEnd(2, 'X');
  let hash = 0;
  for (const ch of normalizeCatalogKey(params.category)) {
    hash = (hash * 31 + ch.charCodeAt(0)) % 97;
  }
  const prefix = `${prefixLetter}-${String(hash + 1).padStart(2, '0')}`;
  let sequence = 1;
  while (used.has(`${prefix}-${String(sequence).padStart(3, '0')}`)) {
    sequence += 1;
  }
  return `${prefix}-${String(sequence).padStart(3, '0')}`;
}

export function ean13CheckDigit(first12: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return (10 - (sum % 10)) % 10;
}

export function isValidEan13(code: string): boolean {
  return /^\d{13}$/.test(code) && ean13CheckDigit(code.slice(0, 12)) === Number(code[12]);
}

export function generateUniqueBarcode(existingBarcodes: Iterable<string>): string {
  const used = new Set(existingBarcodes);
  const base = Number(Date.now().toString().slice(-9));
  for (let offset = 0; offset < 100_000; offset += 1) {
    const body = `775${String((base + offset) % 1_000_000_000).padStart(9, '0')}`;
    const candidate = `${body}${ean13CheckDigit(body)}`;
    if (!used.has(candidate)) return candidate;
  }
  throw new Error('No se pudo generar un código de barras único');
}

export function diffCatalogChanges<T extends object>(
  before: T,
  after: Partial<T>,
  fields: readonly (keyof T)[],
): CatalogChange[] {
  const changes: CatalogChange[] = [];
  for (const field of fields) {
    const prev = before[field];
    const next = after[field];
    if (next === undefined || prev === next) continue;
    changes.push({
      field: String(field),
      before: prev === undefined ? null : (prev as string | number | boolean | null),
      after: next === undefined ? null : (next as string | number | boolean | null),
    });
  }
  return changes;
}

export function buildAuditEntry(params: {
  entityType: CatalogAuditEntry['entityType'];
  entityId: string;
  skuId?: string;
  action: CatalogAuditEntry['action'];
  changes: CatalogChange[];
  user: string;
  document?: string;
  date?: string;
}): CatalogAuditEntry {
  return {
    id: `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    date: params.date ?? new Date().toISOString(),
    entityType: params.entityType,
    entityId: params.entityId,
    skuId: params.skuId,
    action: params.action,
    changes: params.changes,
    user: params.user,
    document: params.document,
  };
}

export type ImportRowStatus = 'valida' | 'rechazada' | 'omitida' | 'cancelada';
export type ImportRowAction = 'crear' | 'actualizar';

export interface ImportPreviewRow {
  rowNumber: number;
  status: ImportRowStatus;
  action?: ImportRowAction;
  code: string;
  name: string;
  category: string;
  brand: string;
  messages: string[];
  row: CatalogImportRow;
  productId?: string;
  skuId?: string;
}

export interface ImportPreview {
  rows: ImportPreviewRow[];
  valid: ImportPreviewRow[];
  rejected: ImportPreviewRow[];
  summary: {
    total: number;
    valid: number;
    rejected: number;
    toCreate: number;
    toUpdate: number;
    omitted: number;
    canceled: number;
    unknownCategories: string[];
    unknownBrands: string[];
  };
  aborted: boolean;
}

export interface ImportCatalogParams {
  rows: CatalogImportRow[];
  products: Product[];
  skus: Sku[];
  policy: ExistingProductPolicy;
  allowNewCategoriesAndBrands?: boolean;
}

export function previewCatalogImport(params: ImportCatalogParams): ImportPreview {
  const { rows, products, skus, policy } = params;
  const allowNew = params.allowNewCategoriesAndBrands ?? true;
  const skuByCode = new Map(skus.map((s) => [s.code.toUpperCase(), s]));
  const productById = new Map(products.map((p) => [p.id, p]));
  const productByKey = new Map(products.map((p) => [productKey(p), p]));
  const barcodeBySku = new Map(
    skus.filter((s) => s.barcode).map((s) => [s.barcode!, s.code.toUpperCase()]),
  );
  const knownCategories = new Set(products.map((p) => p.category));
  const knownBrands = new Set(products.map((p) => p.brand));
  const unknownCategories = new Set<string>();
  const unknownBrands = new Set<string>();
  const seenCodes = new Set<string>();
  const seenBarcodes = new Set<string>();
  const hasExistingSku = rows.some((r) => skuByCode.has(r.sku.trim().toUpperCase()));

  const aborted = policy === 'cancelar' && hasExistingSku;
  const previewRows: ImportPreviewRow[] = [];

  for (const raw of rows) {
    const messages: string[] = [];
    const parsed = catalogImportRowSchema.safeParse(raw);
    const code = raw.sku?.trim().toUpperCase() ?? '';
    const rowResult: ImportPreviewRow = {
      rowNumber: raw.rowNumber,
      status: 'valida',
      code,
      name: raw.name ?? '',
      category: raw.category ?? '',
      brand: raw.brand ?? '',
      messages,
      row: raw,
    };

    if (!parsed.success) {
      rowResult.status = 'rechazada';
      rowResult.messages = parsed.error.issues.map((i) => i.message);
      previewRows.push(rowResult);
      continue;
    }

    const row = parsed.data;
    rowResult.name = row.name;
    rowResult.category = row.category;
    rowResult.brand = row.brand;

    if (!code) {
      messages.push('SKU obligatorio');
    } else {
      try {
        skuCodeSchema.parse(code);
      } catch {
        messages.push('SKU inválido (letras, números, guiones, 3-32 caracteres)');
      }
      if (seenCodes.has(code)) messages.push(`SKU duplicado en el archivo: ${code}`);
      seenCodes.add(code);
    }

    if (row.barcode) {
      if (seenBarcodes.has(row.barcode)) messages.push(`Código de barras duplicado en el archivo: ${row.barcode}`);
      seenBarcodes.add(row.barcode);
      const owner = barcodeBySku.get(row.barcode);
      if (owner && owner !== code) messages.push(`Código de barras ya asignado al SKU ${owner}`);
    }

    if (!knownCategories.has(row.category)) {
      unknownCategories.add(row.category);
      if (!allowNew) messages.push(`Categoría inexistente: ${row.category}`);
      else messages.push(`Categoría nueva (se creará): ${row.category}`);
    }
    if (!knownBrands.has(row.brand)) {
      unknownBrands.add(row.brand);
      if (!allowNew) messages.push(`Marca inexistente: ${row.brand}`);
      else messages.push(`Marca nueva (se creará): ${row.brand}`);
    }

    const existingSku = code ? skuByCode.get(code) : undefined;
    const key = productKey(row);
    const existingProduct = productByKey.get(key);
    const productOfSku = existingSku ? productById.get(existingSku.productId) : undefined;

    if (existingSku && productOfSku && productKey(productOfSku) !== key) {
      messages.push('El SKU existe y no puede reasignarse a otro producto');
    }

    if (messages.some((m) => !m.startsWith('Categoría nueva') && !m.startsWith('Marca nueva'))) {
      rowResult.status = 'rechazada';
      previewRows.push(rowResult);
      continue;
    }

    if (aborted && existingSku) {
      rowResult.status = 'cancelada';
      rowResult.messages = [...messages, 'Importación cancelada por política de SKU existente'];
      previewRows.push(rowResult);
      continue;
    }

    if (existingSku) {
      if (policy === 'omitir') {
        rowResult.status = 'omitida';
        rowResult.messages = [...messages, 'SKU existente omitido'];
        rowResult.skuId = existingSku.id;
        rowResult.productId = existingSku.productId;
      } else {
        rowResult.status = 'valida';
        rowResult.action = 'actualizar';
        rowResult.skuId = existingSku.id;
        rowResult.productId = existingSku.productId;
        rowResult.messages = messages;
      }
    } else {
      rowResult.status = 'valida';
      rowResult.action = 'crear';
      rowResult.productId = existingProduct?.id;
      rowResult.messages = messages;
    }
    previewRows.push(rowResult);
  }

  const valid = previewRows.filter((r) => r.status === 'valida');
  const rejected = previewRows.filter((r) => r.status === 'rechazada');

  return {
    rows: previewRows,
    valid,
    rejected,
    summary: {
      total: rows.length,
      valid: valid.length,
      rejected: rejected.length,
      toCreate: valid.filter((r) => r.action === 'crear').length,
      toUpdate: valid.filter((r) => r.action === 'actualizar').length,
      omitted: previewRows.filter((r) => r.status === 'omitida').length,
      canceled: previewRows.filter((r) => r.status === 'cancelada').length,
      unknownCategories: [...unknownCategories].sort(),
      unknownBrands: [...unknownBrands].sort(),
    },
    aborted,
  };
}

export interface InitialStockPreviewRow {
  rowNumber: number;
  status: 'valida' | 'rechazada';
  messages: string[];
  row: InitialStockImportRow;
  skuId?: string;
}

export interface InitialStockPreview {
  rows: InitialStockPreviewRow[];
  valid: InitialStockPreviewRow[];
  rejected: InitialStockPreviewRow[];
}

export function previewInitialStockImport(params: {
  rows: InitialStockImportRow[];
  skus: Sku[];
  movements: Movement[];
}): InitialStockPreview {
  const skuByCode = new Map(params.skus.map((s) => [s.code.toUpperCase(), s]));
  const seen = new Set<string>();
  const result: InitialStockPreviewRow[] = [];

  for (const raw of params.rows) {
    const parsed = initialStockImportRowSchema.safeParse(raw);
    const messages: string[] = [];
    let skuId: string | undefined;
    if (!parsed.success) {
      messages.push(...parsed.error.issues.map((i) => i.message));
    } else {
      const row = parsed.data;
      row.sku = row.sku.toUpperCase();
      skuId = skuByCode.get(row.sku)?.id;
      if (!skuId) messages.push(`SKU inexistente: ${row.sku}`);
      if (seen.has(row.sku)) messages.push(`SKU duplicado en el archivo: ${row.sku}`);
      seen.add(row.sku);
      if (skuId) {
        const stock = stockOfSku(params.movements, skuId);
        if (stock !== 0) messages.push(`El SKU ya tiene stock (${stock}); use Entrada de inventario`);
      }
      if (row.expiresAt && Number.isNaN(Date.parse(row.expiresAt))) {
        messages.push('Fecha de vencimiento inválida');
      }
    }
    result.push({
      rowNumber: raw.rowNumber,
      status: messages.length ? 'rechazada' : 'valida',
      messages,
      row: raw,
      skuId,
    });
  }

  return {
    rows: result,
    valid: result.filter((r) => r.status === 'valida'),
    rejected: result.filter((r) => r.status === 'rechazada'),
  };
}

function stockOfSku(movements: Movement[], skuId: string): number {
  return movements
    .filter((m) => m.skuId === skuId)
    .reduce((sum, m) => sum + (isStockIn(m.type) ? m.quantity : -m.quantity), 0);
}

export interface InventoryIntegrityReport {
  ok: boolean;
  issues: string[];
  stockBySku: Record<string, number>;
  lotQuantityBySku: Record<string, number>;
}

export function checkInventoryIntegrity(params: {
  products: Product[];
  skus: Sku[];
  lots: Lot[];
  movements: Movement[];
}): InventoryIntegrityReport {
  const issues: string[] = [];
  const productIds = new Set(params.products.map((p) => p.id));
  const skuIds = new Set<string>();
  const seenCodes = new Set<string>();
  const stockBySku: Record<string, number> = {};
  const lotQuantityBySku: Record<string, number> = {};

  for (const sku of params.skus) {
    if (skuIds.has(sku.id)) issues.push(`ID de SKU duplicado: ${sku.id}`);
    skuIds.add(sku.id);
    if (!productIds.has(sku.productId)) issues.push(`SKU ${sku.code} sin producto padre`);
    if (seenCodes.has(sku.code.toUpperCase())) issues.push(`Código de SKU duplicado: ${sku.code}`);
    seenCodes.add(sku.code.toUpperCase());
    stockBySku[sku.id] = 0;
    lotQuantityBySku[sku.id] = 0;
  }

  for (const lot of params.lots) {
    if (!skuIds.has(lot.skuId)) issues.push(`Lote ${lot.code} sin SKU`);
    if (lot.quantity < 0) issues.push(`Lote ${lot.code} con cantidad negativa`);
    lotQuantityBySku[lot.skuId] = (lotQuantityBySku[lot.skuId] ?? 0) + lot.quantity;
  }

  for (const movement of params.movements) {
    if (!skuIds.has(movement.skuId)) issues.push(`Movimiento ${movement.id} sin SKU`);
    if (movement.quantity <= 0) issues.push(`Movimiento ${movement.id} con cantidad inválida`);
    if (movement.type === 'Merma' && !movement.note?.trim()) {
      issues.push(`Merma ${movement.id} sin nota obligatoria`);
    }
    const signed = isStockIn(movement.type) ? movement.quantity : -movement.quantity;
    stockBySku[movement.skuId] = (stockBySku[movement.skuId] ?? 0) + signed;
  }

  for (const sku of params.skus) {
    if (stockBySku[sku.id] < 0) issues.push(`Stock negativo en ${sku.code}: ${stockBySku[sku.id]}`);
  }

  return { ok: issues.length === 0, issues, stockBySku, lotQuantityBySku };
}

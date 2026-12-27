import { describe, expect, it } from 'vitest';
import {
  buildAuditEntry,
  checkInventoryIntegrity,
  diffCatalogChanges,
  ean13CheckDigit,
  generateSkuCode,
  generateUniqueBarcode,
  isValidEan13,
  isStockIn,
  previewCatalogImport,
  previewInitialStockImport,
  productInputSchema,
  signedQuantity,
  stockFromMovements,
  type CatalogImportRow,
  type Lot,
  type Movement,
  type Product,
  type Sku,
} from '../src';

const product: Product = {
  id: 'prd_1',
  name: 'Agua sin gas',
  brand: 'Marca Demo',
  category: 'Aguas',
  active: true,
};

const sku: Sku = {
  id: 'sku_1',
  productId: 'prd_1',
  code: 'AM-01-001',
  variant: 'Botella',
  presentation: '500 ml',
  unitsPerPack: 12,
  priceCents: 350,
  averageCostCents: 180,
  minStock: 10,
  optimalStock: 50,
  active: true,
};

function row(overrides: Partial<CatalogImportRow> = {}): CatalogImportRow {
  return {
    rowNumber: 2,
    sku: 'AM-NEW-001',
    name: 'Agua con gas',
    brand: 'Marca Demo',
    category: 'Aguas',
    presentation: 'Botella 500 ml',
    variant: 'Pack',
    unitsPerPack: 6,
    priceSoles: 4.5,
    averageCostSoles: 2,
    minStock: 8,
    optimalStock: 30,
    barcode: undefined,
    active: true,
    ...overrides,
  };
}

describe('catálogo: SKU, esquemas y auditoría', () => {
  it('genera SKU único a partir de marca y categoría', () => {
    const first = generateSkuCode({ brand: 'Marca Demo', category: 'Aguas', existingCodes: [] });
    const second = generateSkuCode({ brand: 'Marca Demo', category: 'Aguas', existingCodes: [first] });
    expect(first).toMatch(/^MA-\d{2}-001$/);
    expect(second).toMatch(/^MA-\d{2}-002$/);
    expect(second).not.toBe(first);
  });

  it('valida código de barras y campos obligatorios del formulario', () => {
    const base = {
      name: 'Producto',
      category: 'Aguas',
      brand: 'Marca',
      active: true,
      skus: [{
        presentation: 'Unidad',
        unitsPerPack: 1,
        priceCents: 100,
        averageCostCents: 0,
        minStock: 0,
        optimalStock: 0,
        active: true,
      }],
    };
    expect(productInputSchema.safeParse(base).success).toBe(true);
    expect(productInputSchema.safeParse({ ...base, barcode: '1234567890123' }).success).toBe(true);
    expect(productInputSchema.safeParse({ ...base, barcode: 'ABC123' }).success).toBe(false);
    expect(productInputSchema.safeParse({ ...base, skus: [] }).success).toBe(false);
  });

  it('calcula diferencias y construye entradas de auditoría', () => {
    const changes = diffCatalogChanges(sku, { priceCents: 400, minStock: 10 }, ['priceCents', 'minStock']);
    expect(changes).toEqual([{ field: 'priceCents', before: 350, after: 400 }]);
    const entry = buildAuditEntry({
      entityType: 'SKU',
      entityId: sku.id,
      skuId: sku.id,
      action: 'Edición',
      changes,
      user: 'Administrador',
    });
    expect(entry.changes).toHaveLength(1);
    expect(entry.date).toBeTruthy();
  });
});

describe('importación de catálogo', () => {
  it('detecta SKU duplicados en archivo y en base de datos', () => {
    const preview = previewCatalogImport({
      rows: [row(), row(), row({ rowNumber: 4, sku: 'AM-01-001', name: 'Agua sin gas', barcode: undefined })],
      products: [product],
      skus: [sku],
      policy: 'omitir',
    });
    expect(preview.summary.rejected).toBe(1);
    expect(preview.rows[1].messages.join(' ')).toContain('duplicado en el archivo');
    expect(preview.rows[2].status).toBe('omitida');
  });

  it('valida campos obligatorios y detecta categorías y marcas inexistentes', () => {
    const preview = previewCatalogImport({
      rows: [
        row({ name: '', presentation: '', priceSoles: Number.NaN }),
        row({ category: 'Nueva Categoría', brand: 'Nueva Marca' }),
      ],
      products: [product],
      skus: [sku],
      policy: 'omitir',
      allowNewCategoriesAndBrands: false,
    });
    expect(preview.rows[0].status).toBe('rechazada');
    expect(preview.rows[1].status).toBe('rechazada');
    expect(preview.summary.unknownCategories).toContain('Nueva Categoría');
    expect(preview.summary.unknownBrands).toContain('Nueva Marca');
  });

  it('aplica políticas omitir, actualizar y cancelar sobre SKU existentes', () => {
    const rows = [row({ rowNumber: 2, sku: 'AM-01-001', name: 'Agua sin gas', barcode: undefined })];
    const omitir = previewCatalogImport({ rows, products: [product], skus: [sku], policy: 'omitir' });
    const actualizar = previewCatalogImport({ rows, products: [product], skus: [sku], policy: 'actualizar' });
    const cancelar = previewCatalogImport({ rows, products: [product], skus: [sku], policy: 'cancelar' });
    expect(omitir.rows[0].status).toBe('omitida');
    expect(actualizar.rows[0].action).toBe('actualizar');
    expect(actualizar.rows[0].status).toBe('valida');
    expect(cancelar.aborted).toBe(true);
    expect(cancelar.rows[0].status).toBe('cancelada');
  });

  it('rechaza código de barras asignado a otro SKU', () => {
    const other: Sku = { ...sku, id: 'sku_2', code: 'AM-01-002', barcode: '1234567890123' };
    const preview = previewCatalogImport({
      rows: [row({ sku: 'AM-01-003', barcode: '1234567890123' })],
      products: [product],
      skus: [sku, other],
      policy: 'omitir',
    });
    expect(preview.rows[0].status).toBe('rechazada');
    expect(preview.rows[0].messages.join(' ')).toContain('ya asignado');
  });
});

describe('integridad del inventario y apertura', () => {
  const aperture: Movement = {
    id: 'mov_ap',
    date: '2026-01-01T00:00:00.000Z',
    skuId: 'sku_1',
    lotId: 'lot_1',
    type: 'Apertura de inventario',
    quantity: 25,
    unitCostCents: 180,
    reason: 'Apertura',
    document: 'AP-001',
    user: 'Administrador',
  };
  const lot: Lot = {
    id: 'lot_1',
    skuId: 'sku_1',
    code: 'L-APERTURA',
    quantity: 25,
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  it('trata la apertura como entrada y calcula stock desde movimientos', () => {
    expect(isStockIn('Apertura de inventario')).toBe(true);
    expect(signedQuantity(aperture)).toBe(25);
    expect(stockFromMovements([aperture], 'sku_1')).toBe(25);
    expect(checkInventoryIntegrity({ products: [product], skus: [sku], lots: [lot], movements: [aperture] }).ok).toBe(true);
  });

  it('detecta merma sin nota y stock negativo', () => {
    const badMerma: Movement = {
      ...aperture,
      id: 'mov_merma',
      type: 'Merma',
      reason: 'Rotura',
      quantity: 100,
      note: '',
    };
    const report = checkInventoryIntegrity({
      products: [product],
      skus: [sku],
      lots: [lot],
      movements: [aperture, badMerma],
    });
    expect(report.ok).toBe(false);
    expect(report.issues.join(' ')).toContain('sin nota obligatoria');
    expect(report.issues.join(' ')).toContain('Stock negativo');
  });

  it('valida existencias iniciales solo para SKU con stock cero', () => {
    const preview = previewInitialStockImport({
      rows: [
        { rowNumber: 2, sku: 'AM-01-001', quantity: 10, unitCostSoles: 2 },
        { rowNumber: 3, sku: 'AM-NO-EXISTE', quantity: 10, unitCostSoles: 2 },
      ],
      skus: [sku],
      movements: [aperture],
    });
    expect(preview.valid).toHaveLength(0);
    expect(preview.rejected).toHaveLength(2);
    expect(preview.rejected[0].messages.join(' ')).toContain('ya tiene stock');
    expect(preview.rejected[1].messages.join(' ')).toContain('SKU inexistente');
  });

  it('genera códigos de barras EAN-13 válidos y únicos', () => {
    expect(ean13CheckDigit('775123456789')).toBeGreaterThanOrEqual(0);
    const generated: string[] = [];
    for (let i = 0; i < 25; i += 1) {
      generated.push(generateUniqueBarcode(generated));
    }
    expect(new Set(generated).size).toBe(25);
    for (const code of generated) {
      expect(code).toMatch(/^\d{13}$/);
      expect(isValidEan13(code)).toBe(true);
    }
  });
});

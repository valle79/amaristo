import {
  buildAuditEntry,
  diffCatalogChanges,
  generateSkuCode,
  IMPORTABLE_PRODUCT_FIELDS,
  IMPORTABLE_SKU_FIELDS,
  previewCatalogImport,
  previewInitialStockImport,
  productInputSchema,
  productKey,
  ROLE_PERMISSIONS,
  skuCodeSchema,
  stockFromMovements,
  type CatalogAuditEntry,
  type ExistingProductPolicy,
  type ImportPreview,
  type InitialStockPreview,
  type Lot,
  type Movement,
  type Product,
  type ProductInput,
  type Role,
  type Sku,
} from '@amaristo/domain';
import { makeId } from './actions';
import { db } from './db';

function now(): string {
  return new Date().toISOString();
}

function assertCatalogWrite(role: Role): void {
  if (!ROLE_PERMISSIONS[role].registerEntriesAndMermas) {
    throw new Error('Su rol no tiene permisos para modificar el catálogo de inventario');
  }
}

export interface SaveCatalogProductInput extends ProductInput {
  id?: string;
}

export async function saveCatalogProduct(
  input: SaveCatalogProductInput,
  role: Role,
): Promise<{ product: Product; skus: Sku[] }> {
  assertCatalogWrite(role);
  const parsed = productInputSchema.parse(input);
  const timestamp = now();

  const localCodes = parsed.skus
    .map((s) => s.code?.trim().toUpperCase())
    .filter((c): c is string => Boolean(c));
  if (new Set(localCodes).size !== localCodes.length) {
    throw new Error('Existen códigos SKU duplicados en el formulario');
  }
  for (const code of localCodes) {
    skuCodeSchema.parse(code);
  }
  const localBarcodes = [
    parsed.barcode,
    ...parsed.skus.map((s) => s.barcode),
  ].filter((b): b is string => Boolean(b));
  if (new Set(localBarcodes).size !== localBarcodes.length) {
    throw new Error('Existen códigos de barras duplicados en el formulario');
  }

  const productId = input.id;
  let savedProduct: Product | undefined;
  const savedSkus: Sku[] = [];
  await db.transaction('rw', db.products, db.skus, db.lots, db.movements, db.catalogAudit, async () => {
    const [allProducts, allSkus, allMovements, existingProduct] = await Promise.all([
      db.products.toArray(),
      db.skus.toArray(),
      db.movements.toArray(),
      productId ? db.products.get(productId) : Promise.resolve(undefined),
    ]);
    if (productId && !existingProduct) throw new Error('Producto no encontrado');

    const ownSkuIds = new Set(
      allSkus.filter((s) => s.productId === productId).map((s) => s.id),
    );
    const otherSkus = allSkus.filter((s) => s.productId !== productId);
    const usedCodes = new Set(otherSkus.map((s) => s.code.toUpperCase()));
    const usedBarcodes = new Set([
      ...allProducts.filter((p) => p.id !== productId && p.barcode).map((p) => p.barcode!),
      ...otherSkus.filter((s) => s.barcode).map((s) => s.barcode!),
    ]);

    for (const code of localCodes) {
      if (usedCodes.has(code)) throw new Error(`El SKU ${code} ya está registrado`);
    }
    for (const barcode of localBarcodes) {
      if (usedBarcodes.has(barcode)) {
        throw new Error(`El código de barras ${barcode} ya está asignado a otro artículo`);
      }
    }

    const productRecord: Product = {
      id: existingProduct?.id ?? makeId('prd'),
      name: parsed.name,
      category: parsed.category,
      brand: parsed.brand,
      barcode: parsed.barcode,
      active: parsed.active,
      createdAt: existingProduct?.createdAt ?? timestamp,
      updatedAt: timestamp,
    };
    const productChanges = diffCatalogChanges(
      existingProduct ?? ({} as Product),
      productRecord,
      IMPORTABLE_PRODUCT_FIELDS,
    );
    const audits: CatalogAuditEntry[] = [
      buildAuditEntry({
        entityType: 'Producto',
        entityId: productRecord.id,
        action: existingProduct ? 'Edición' : 'Alta',
        changes: productChanges.length
          ? productChanges
          : [{ field: 'registro', before: null, after: productRecord.name }],
        user: role,
      }),
    ];

    await db.products.put(productRecord);
    savedProduct = productRecord;

    for (const candidate of parsed.skus) {
      const previous = candidate.id
        ? allSkus.find((s) => s.id === candidate.id && ownSkuIds.has(s.id))
        : undefined;
      if (candidate.id && !previous) {
        throw new Error('Una de las variantes no pertenece al producto editado');
      }
      const code = candidate.code
        ? candidate.code.trim().toUpperCase()
        : generateSkuCode({
            brand: productRecord.brand,
            category: productRecord.category,
            existingCodes: usedCodes,
          });
      if (usedCodes.has(code)) throw new Error(`El SKU ${code} ya está registrado`);
      usedCodes.add(code);

      const skuRecord: Sku = {
        id: previous?.id ?? makeId('sku'),
        productId: productRecord.id,
        code,
        variant: candidate.variant,
        presentation: candidate.presentation,
        unitsPerPack: candidate.unitsPerPack,
        priceCents: candidate.priceCents,
        averageCostCents: previous?.averageCostCents ?? 0,
        minStock: candidate.minStock,
        optimalStock: candidate.optimalStock,
        active: candidate.active,
        barcode: candidate.barcode,
        notes: candidate.notes,
        sourceRow: previous?.sourceRow,
        sourceSheet: previous?.sourceSheet,
        createdAt: previous?.createdAt ?? timestamp,
        updatedAt: timestamp,
      };

      if (candidate.initialStock) {
        const existingStock = stockFromMovements(allMovements, skuRecord.id);
        if (existingStock !== 0) {
          throw new Error(`El SKU ${code} ya tiene stock; use Entrada de inventario en lugar de existencia inicial`);
        }
        const unitCostCents = candidate.initialStock.unitCostCents;
        skuRecord.averageCostCents = unitCostCents;
        const lot: Lot = {
          id: makeId('lot'),
          skuId: skuRecord.id,
          code: candidate.initialStock.lotCode || 'L-APERTURA',
          expiresAt: candidate.initialStock.expiresAt,
          quantity: candidate.initialStock.quantity,
          createdAt: timestamp,
        };
        const movement: Movement = {
          id: makeId('mov'),
          date: timestamp,
          skuId: skuRecord.id,
          lotId: lot.id,
          type: 'Apertura de inventario',
          quantity: candidate.initialStock.quantity,
          unitCostCents,
          reason: 'Apertura',
          document: `AP-${code}-${Date.now().toString().slice(-6)}`,
          user: role,
          note: 'Existencia inicial registrada en alta de producto',
        };
        await db.lots.put(lot);
        await db.movements.put(movement);
        audits.push(
          buildAuditEntry({
            entityType: 'SKU',
            entityId: skuRecord.id,
            skuId: skuRecord.id,
            action: 'Alta',
            changes: [
              { field: 'stock', before: null, after: candidate.initialStock.quantity },
              { field: 'movimiento', before: null, after: 'Apertura de inventario' },
            ],
            user: role,
            document: movement.document,
          }),
        );
      }

      const skuChanges = diffCatalogChanges(
        previous ?? ({} as Sku),
        skuRecord,
        [...IMPORTABLE_SKU_FIELDS, 'code'],
      );
      audits.push(
        buildAuditEntry({
          entityType: 'SKU',
          entityId: skuRecord.id,
          skuId: skuRecord.id,
          action: previous ? 'Edición' : 'Alta',
          changes: skuChanges.length
            ? skuChanges
            : [{ field: 'registro', before: null, after: skuRecord.code }],
          user: role,
        }),
      );
      await db.skus.put(skuRecord);
      savedSkus.push(skuRecord);
    }

    for (const audit of audits) {
      await db.catalogAudit.put(audit);
    }
  });

  if (!savedProduct) throw new Error('No se pudo guardar el producto');
  return {
    product: savedProduct,
    skus: savedSkus.sort((a, b) => a.code.localeCompare(b.code)),
  };
}

export interface BulkCatalogChanges {
  category?: string;
  brand?: string;
  priceCents?: number;
  minStock?: number;
  active?: boolean;
}

export async function bulkUpdateCatalog(params: {
  skuIds: string[];
  changes: BulkCatalogChanges;
  role: Role;
}): Promise<{ affectedProducts: number; affectedSkus: number }> {
  assertCatalogWrite(params.role);
  if ('stock' in params.changes || 'stockFromMovements' in params.changes) {
    throw new Error('El stock actual no puede modificarse de forma masiva ni manual');
  }
  const { skuIds, changes, role } = params;
  if (skuIds.length === 0) throw new Error('Seleccione al menos un SKU');
  if (Object.keys(changes).length === 0) throw new Error('No se especificaron cambios');
  if (changes.priceCents !== undefined && (!Number.isInteger(changes.priceCents) || changes.priceCents < 0)) {
    throw new Error('El precio debe ser un entero en céntimos no negativo');
  }
  if (changes.minStock !== undefined && (!Number.isInteger(changes.minStock) || changes.minStock < 0)) {
    throw new Error('El stock mínimo debe ser un entero no negativo');
  }

  const timestamp = now();
  return db.transaction('rw', db.products, db.skus, db.catalogAudit, async () => {
    const selected = await db.skus.bulkGet(skuIds);
    const skus = selected.filter((s): s is Sku => Boolean(s));
    if (skus.length === 0) throw new Error('No se encontraron los SKU seleccionados');
    const productIds = [...new Set(skus.map((s) => s.productId))];
    const products = (await db.products.bulkGet(productIds)).filter((p): p is Product => Boolean(p));
    const audits: CatalogAuditEntry[] = [];
    let affectedProducts = 0;
    let affectedSkus = 0;

    for (const product of products) {
      const update: Partial<Product> = {};
      if (changes.category !== undefined && changes.category.trim()) update.category = changes.category.trim();
      if (changes.brand !== undefined && changes.brand.trim()) update.brand = changes.brand.trim();
      if (changes.active !== undefined) update.active = changes.active;
      const diff = diffCatalogChanges(product, update, ['category', 'brand', 'active']);
      if (diff.length === 0) continue;
      await db.products.put({ ...product, ...update, updatedAt: timestamp });
      affectedProducts += 1;
      audits.push(
        buildAuditEntry({
          entityType: 'Acción masiva',
          entityId: product.id,
          action: 'Actualización masiva',
          changes: diff,
          user: role,
          document: `MASIVO-${Date.now().toString().slice(-6)}`,
        }),
      );
    }

    const allProductSkus = await db.skus.toArray();
    for (const sku of allProductSkus) {
      if (changes.active !== undefined && productIds.includes(sku.productId)) {
        const diff = diffCatalogChanges(sku, { active: changes.active }, ['active']);
        if (diff.length > 0) {
          await db.skus.put({ ...sku, active: changes.active, updatedAt: timestamp });
          affectedSkus += 1;
          audits.push(
            buildAuditEntry({
              entityType: 'SKU',
              entityId: sku.id,
              skuId: sku.id,
              action: 'Actualización masiva',
              changes: diff,
              user: role,
            }),
          );
        }
      }
      if (!skuIds.includes(sku.id)) continue;
      const update: Partial<Sku> = {};
      if (changes.priceCents !== undefined) update.priceCents = changes.priceCents;
      if (changes.minStock !== undefined) update.minStock = changes.minStock;
      const diff = diffCatalogChanges(sku, update, ['priceCents', 'minStock']);
      if (diff.length === 0) continue;
      await db.skus.put({ ...sku, ...update, updatedAt: timestamp });
      affectedSkus += 1;
      audits.push(
        buildAuditEntry({
          entityType: 'SKU',
          entityId: sku.id,
          skuId: sku.id,
          action: 'Actualización masiva',
          changes: diff,
          user: role,
          document: `MASIVO-${Date.now().toString().slice(-6)}`,
        }),
      );
    }

    for (const audit of audits) await db.catalogAudit.put(audit);
    return { affectedProducts, affectedSkus };
  });
}

export async function setCatalogActive(params: {
  skuIds: string[];
  active: boolean;
  role: Role;
}): Promise<{ affectedProducts: number; affectedSkus: number }> {
  return bulkUpdateCatalog({
    skuIds: params.skuIds,
    changes: { active: params.active },
    role: params.role,
  });
}

export async function importCatalog(params: {
  rows: Parameters<typeof previewCatalogImport>[0]['rows'];
  policy: ExistingProductPolicy;
  allowNewCategoriesAndBrands?: boolean;
  role: Role;
  fileName?: string;
}): Promise<{ preview: ImportPreview; applied: number; audits: number }> {
  assertCatalogWrite(params.role);
  const timestamp = now();
  const document = `IMP-${Date.now().toString().slice(-6)}`;

  return db.transaction('rw', db.products, db.skus, db.catalogAudit, async () => {
    const [products, skus] = await Promise.all([db.products.toArray(), db.skus.toArray()]);
    const freshPreview = previewCatalogImport({
      rows: params.rows,
      products,
      skus,
      policy: params.policy,
      allowNewCategoriesAndBrands: params.allowNewCategoriesAndBrands,
    });
    if (freshPreview.aborted) {
      throw new Error('Importación cancelada: existen SKU registrados y la política elegida fue cancelar');
    }

    const productByKeyMap = new Map(products.map((p) => [productKey(p), p]));
    const productByIdMap = new Map(products.map((p) => [p.id, p]));
    const skuByIdMap = new Map(skus.map((s) => [s.id, s]));
    let applied = 0;
    const audits: CatalogAuditEntry[] = [];

    for (const item of freshPreview.valid) {
      const row = item.row;
      if (item.action === 'actualizar' && item.skuId) {
        const sku = skuByIdMap.get(item.skuId);
        const product = sku ? productByIdMap.get(sku.productId) : undefined;
        if (!sku || !product) continue;
        const productUpdate: Partial<Product> = {
          name: row.name,
          brand: row.brand,
          category: row.category,
          active: row.active,
          ...(row.barcode ? { barcode: row.barcode } : {}),
        };
        const productDiff = diffCatalogChanges(product, productUpdate, IMPORTABLE_PRODUCT_FIELDS);
        if (productDiff.length > 0) {
          await db.products.put({ ...product, ...productUpdate, updatedAt: timestamp });
          audits.push(
            buildAuditEntry({
              entityType: 'Importación',
              entityId: product.id,
              action: 'Importación',
              changes: productDiff,
              user: params.role,
              document,
            }),
          );
        }
        const skuUpdate: Partial<Sku> = {
          variant: row.variant,
          presentation: row.presentation,
          unitsPerPack: row.unitsPerPack,
          priceCents: Math.round(row.priceSoles * 100),
          minStock: row.minStock,
          optimalStock: row.optimalStock,
          active: row.active,
          ...(row.barcode ? { barcode: row.barcode } : {}),
        };
        const skuDiff = diffCatalogChanges(sku, skuUpdate, IMPORTABLE_SKU_FIELDS);
        if (skuDiff.length > 0) {
          await db.skus.put({ ...sku, ...skuUpdate, updatedAt: timestamp });
          audits.push(
            buildAuditEntry({
              entityType: 'Importación',
              entityId: sku.id,
              skuId: sku.id,
              action: 'Importación',
              changes: skuDiff,
              user: params.role,
              document,
            }),
          );
        }
        applied += 1;
        continue;
      }

      let product = item.productId ? productByIdMap.get(item.productId) : undefined;
      if (!product) {
        product = productByKeyMap.get(productKey(row));
      }
      if (!product) {
        product = {
          id: makeId('prd'),
          name: row.name,
          brand: row.brand,
          category: row.category,
          barcode: row.barcode,
          active: row.active,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        await db.products.put(product);
        productByKeyMap.set(productKey(product), product);
        productByIdMap.set(product.id, product);
        audits.push(
          buildAuditEntry({
            entityType: 'Importación',
            entityId: product.id,
            action: 'Importación',
            changes: [
              { field: 'nombre', before: null, after: product.name },
              { field: 'categoría', before: null, after: product.category },
              { field: 'marca', before: null, after: product.brand },
            ],
            user: params.role,
            document,
          }),
        );
      }
      const skuRecord: Sku = {
        id: makeId('sku'),
        productId: product.id,
        code: row.sku.toUpperCase(),
        variant: row.variant,
        presentation: row.presentation,
        unitsPerPack: row.unitsPerPack,
        priceCents: Math.round(row.priceSoles * 100),
        averageCostCents: Math.round(row.averageCostSoles * 100),
        minStock: row.minStock,
        optimalStock: row.optimalStock,
        active: row.active,
        barcode: row.barcode,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      await db.skus.put(skuRecord);
      audits.push(
        buildAuditEntry({
          entityType: 'Importación',
          entityId: skuRecord.id,
          skuId: skuRecord.id,
          action: 'Importación',
          changes: [
            { field: 'SKU', before: null, after: skuRecord.code },
            { field: 'precioCents', before: null, after: skuRecord.priceCents },
            { field: 'minStock', before: null, after: skuRecord.minStock },
          ],
          user: params.role,
          document,
        }),
      );
      applied += 1;
    }

    for (const audit of audits) await db.catalogAudit.put(audit);
    return { preview: freshPreview, applied, audits: audits.length };
  });
}

export async function importInitialStock(params: {
  rows: InitialStockPreview['rows'][number]['row'][];
  role: Role;
  fileName?: string;
}): Promise<{ preview: InitialStockPreview; applied: number }> {
  assertCatalogWrite(params.role);
  const timestamp = now();
  return db.transaction('rw', db.skus, db.lots, db.movements, db.catalogAudit, async () => {
    const [skus, movements] = await Promise.all([db.skus.toArray(), db.movements.toArray()]);
    const preview = previewInitialStockImport({ rows: params.rows, skus, movements });

    for (const item of preview.valid) {
      const sku = skus.find((s) => s.id === item.skuId)!;
      const row = item.row;
      const unitCostCents = Math.round(row.unitCostSoles * 100);
      const lot: Lot = {
        id: makeId('lot'),
        skuId: sku.id,
        code: row.lotCode || 'L-APERTURA',
        expiresAt: row.expiresAt,
        quantity: row.quantity,
        createdAt: timestamp,
      };
      const movement: Movement = {
        id: makeId('mov'),
        date: timestamp,
        skuId: sku.id,
        lotId: lot.id,
        type: 'Apertura de inventario',
        quantity: row.quantity,
        unitCostCents,
        reason: 'Apertura',
        document: `AP-${sku.code}-${Date.now().toString().slice(-6)}`,
        user: params.role,
        note: params.fileName ? `Existencia inicial importada desde ${params.fileName}` : 'Existencia inicial importada',
      };
      await db.lots.put(lot);
      await db.movements.put(movement);
      await db.skus.put({ ...sku, averageCostCents: unitCostCents, updatedAt: timestamp });
      await db.catalogAudit.put(
        buildAuditEntry({
          entityType: 'Importación',
          entityId: sku.id,
          skuId: sku.id,
          action: 'Importación',
          changes: [
            { field: 'stock', before: 0, after: row.quantity },
            { field: 'movimiento', before: null, after: 'Apertura de inventario' },
          ],
          user: params.role,
          document: movement.document,
        }),
      );
    }
    return { preview, applied: preview.valid.length };
  });
}

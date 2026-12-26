import { z } from 'zod';

export const optionalBarcodeSchema = z
  .string()
  .trim()
  .max(32, 'El código de barras no puede superar 32 caracteres')
  .regex(/^(\d{8,14})?$/, 'El código de barras debe tener entre 8 y 14 dígitos numéricos')
  .optional()
  .transform((v) => (v ? v : undefined));

export const skuCodeSchema = z
  .string()
  .trim()
  .min(3, 'El SKU debe tener al menos 3 caracteres')
  .max(32, 'El SKU no puede superar 32 caracteres')
  .regex(/^[A-Za-z0-9][A-Za-z0-9\-_]*$/, 'El SKU solo admite letras, números, guiones y guiones bajos')
  .transform((v) => v.toUpperCase());

export const skuInputSchema = z.object({
  id: z.string().trim().optional(),
  code: z.string().trim().optional(),
  variant: z.string().trim().max(80).default(''),
  presentation: z.string().trim().min(1, 'La presentación es obligatoria').max(80),
  unitsPerPack: z.number().int().positive('Las unidades por empaque deben ser mayores a cero'),
  priceCents: z.number().int().nonnegative('El precio no puede ser negativo'),
  averageCostCents: z.number().int().nonnegative().default(0),
  minStock: z.number().int().nonnegative('El stock mínimo no puede ser negativo').default(0),
  optimalStock: z.number().int().nonnegative().default(0),
  active: z.boolean().default(true),
  barcode: optionalBarcodeSchema,
  notes: z.string().trim().max(500).optional(),
  initialStock: z
    .object({
      quantity: z.number().int().positive('La existencia inicial debe ser mayor a cero'),
      unitCostCents: z.number().int().nonnegative(),
      lotCode: z.string().trim().max(64).optional(),
      expiresAt: z.string().optional(),
    })
    .optional(),
});

export const productInputSchema = z.object({
  name: z.string().trim().min(1, 'El nombre del producto es obligatorio').max(120),
  category: z.string().trim().min(1, 'La categoría es obligatoria').max(80),
  brand: z.string().trim().min(1, 'La marca es obligatoria').max(80),
  barcode: optionalBarcodeSchema,
  active: z.boolean().default(true),
  skus: z.array(skuInputSchema).min(1, 'Debe existir al menos una variante / SKU'),
});

export type SkuInput = z.input<typeof skuInputSchema>;
export type ProductInput = z.input<typeof productInputSchema>;

export const CATALOG_IMPORT_HEADERS = [
  'SKU',
  'Producto',
  'Marca',
  'Categoría',
  'Presentación',
  'Variante',
  'Unidades por empaque',
  'Precio',
  'Costo promedio',
  'Stock mínimo',
  'Stock óptimo',
  'Código de barras',
  'Estado',
] as const;

export type CatalogImportHeader = (typeof CATALOG_IMPORT_HEADERS)[number];

export const catalogImportRowSchema = z.object({
  rowNumber: z.number().int().positive(),
  sku: z.string().trim().default(''),
  name: z.string().trim().min(1, 'Producto obligatorio').max(120),
  brand: z.string().trim().min(1, 'Marca obligatoria').max(80),
  category: z.string().trim().min(1, 'Categoría obligatoria').max(80),
  presentation: z.string().trim().min(1, 'Presentación obligatoria').max(80),
  variant: z.string().trim().max(80).default(''),
  unitsPerPack: z.number().int().positive('Unidades por empaque debe ser > 0').default(1),
  priceSoles: z.number().nonnegative('Precio no puede ser negativo'),
  averageCostSoles: z.number().nonnegative('Costo no puede ser negativo').default(0),
  minStock: z.number().int().nonnegative('Stock mínimo no puede ser negativo').default(0),
  optimalStock: z.number().int().nonnegative('Stock óptimo no puede ser negativo').default(0),
  barcode: optionalBarcodeSchema,
  active: z.boolean().default(true),
});

export type CatalogImportRow = z.infer<typeof catalogImportRowSchema>;
export type ExistingProductPolicy = 'omitir' | 'actualizar' | 'cancelar';

export const initialStockImportRowSchema = z.object({
  rowNumber: z.number().int().positive(),
  sku: skuCodeSchema,
  quantity: z.number().int().positive('La existencia inicial debe ser mayor a cero'),
  unitCostSoles: z.number().nonnegative('El costo no puede ser negativo'),
  lotCode: z.string().trim().max(64).optional(),
  expiresAt: z.string().optional(),
});

export type InitialStockImportRow = z.infer<typeof initialStockImportRowSchema>;

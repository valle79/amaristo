import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';

type Row = Record<string, unknown>;

interface ProductSeed {
  id: string;
  category: string;
  name: string;
  brand: string;
  active: boolean;
}

interface SkuSeed {
  id: string;
  productId: string;
  variant: string;
  presentation: string;
  unitsPerPack: number;
  code: string;
  priceCents: number;
  averageCostCents: number;
  minStock: number;
  optimalStock: number;
  active: boolean;
  sourceRow?: number;
  sourceSheet?: string;
  notes?: string;
}

interface ReviewRow {
  sourceSheet: string;
  sourceRow: number;
  sku: string;
  name: string;
  reason: string;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../../../..');
const inputPath = path.join(repoRoot, 'docs', 'insumos', 'catalogo_comercial_amaristo_actualizado2.xlsx');
const outputSeedPath = path.join(repoRoot, 'apps', 'web', 'src', 'data', 'seed', 'catalogo.json');
const outputReviewPath = path.join(repoRoot, 'docs', 'revision-catalogo.csv');
const NON_CATEGORY_SHEETS = new Set(['LEEME', 'REVISION', 'CONTROL']);

function asString(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function asNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const normalized = String(value).replace(',', '.').replace(/[^0-9.-]/g, '');
  if (!normalized) return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

function normKey(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function getCell(row: Row, keys: string[]): unknown {
  for (const key of keys) {
    if (key in row) return row[key];
  }
  const normalized = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) normalized.set(normKey(k), v);
  for (const key of keys) {
    const found = normalized.get(normKey(key));
    if (found !== undefined) return found;
  }
  return undefined;
}

function toCents(soles: number): number {
  return Math.round((soles + Number.EPSILON) * 100);
}

function csvEscape(value: string | number): string {
  const s = String(value);
  if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function parseUnitsPerPack(presentation: string, content: string): number {
  const text = `${presentation} ${content}`.toUpperCase();
  const match = text.match(/X\s*(\d+)/);
  return match ? Number(match[1]) : 1;
}

function main(): void {
  if (!fs.existsSync(inputPath)) {
    throw new Error(`No se encontro el archivo de catalogo: ${inputPath}`);
  }

  const workbook = XLSX.read(fs.readFileSync(inputPath), { type: 'buffer' });
  const products: ProductSeed[] = [];
  const skus: SkuSeed[] = [];
  const review: ReviewRow[] = [];
  const productIndex = new Map<string, string>();
  const seenSku = new Map<string, string>();
  const seenProductKey = new Map<string, string>();
  let processedRows = 0;

  for (const sheetName of workbook.SheetNames) {
    if (NON_CATEGORY_SHEETS.has(sheetName)) continue;
    const rows = XLSX.utils.sheet_to_json<Row>(workbook.Sheets[sheetName], { defval: '' });
    rows.forEach((row, index) => {
      const sourceRow = index + 2;
      const skuCode = asString(getCell(row, ['SKU / Codigo', 'SKU Codigo', 'SKU', 'Codigo']));
      const name = asString(getCell(row, ['Producto', 'Nombre']));
      const brand = asString(getCell(row, ['Marca']));
      const category = asString(getCell(row, ['Categoria', 'Category'])) || sheetName.replace(/^\d+\s+/, '');
      const variant = asString(getCell(row, ['Variante']));
      const content = asString(getCell(row, ['Contenido / cantidad', 'Contenido cantidad', 'Contenido']));
      const basePresentation = asString(getCell(row, ['Presentacion', 'Presentación']));
      const unit = asString(getCell(row, ['Unidad de medida', 'Unidad'])) || 'unidad';
      const costSoles = asNumber(getCell(row, ['Costo unitario (S/)', 'Costo unitario S/', 'Costo unitario', 'Costo']));
      const priceSoles = asNumber(getCell(row, ['Precio de venta (S/)', 'Precio de venta S/', 'Precio de venta', 'Precio']));
      const stock = asNumber(getCell(row, ['Stock inicial', 'Stock actual', 'Stock']));
      const statusRaw = asString(getCell(row, ['Estado del registro', 'Estado']));
      const notes = asString(getCell(row, ['Observaciones / fuente', 'Observaciones fuente', 'Notas', 'Observacion']));

      const isEmpty = [skuCode, name, brand, category, basePresentation].every((v) => !v);
      if (isEmpty) return;
      processedRows += 1;

      const reasons: string[] = [];
      if (!skuCode) reasons.push('SKU faltante');
      if (!name) reasons.push('Nombre faltante');
      if (!brand) reasons.push('Marca faltante');
      if (!basePresentation) reasons.push('Presentacion faltante; marcada POR CONFIRMAR');
      if (costSoles === null) reasons.push('Costo faltante o invalido; se asumio 0');
      if (priceSoles === null) reasons.push('Precio faltante o invalido; se asumio 0');
      if (stock === null) reasons.push('Stock inicial faltante o invalido; se asumio 0');
      if (statusRaw.toLowerCase().includes('demo')) reasons.push('Registro marcado como DEMO/NO REAL en origen');

      const presentation = basePresentation || 'POR CONFIRMAR';
      const unitsPerPack = parseUnitsPerPack(basePresentation, content);
      const code = skuCode || `SIN-SKU-${sheetName}-${sourceRow}`;
      const existingSku = seenSku.get(code);
      if (existingSku) reasons.push(`SKU duplicado (tambien en ${existingSku})`);
      else seenSku.set(code, `${sheetName} fila ${sourceRow}`);

      const productKey = `${normKey(name)}|${normKey(brand)}|${normKey(category)}|${normKey(variant)}|${normKey(presentation)}|${unitsPerPack}`;
      let productId = productIndex.get(productKey);
      if (!productId) {
        const duplicateOf = seenProductKey.get(productKey);
        if (duplicateOf) reasons.push(`Producto duplicado segun criterio de unicidad (${duplicateOf})`);
        productId = `prd_${normKey(name).replace(/ /g, '_')}_${normKey(brand).replace(/ /g, '_')}_${products.length + 1}`;
        productIndex.set(productKey, productId);
        seenProductKey.set(productKey, `${sheetName} fila ${sourceRow}`);
        products.push({ id: productId, category, name: name || 'Producto sin nombre', brand: brand || 'Marca no indicada', active: true });
      }

      const priceCents = toCents(priceSoles ?? 0);
      const costCents = toCents(costSoles ?? 0);
      skus.push({
        id: `sku_${code.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        productId,
        variant: variant || 'Original',
        presentation,
        unitsPerPack,
        code,
        priceCents,
        averageCostCents: costCents,
        minStock: 12,
        optimalStock: 60,
        active: true,
        sourceRow,
        sourceSheet: sheetName,
        notes: notes || undefined,
      });

      review.push({ sourceSheet: sheetName, sourceRow, sku: code, name: name || 'Producto sin nombre', reason: reasons.join('; ') || 'Sin observaciones' });
    });
  }

  fs.mkdirSync(path.dirname(outputSeedPath), { recursive: true });
  fs.writeFileSync(outputSeedPath, JSON.stringify({ generatedAt: new Date().toISOString(), totalRows: processedRows, products, skus }, null, 2), 'utf8');

  const header = ['sourceSheet', 'sourceRow', 'sku', 'name', 'reason'];
  const csv = [header.join(','), ...review.map((r) => [r.sourceSheet, r.sourceRow, r.sku, r.name, r.reason].map(csvEscape).join(','))].join('\n');
  fs.writeFileSync(outputReviewPath, csv + '\n', 'utf8');

  console.log(`Catalogo procesado: ${processedRows} filas.`);
  console.log(`Productos: ${products.length}. SKU: ${skus.length}. Revision: ${review.length}.`);
  if (processedRows !== 450) {
    throw new Error(`Se esperaban 450 filas de productos y se procesaron ${processedRows}.`);
  }
}

main();

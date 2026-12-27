import * as XLSX from 'xlsx';
import {
  type CatalogImportRow,
  type ImportPreview,
  type InitialStockImportRow,
  type InitialStockPreview,
  type Product,
  type Sku,
} from '@amaristo/domain';

export const INITIAL_STOCK_HEADERS = ['SKU', 'Cantidad', 'Costo unitario', 'Lote', 'Vencimiento'] as const;

const HEADER_ALIASES: Record<string, string> = {
  sku: 'SKU',
  codigo: 'SKU',
  'codigo (opcional)': 'SKU',
  'codigo sku': 'SKU',
  'codigo producto': 'SKU',
  'codigo de producto': 'SKU',
  cod: 'SKU',
  producto: 'Producto',
  nombre: 'Producto',
  'nombre del producto': 'Producto',
  descripcion: 'Producto',
  'descripcion del producto': 'Producto',
  articulo: 'Producto',
  item: 'Producto',
  marca: 'Marca',
  fabricante: 'Marca',
  categoria: 'Categoría',
  rubro: 'Categoría',
  linea: 'Categoría',
  familia: 'Categoría',
  presentacion: 'Presentación',
  formato: 'Presentación',
  envase: 'Presentación',
  capacidad: 'Presentación',
  tamano: 'Presentación',
  variante: 'Variante',
  'unidades por empaque': 'Unidades por empaque',
  'unidades/empaque': 'Unidades por empaque',
  'unidades por paquete': 'Unidades por empaque',
  precio: 'Precio',
  'precio lista': 'Precio',
  'precio de lista': 'Precio',
  'precio de venta': 'Precio',
  'precio venta': 'Precio',
  'precio unitario': 'Precio',
  pvp: 'Precio',
  'costo promedio': 'Costo promedio',
  costo: 'Costo promedio',
  'stock minimo': 'Stock mínimo',
  minimo: 'Stock mínimo',
  'stock optimo': 'Stock óptimo',
  optimo: 'Stock óptimo',
  'codigo de barras': 'Código de barras',
  'codigo de barras (opcional)': 'Código de barras',
  barcode: 'Código de barras',
  ean: 'Código de barras',
  barras: 'Código de barras',
  'cod barras': 'Código de barras',
  'codigo barras': 'Código de barras',
  estado: 'Estado',
  activo: 'Estado',
  cantidad: 'Cantidad',
  stock: 'Cantidad',
  existencia: 'Cantidad',
  existencias: 'Cantidad',
  'cantidad inicial': 'Cantidad',
  'cantidad en almacen': 'Cantidad',
  'stock actual': 'Cantidad',
  'stock inicial': 'Cantidad',
  'costo unitario': 'Costo unitario',
  'costo de compra': 'Costo unitario',
  lote: 'Lote',
  vencimiento: 'Vencimiento',
  'fecha de vencimiento': 'Vencimiento',
};

const HEADER_HINTS = new Set(['SKU', 'Producto', 'Marca', 'Categoría', 'Presentación', 'Precio', 'Cantidad']);

function normalizeHeader(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function canonicalHeader(value: string): string {
  const normalized = normalizeHeader(value);
  return HEADER_ALIASES[normalized] ?? value.trim();
}

export interface ParsedSheet {
  headers: string[];
  rawRows: Record<string, unknown>[];
  sheetNames: string[];
  sheetName: string;
}

export function parseWorkbookBytes(bytes: ArrayBuffer): ParsedSheet {
  const wb = XLSX.read(bytes, { type: 'array' });
  return extractSheet(wb);
}

export function parseCsvText(text: string): ParsedSheet {
  const wb = XLSX.read(text, { type: 'string' });
  return extractSheet(wb);
}

function scoreHeaderRow(cells: unknown[]): number {
  return cells
    .map((cell) => canonicalHeader(String(cell ?? '')))
    .filter((header) => HEADER_HINTS.has(header)).length;
}

function extractSheet(wb: XLSX.WorkBook): ParsedSheet {
  if (wb.SheetNames.length === 0) throw new Error('El archivo no contiene hojas de datos');

  let best: { score: number; sheetName: string; headerIndex: number; matrix: unknown[][] } | null = null;
  for (const sheetName of wb.SheetNames) {
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheetName], {
      header: 1,
      defval: '',
      raw: false,
    });
    const limit = Math.min(matrix.length, 20);
    for (let index = 0; index < limit; index += 1) {
      const score = scoreHeaderRow(matrix[index] ?? []);
      if (!best || score > best.score) best = { score, sheetName, headerIndex: index, matrix };
    }
  }

  if (!best || best.score < 2) {
    throw new Error('No encontramos las columnas del producto. Descargue la plantilla, complete Producto, Marca, Categoría y Precio, y vuelva a cargarla.');
  }

  const headerCells = (best.matrix[best.headerIndex] ?? []).map((cell) => canonicalHeader(String(cell ?? '')));
  const rawRows: Record<string, unknown>[] = [];
  for (let index = best.headerIndex + 1; index < best.matrix.length; index += 1) {
    const line = best.matrix[index] ?? [];
    if (line.every((cell) => String(cell ?? '').trim() === '')) continue;
    const row: Record<string, unknown> = {};
    headerCells.forEach((header, column) => {
      if (!header) return;
      row[header] = line[column] ?? '';
    });
    row.__fila = index + 1;
    rawRows.push(row);
  }

  return {
    headers: [...new Set(headerCells.filter(Boolean))],
    rawRows,
    sheetNames: wb.SheetNames,
    sheetName: best.sheetName,
  };
}

export async function readCatalogFile(file: File): Promise<ParsedSheet> {
  const isCsv = /\.csv$/i.test(file.name);
  if (isCsv) {
    const text = await file.text();
    return parseCsvText(text);
  }
  return parseWorkbookBytes(await file.arrayBuffer());
}

function parseNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  const text = String(value ?? '').trim();
  if (!text) return Number.NaN;
  const match = text.match(/-?\d[\d.,]*/);
  if (!match) return Number.NaN;
  let numeric = match[0];
  if (numeric.includes(',') && numeric.includes('.')) numeric = numeric.replace(/,/g, '');
  else if (numeric.includes(',')) numeric = numeric.replace(',', '.');
  return Number(numeric);
}

function blankNumber(value: unknown, fallback: number): number {
  if (value === '' || value === undefined || value === null) return fallback;
  const parsed = parseNumber(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function generateSku(name: string, used: Set<string>): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
  const root = base.length >= 3 ? base : 'PROD';
  let candidate = root;
  let suffix = 0;
  while (used.has(candidate)) {
    suffix += 1;
    const tail = `-${suffix}`;
    candidate = `${root.slice(0, 32 - tail.length)}${tail}`;
  }
  used.add(candidate);
  return candidate;
}

function isExampleRow(name: string, sku: string): boolean {
  return /borrar esta fila/i.test(name) || sku.toUpperCase() === 'AM-EJEMPLO';
}

export interface CatalogStockHint {
  rowNumber: number;
  sku: string;
  quantity: number;
  unitCostSoles: number;
}

export interface PreparedCatalogImport {
  rows: CatalogImportRow[];
  stock: CatalogStockHint[];
  skippedExamples: number;
  ignoredBarcodes: number;
  generatedSkus: number;
}

export function prepareCatalogImport(
  rawRows: Record<string, unknown>[],
  existingCodes: string[] = [],
): PreparedCatalogImport {
  const used = new Set(existingCodes.map((code) => code.trim().toUpperCase()).filter(Boolean));
  const rows: CatalogImportRow[] = [];
  const stock: CatalogStockHint[] = [];
  let skippedExamples = 0;
  let ignoredBarcodes = 0;
  let generatedSkus = 0;

  rawRows.forEach((row, index) => {
    const name = String(getField(row, 'Producto') ?? '').trim();
    let sku = String(getField(row, 'SKU') ?? '').trim();
    if (!name && !sku) return;
    if (isExampleRow(name, sku)) {
      skippedExamples += 1;
      return;
    }

    if (!sku && name) {
      sku = generateSku(name, used);
      generatedSkus += 1;
    } else if (sku) {
      used.add(sku.toUpperCase());
    }

    const barcodeRaw = String(getField(row, 'Código de barras') ?? '').replace(/\D/g, '');
    let barcode: string | undefined;
    if (barcodeRaw) {
      if (/^\d{8,14}$/.test(barcodeRaw)) barcode = barcodeRaw;
      else ignoredBarcodes += 1;
    }

    const rowNumber = Number(row.__fila) || index + 2;
    const quantity = parseNumber(getField(row, 'Cantidad'));
    const unitCostRaw = getField(row, 'Costo unitario');
    const unitCost = unitCostRaw === '' || unitCostRaw === undefined || unitCostRaw === null
      ? parseNumber(getField(row, 'Costo promedio'))
      : parseNumber(unitCostRaw);

    rows.push({
      rowNumber,
      sku,
      name,
      brand: String(getField(row, 'Marca') ?? '').trim(),
      category: String(getField(row, 'Categoría') ?? '').trim(),
      presentation: String(getField(row, 'Presentación') ?? '').trim() || 'Unidad',
      variant: String(getField(row, 'Variante') ?? '').trim(),
      unitsPerPack: Math.max(1, Math.round(blankNumber(getField(row, 'Unidades por empaque'), 1)) || 1),
      priceSoles: parseNumber(getField(row, 'Precio')),
      averageCostSoles: Math.max(0, blankNumber(getField(row, 'Costo promedio'), 0)),
      minStock: Math.max(0, Math.round(blankNumber(getField(row, 'Stock mínimo'), 0))),
      optimalStock: Math.max(0, Math.round(blankNumber(getField(row, 'Stock óptimo'), 0))),
      barcode,
      active: parseBoolean(getField(row, 'Estado')),
    });

    if (Number.isFinite(quantity) && quantity > 0) {
      stock.push({
        rowNumber,
        sku,
        quantity: Math.round(quantity),
        unitCostSoles: Number.isFinite(unitCost) && unitCost > 0 ? unitCost : Math.max(0, blankNumber(getField(row, 'Costo promedio'), 0)),
      });
    }
  });

  return { rows, stock, skippedExamples, ignoredBarcodes, generatedSkus };
}

function parseBoolean(value: unknown): boolean {
  const text = String(value ?? '').trim().toLowerCase();
  return !['inactivo', 'no', 'false', '0', 'desactivado', 'x'].includes(text);
}

function parseOptionalDate(value: unknown): string | undefined {
  const text = String(value ?? '').trim();
  if (!text) return undefined;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? text : date.toISOString();
}

function getField(row: Record<string, unknown>, canonical: string): unknown {
  const entry = Object.entries(row).find(([k]) => canonicalHeader(k) === canonical);
  return entry?.[1];
}

export function validateHeaders(
  headers: string[],
  required: readonly string[],
): string[] {
  const present = new Set(headers.map(canonicalHeader));
  return required.filter((h) => !present.has(h));
}

export function mapCatalogRows(rawRows: Record<string, unknown>[]): CatalogImportRow[] {
  return prepareCatalogImport(rawRows).rows;
}

export function mapInitialStockRows(rawRows: Record<string, unknown>[]): InitialStockImportRow[] {
  return rawRows.map((row, index) => ({
    rowNumber: Number(row.__fila) || index + 2,
    sku: String(getField(row, 'SKU') ?? '').trim(),
    quantity: parseNumber(getField(row, 'Cantidad')),
    unitCostSoles: parseNumber(getField(row, 'Costo unitario')),
    lotCode: String(getField(row, 'Lote') ?? '').trim() || undefined,
    expiresAt: parseOptionalDate(getField(row, 'Vencimiento')),
  }));
}

export function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function workbookFromRows(headers: string[], rows: (string | number)[][]): XLSX.WorkBook {
  const data = [headers, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = headers.map((h) => ({ wch: Math.max(14, Math.min(42, h.length + 4)) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Datos');
  return wb;
}

export function downloadXlsx(
  headers: string[],
  rows: (string | number)[][],
  fileName: string,
): void {
  const wb = workbookFromRows(headers, rows);
  const bytes = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  triggerDownload(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), fileName);
}

export function downloadCsv(
  headers: string[],
  rows: (string | number)[][],
  fileName: string,
): void {
  const wb = workbookFromRows(headers, rows);
  const csv = XLSX.write(wb, { bookType: 'csv', type: 'string' });
  triggerDownload(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), fileName);
}

function latin1Bytes(text: string): number[] {
  return Array.from(text, (ch) => {
    const code = ch.charCodeAt(0);
    return code <= 255 ? code : 63;
  });
}

function pdfEscape(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function truncate(text: string, maxChars: number): string {
  return text.length <= maxChars ? text : text.slice(0, Math.max(0, maxChars - 1)) + '…';
}

export function buildPdf(
  title: string,
  headers: string[],
  rows: (string | number)[][],
): Blob {
  const pageWidth = 841.89;
  const pageHeight = 595.28;
  const margin = 36;
  const usable = pageWidth - margin * 2;
  const colCount = Math.max(1, headers.length);
  const colWidth = usable / colCount;
  const maxChars = Math.max(8, Math.floor(colWidth / 4.6));
  const linesPerPage = Math.floor((pageHeight - 100) / 15);
  const pages: string[][] = [];
  for (let i = 0; i < rows.length; i += linesPerPage) {
    pages.push(rows.slice(i, i + linesPerPage).map((r) =>
      headers.map((_, c) => pdfEscape(truncate(String(r[c] ?? ''), maxChars))).join(' | '),
    ));
  }
  if (pages.length === 0) pages.push([]);

  const objects: Uint8Array[] = [];
  const addObject = (body: string | Uint8Array): number => {
    objects.push(typeof body === 'string' ? new Uint8Array(latin1Bytes(body)) : body);
    return objects.length;
  };

  const fontId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const pagesId = objects.length + 1;
  addObject('');
  const pageIds: number[] = [];

  for (const pageRows of pages) {
    const lines: string[] = [];
    lines.push(`BT /F1 13 Tf ${margin} ${pageHeight - 48} Td (${pdfEscape(title)}) Tj ET`);
    lines.push(`BT /F1 8 Tf ${margin} ${pageHeight - 64} Td (${pdfEscape(headers.join(' | '))}) Tj ET`);
    lines.push(`0.85 0.85 0.85 RG ${margin} ${pageHeight - 70} m ${pageWidth - margin} ${pageHeight - 70} l S`);
    pageRows.forEach((line, index) => {
      const y = pageHeight - 86 - index * 15;
      lines.push(`BT /F1 8 Tf ${margin} ${y} Td (${line}) Tj ET`);
    });
    const stream = new Uint8Array(latin1Bytes(lines.join('\n') + '\n'));
    const contentId = addObject(new Uint8Array([
      ...latin1Bytes(`<< /Length ${stream.length} >>\nstream\n`),
      ...stream,
      ...latin1Bytes('endstream'),
    ]));
    const pageId = objects.length + 1;
    addObject(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] ` +
      `/Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    pageIds.push(pageId);
  }

  objects[pagesId - 1] = new Uint8Array(latin1Bytes(
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`,
  ));
  const catalogId = addObject(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  const chunks: Uint8Array[] = [];
  let offset = 0;
  const push = (bytes: Uint8Array | string): void => {
    const arr = typeof bytes === 'string' ? new Uint8Array(latin1Bytes(bytes)) : bytes;
    chunks.push(arr);
    offset += arr.length;
  };
  push('%PDF-1.4\n');
  const offsets: number[] = [0];
  objects.forEach((obj, index) => {
    offsets.push(offset);
    push(`${index + 1} 0 obj\n`);
    push(obj);
    push('\nendobj\n');
  });
  const xrefOffset = offset;
  push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= objects.length; i++) {
    push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  push(`trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const result = new Uint8Array(total);
  let cursor = 0;
  for (const chunk of chunks) {
    result.set(chunk, cursor);
    cursor += chunk.length;
  }
  return new Blob([result], { type: 'application/pdf' });
}

export function downloadPdf(
  title: string,
  headers: string[],
  rows: (string | number)[][],
  fileName: string,
): void {
  triggerDownload(buildPdf(title, headers, rows), fileName);
}

export interface CatalogExportColumn {
  key: string;
  label: string;
  getValue: (ctx: {
    sku: Sku;
    product: Product;
    stock: number;
    activeLots: number;
  }) => string | number;
}

export const CATALOG_EXPORT_COLUMNS: CatalogExportColumn[] = [
  { key: 'code', label: 'SKU', getValue: ({ sku }) => sku.code },
  { key: 'name', label: 'Producto', getValue: ({ product }) => product.name },
  { key: 'brand', label: 'Marca', getValue: ({ product }) => product.brand },
  { key: 'category', label: 'Categoría', getValue: ({ product }) => product.category },
  { key: 'presentation', label: 'Presentación', getValue: ({ sku }) => sku.presentation },
  { key: 'variant', label: 'Variante', getValue: ({ sku }) => sku.variant },
  { key: 'unitsPerPack', label: 'Unidades por empaque', getValue: ({ sku }) => sku.unitsPerPack },
  { key: 'barcode', label: 'Código de barras', getValue: ({ sku }) => sku.barcode ?? '' },
  { key: 'stock', label: 'Stock actual', getValue: ({ stock }) => stock },
  { key: 'minStock', label: 'Stock mínimo', getValue: ({ sku }) => sku.minStock },
  { key: 'optimalStock', label: 'Stock óptimo', getValue: ({ sku }) => sku.optimalStock },
  { key: 'averageCost', label: 'Costo promedio (S/)', getValue: ({ sku }) => (sku.averageCostCents / 100).toFixed(2) },
  { key: 'price', label: 'Precio lista (S/)', getValue: ({ sku }) => (sku.priceCents / 100).toFixed(2) },
  { key: 'active', label: 'Estado', getValue: ({ product, sku }) => product.active && sku.active ? 'Activo' : 'Inactivo' },
  { key: 'activeLots', label: 'Lotes activos', getValue: ({ activeLots }) => activeLots },
];

const PRODUCT_TEMPLATE_HEADERS = [
  'Código (opcional)',
  'Producto',
  'Marca',
  'Categoría',
  'Presentación',
  'Precio',
  'Costo',
  'Cantidad en almacén',
  'Código de barras',
];

export function downloadTemplate(format: 'xlsx' | 'csv' = 'xlsx'): void {
  const example = ['', 'EJEMPLO borrar esta fila', 'Marca Demo', 'Cervezas', 'Botella 620 ml', 8.5, 5.2, 24, ''];
  if (format === 'csv') {
    downloadCsv(PRODUCT_TEMPLATE_HEADERS, [example], 'plantilla-productos-amaristo.csv');
    return;
  }

  const guide = XLSX.utils.aoa_to_sheet([
    ['Cómo cargar productos'],
    [''],
    ['1. Complete la hoja Productos. Una fila por producto.'],
    ['2. Obligatorio: Producto, Marca, Categoría y Precio.'],
    ['3. El código puede quedar vacío. El sistema lo crea.'],
    ['4. Si Presentación queda vacía, se guarda como Unidad.'],
    ['5. Cantidad en almacén es opcional. Si la escribe, también entra el stock.'],
    ['6. Borre la fila de ejemplo antes de importar.'],
    ['7. Precio y costo van en soles. Ejemplo: 12.50'],
    ['8. También se aceptan columnas como Descripción, Código, Stock o PVP.'],
  ]);
  guide['!cols'] = [{ wch: 88 }];
  const products = XLSX.utils.aoa_to_sheet([PRODUCT_TEMPLATE_HEADERS, example]);
  products['!cols'] = PRODUCT_TEMPLATE_HEADERS.map((header) => ({ wch: Math.max(18, header.length + 2) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, products, 'Productos');
  XLSX.utils.book_append_sheet(wb, guide, 'Como llenar');
  const bytes = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  triggerDownload(
    new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    'plantilla-productos-amaristo.xlsx',
  );
}

export function downloadInitialStockTemplate(format: 'xlsx' | 'csv'): void {
  const example = ['AM-01-001', 24, 7.5, 'L-2026-01', '2027-06-30'];
  if (format === 'csv') downloadCsv([...INITIAL_STOCK_HEADERS], [example], 'plantilla-existencias-iniciales.csv');
  else downloadXlsx([...INITIAL_STOCK_HEADERS], [example], 'plantilla-existencias-iniciales.xlsx');
}

export function downloadImportReport(preview: ImportPreview): void {
  const headers = ['Fila', 'SKU', 'Producto', 'Estado', 'Motivos'];
  const rows = preview.rows.map((r) => [
    r.rowNumber,
    r.code,
    r.name,
    r.status,
    r.messages.join('; '),
  ]);
  downloadXlsx(headers, rows, 'reporte-importacion-catalogo.xlsx');
}

export function downloadInitialStockReport(preview: InitialStockPreview): void {
  const headers = ['Fila', 'SKU', 'Cantidad', 'Estado', 'Motivos'];
  const rows = preview.rows.map((r) => [
    r.rowNumber,
    r.row.sku,
    r.row.quantity,
    r.status,
    r.messages.join('; '),
  ]);
  downloadXlsx(headers, rows, 'reporte-existencias-iniciales.xlsx');
}

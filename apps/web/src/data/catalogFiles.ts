import * as XLSX from 'xlsx';
import {
  CATALOG_IMPORT_HEADERS,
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
  'código': 'SKU',
  'codigo sku': 'SKU',
  producto: 'Producto',
  nombre: 'Producto',
  'nombre del producto': 'Producto',
  marca: 'Marca',
  categoria: 'Categoría',
  'categoría': 'Categoría',
  presentacion: 'Presentación',
  'presentación': 'Presentación',
  variante: 'Variante',
  'unidades por empaque': 'Unidades por empaque',
  'unidades/empaque': 'Unidades por empaque',
  'unidades por paquete': 'Unidades por empaque',
  precio: 'Precio',
  'precio lista': 'Precio',
  'precio de venta': 'Precio',
  'costo promedio': 'Costo promedio',
  'costo': 'Costo promedio',
  'stock minimo': 'Stock mínimo',
  'stock mínimo': 'Stock mínimo',
  'minimo': 'Stock mínimo',
  'mínimo': 'Stock mínimo',
  'stock optimo': 'Stock óptimo',
  'stock óptimo': 'Stock óptimo',
  'optimo': 'Stock óptimo',
  'óptimo': 'Stock óptimo',
  'codigo de barras': 'Código de barras',
  'código de barras': 'Código de barras',
  'barcode': 'Código de barras',
  estado: 'Estado',
  activo: 'Estado',
  cantidad: 'Cantidad',
  'costo unitario': 'Costo unitario',
  lote: 'Lote',
  vencimiento: 'Vencimiento',
  'fecha de vencimiento': 'Vencimiento',
};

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

function extractSheet(wb: XLSX.WorkBook): ParsedSheet {
  const sheetName = wb.SheetNames.find((n) => /catalogo|catálogo|inventario/i.test(n)) ?? wb.SheetNames[0];
  if (!sheetName) throw new Error('El archivo no contiene hojas de datos');
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], {
    defval: '',
    raw: false,
  });
  const headers = rows.length > 0 ? Object.keys(rows[0]).map(canonicalHeader) : [];
  return { headers, rawRows: rows, sheetNames: wb.SheetNames, sheetName };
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
  const text = String(value ?? '').trim().replace(/[S/$\s]/g, '');
  if (!text) return Number.NaN;
  const normalized = text.includes(',') && text.includes('.')
    ? text.replace(/,/g, '')
    : text.replace(',', '.');
  return Number(normalized);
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
  return rawRows.map((row, index) => ({
    rowNumber: index + 2,
    sku: String(getField(row, 'SKU') ?? '').trim(),
    name: String(getField(row, 'Producto') ?? '').trim(),
    brand: String(getField(row, 'Marca') ?? '').trim(),
    category: String(getField(row, 'Categoría') ?? '').trim(),
    presentation: String(getField(row, 'Presentación') ?? '').trim(),
    variant: String(getField(row, 'Variante') ?? '').trim(),
    unitsPerPack: parseNumber(getField(row, 'Unidades por empaque')),
    priceSoles: parseNumber(getField(row, 'Precio')),
    averageCostSoles: (() => {
      const raw = getField(row, 'Costo promedio');
      return raw === '' || raw === undefined || raw === null ? 0 : parseNumber(raw);
    })(),
    minStock: (() => {
      const raw = getField(row, 'Stock mínimo');
      return raw === '' || raw === undefined || raw === null ? 0 : parseNumber(raw);
    })(),
    optimalStock: (() => {
      const raw = getField(row, 'Stock óptimo');
      return raw === '' || raw === undefined || raw === null ? 0 : parseNumber(raw);
    })(),
    barcode: String(getField(row, 'Código de barras') ?? '').trim() || undefined,
    active: parseBoolean(getField(row, 'Estado')),
  }));
}

export function mapInitialStockRows(rawRows: Record<string, unknown>[]): InitialStockImportRow[] {
  return rawRows.map((row, index) => ({
    rowNumber: index + 2,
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

export function downloadTemplate(format: 'xlsx' | 'csv'): void {
  const example = [
    'AM-NEW-001', 'Cerveza ejemplo', 'Marca Demo', 'Cervezas', 'Botella 330 ml',
    'Six pack', 6, 12.5, 7.2, 10, 24, '', 'Activo',
  ];
  if (format === 'csv') downloadCsv([...CATALOG_IMPORT_HEADERS], [example], 'plantilla-importacion-catalogo.csv');
  else downloadXlsx([...CATALOG_IMPORT_HEADERS], [example], 'plantilla-importacion-catalogo.xlsx');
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

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toErrorMessage } from '@/services/api/api-error';
import { catalogService } from '@/services/catalog.service';
import {
  downloadTemplate,
  prepareCatalogImport,
  readCatalogFile,
  validateHeaders,
  type CatalogStockHint,
} from '@/data/catalogFiles';
import type { CatalogImportRow } from '@amaristo/domain';
import type { ImportPreviewResponse, ImportRequest, Role } from '@/types/api';
import { Button, Modal } from '@/ui/Kit';
import styles from './Inventario.module.css';

const REQUIRED_HEADERS = ['Producto', 'Marca', 'Categoría', 'Precio'] as const;

function makeRequest(rows: CatalogImportRow[], updateExisting: boolean): ImportRequest {
  return {
    rows,
    policy: updateExisting ? 'actualizar' : 'omitir',
    allowNewCategoriesAndBrands: true,
  };
}

async function loadSkuIdByCode(): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  let page = 0;
  for (;;) {
    const response = await catalogService.listSkus({ page, size: 100 });
    for (const sku of response.content) map.set(sku.code.toUpperCase(), sku.id);
    if (response.last || response.content.length === 0) break;
    page += 1;
  }
  return map;
}

export function ImportCatalogModal({ products: _products, skus, movements: _movements, role: _role, onClose, onDone }: {
  products: unknown[];
  skus: Array<{ code: string }>;
  movements: unknown[];
  role: Role;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<CatalogImportRow[]>([]);
  const [stockHints, setStockHints] = useState<CatalogStockHint[]>([]);
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);
  const [updateExisting, setUpdateExisting] = useState(false);
  const [error, setError] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [dragging, setDragging] = useState(false);

  const runPreview = async (nextRows: CatalogImportRow[], nextUpdate: boolean) => {
    setPreviewing(true);
    setError('');
    try {
      const result = await catalogService.previewImport(makeRequest(nextRows, nextUpdate));
      setPreview(result);
    } catch (e) {
      setPreview(null);
      setError(toErrorMessage(e));
    } finally {
      setPreviewing(false);
    }
  };

  useEffect(() => {
    if (rows.length > 0) void runPreview(rows, updateExisting);
  }, [updateExisting]);

  const loadFile = async (file: File) => {
    setError('');
    setPreview(null);
    setRows([]);
    setStockHints([]);
    setFileName(file.name);
    try {
      const parsed = await readCatalogFile(file);
      const missing = validateHeaders(parsed.headers, REQUIRED_HEADERS);
      if (missing.length > 0) {
        throw new Error(`Faltan columnas obligatorias: ${missing.join(', ')}. Descargue la plantilla para ver el formato correcto.`);
      }
      const prepared = prepareCatalogImport(parsed.rawRows, skus.map((s) => s.code));
      if (prepared.rows.length === 0) {
        throw new Error('El archivo no tiene filas de productos para importar.');
      }
      setRows(prepared.rows);
      setStockHints(prepared.stock);
      await runPreview(prepared.rows, updateExisting);
    } catch (e) {
      setError(toErrorMessage(e));
    }
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void loadFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void loadFile(file);
  };

  const createdCodes = new Set(
    (preview?.rows ?? [])
      .filter((r) => r.status === 'valida' && r.action === 'crear')
      .map((r) => (r.code ?? '').toUpperCase()),
  );
  const pendingStock = stockHints.filter((h) => createdCodes.has(h.sku.toUpperCase()));
  const rejectedRows = (preview?.rows ?? []).filter((r) => r.status === 'rechazada').slice(0, 8);
  const canImport = Boolean(preview) && !preview?.aborted && (preview?.summary.valid ?? 0) > 0
    && !previewing && !importing;

  const handleImport = async () => {
    if (!preview || !canImport) return;
    setImporting(true);
    setError('');
    try {
      const result = await catalogService.applyImport(makeRequest(rows, updateExisting));
      let stockApplied = 0;
      if (pendingStock.length > 0) {
        const skuIdByCode = await loadSkuIdByCode();
        for (const hint of pendingStock) {
          const skuId = skuIdByCode.get(hint.sku.toUpperCase());
          if (!skuId) continue;
          await catalogService.registerMovement({
            skuId,
            type: 'Entrada por compra',
            quantity: hint.quantity,
            unitCostCents: Math.round(hint.unitCostSoles * 100),
            reason: 'Apertura',
            document: fileName || 'IMPORTACION',
            note: 'Existencia inicial desde importación de productos',
          });
          stockApplied += 1;
        }
      }
      await queryClient.invalidateQueries();
      onDone(
        `Importación completada: ${result.created} producto(s) creado(s)` +
        `${result.updated ? `, ${result.updated} actualizado(s)` : ''}` +
        `${result.omitted ? `, ${result.omitted} omitido(s)` : ''}` +
        `${stockApplied ? `, ${stockApplied} apertura(s) de stock` : ''}.`,
      );
      onClose();
    } catch (e) {
      setError(toErrorMessage(e));
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      title="Importar productos"
      description="Sube tu Excel o CSV y el sistema crea los productos y su stock inicial automáticamente."
      onClose={onClose}
      wide
    >
      <div className={styles.root}>
        <div className={styles.steps}>
          <div className={styles.step}>
            <b>1</b>
            <span>Descarga la plantilla y completa <strong>Producto, Marca, Categoría y Precio</strong> (en soles). El código SKU se genera solo; si agregas <strong>Costo</strong> y <strong>Cantidad en almacén</strong>, también entra el stock inicial.</span>
          </div>
          <div className={styles.step}>
            <b>2</b>
            <span>Sube el archivo. Verificamos las filas antes de guardar y te decimos cuántas se crearán.</span>
          </div>
        </div>

        <div className={styles.toolbar}>
          <button type="button" className={styles.btnSecondary} onClick={() => downloadTemplate('xlsx')}>
            Descargar plantilla Excel
          </button>
          <button type="button" className={styles.btnGhost} onClick={() => downloadTemplate('csv')}>
            Descargar plantilla CSV
          </button>
        </div>

        <div
          className={`${styles.dropzone} ${dragging ? styles.dropzoneActive : ''}`}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click(); }}
        >
          {fileName ? (
            <>Archivo cargado: <strong>{fileName}</strong> · Haga clic para elegir otro</>
          ) : (
            <>Haga clic o arrastre su archivo <strong>.xlsx / .csv</strong> aquí</>
          )}
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleInputChange} style={{ display: 'none' }} aria-label="Archivo de productos" />
        </div>

        {previewing && <div className={`${styles.notice} ${styles.noticeWarn}`}>Revisando el archivo…</div>}
        {error && <div className={`${styles.notice} ${styles.noticeError}`} role="alert">{error}</div>}

        {preview && !previewing && (
          <>
            <div className={styles.summaryGrid}>
              <div className={styles.summaryBox}><div className={styles.summaryLabel}>Productos nuevos</div><div className={styles.summaryValue}>{preview.summary.toCreate}</div></div>
              <div className={styles.summaryBox}><div className={styles.summaryLabel}>A actualizar</div><div className={styles.summaryValue}>{preview.summary.toUpdate}</div></div>
              <div className={styles.summaryBox}><div className={styles.summaryLabel}>Ya existen (omitidos)</div><div className={styles.summaryValue}>{preview.summary.omitted}</div></div>
              <div className={styles.summaryBox}><div className={styles.summaryLabel}>Rechazados</div><div className={styles.summaryValue}>{preview.summary.rejected}</div></div>
              <div className={styles.summaryBox}><div className={styles.summaryLabel}>Aperturas de stock</div><div className={styles.summaryValue}>{pendingStock.length}</div></div>
            </div>

            <label className={styles.columnOption}>
              <input
                type="checkbox"
                className={styles.checkbox}
                checked={updateExisting}
                onChange={(e) => setUpdateExisting(e.target.checked)}
              />
              Actualizar productos que ya existen (si no, se omiten)
            </label>

            {rejectedRows.length > 0 && (
              <div className={`${styles.notice} ${styles.noticeWarn}`}>
                <strong>Filas que no se importarán:</strong>
                <ul style={{ margin: '6px 0 0', paddingLeft: 20 }}>
                  {rejectedRows.map((r) => (
                    <li key={r.rowNumber}>Fila {r.rowNumber}: {r.messages.join(' · ') || 'datos inválidos'}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}

        <div className={styles.footerBar}>
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <button type="button" className={styles.btnPrimary} disabled={!canImport} onClick={() => void handleImport()}>
            {importing ? 'Importando…' : `Importar ${preview?.summary.valid ?? 0} fila(s)`}
          </button>
        </div>
      </div>
    </Modal>
  );
}

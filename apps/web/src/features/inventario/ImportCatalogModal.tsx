import { useMemo, useState, type ChangeEvent } from 'react';
import {
  CATALOG_IMPORT_HEADERS,
  previewCatalogImport,
  previewInitialStockImport,
  type ExistingProductPolicy,
  type Movement,
  type Product,
  type Role,
  type Sku,
} from '@amaristo/domain';
import { useImportCatalog, useImportInitialStock } from '@/data/hooks';
import {
  downloadImportReport,
  downloadInitialStockReport,
  downloadInitialStockTemplate,
  downloadTemplate,
  INITIAL_STOCK_HEADERS,
  mapCatalogRows,
  mapInitialStockRows,
  readCatalogFile,
  validateHeaders,
  type ParsedSheet,
} from '@/data/catalogFiles';
import { Button, Modal } from '@/ui/Kit';
import { Pagination, usePagination } from '@/ui/Pagination';
import styles from './Inventario.module.css';

const REQUIRED_CATALOG_HEADERS = ['SKU', 'Producto', 'Marca', 'Categoría', 'Presentación', 'Precio'] as const;
const REQUIRED_STOCK_HEADERS = ['SKU', 'Cantidad', 'Costo unitario'] as const;

type ImportMode = 'catalogo' | 'existencias';
type PreviewFilter = 'todos' | 'validos' | 'rechazados';

export function ImportCatalogModal({ products, skus, movements, role, onClose, onDone }: {
  products: Product[];
  skus: Sku[];
  movements: Movement[];
  role: Role;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [mode, setMode] = useState<ImportMode>('catalogo');
  const [fileName, setFileName] = useState('');
  const [sheet, setSheet] = useState<ParsedSheet | null>(null);
  const [headerErrors, setHeaderErrors] = useState<string[]>([]);
  const [policy, setPolicy] = useState<ExistingProductPolicy>('omitir');
  const [allowNew, setAllowNew] = useState(true);
  const [filter, setFilter] = useState<PreviewFilter>('todos');
  const [error, setError] = useState('');
  const importCatalog = useImportCatalog();
  const importInitialStock = useImportInitialStock();

  const mappedCatalogRows = useMemo(
    () => (sheet && mode === 'catalogo' ? mapCatalogRows(sheet.rawRows) : []),
    [sheet, mode],
  );
  const mappedStockRows = useMemo(
    () => (sheet && mode === 'existencias' ? mapInitialStockRows(sheet.rawRows) : []),
    [sheet, mode],
  );
  const catalogPreview = useMemo(
    () => (mappedCatalogRows.length
      ? previewCatalogImport({
          rows: mappedCatalogRows,
          products,
          skus,
          policy,
          allowNewCategoriesAndBrands: allowNew,
        })
      : null),
    [mappedCatalogRows, products, skus, policy, allowNew],
  );
  const stockPreview = useMemo(
    () => (mappedStockRows.length
      ? previewInitialStockImport({ rows: mappedStockRows, skus, movements })
      : null),
    [mappedStockRows, skus, movements],
  );

  const displayRows = useMemo(() => {
    if (mode === 'catalogo' && catalogPreview) {
      return catalogPreview.rows
        .filter((r) => filter === 'todos'
          || (filter === 'validos' && r.status === 'valida')
          || (filter === 'rechazados' && r.status === 'rechazada'))
        .map((r) => ({
          rowNumber: r.rowNumber,
          code: r.code,
          name: r.name,
          detail: `${r.brand} / ${r.category}`,
          status: r.status,
          messages: r.messages,
        }));
    }
    if (mode === 'existencias' && stockPreview) {
      return stockPreview.rows
        .filter((r) => filter === 'todos'
          || (filter === 'validos' && r.status === 'valida')
          || (filter === 'rechazados' && r.status === 'rechazada'))
        .map((r) => ({
          rowNumber: r.rowNumber,
          code: r.row.sku,
          name: `${r.row.quantity} und.`,
          detail: `Costo S/ ${r.row.unitCostSoles} · Lote ${r.row.lotCode || 'L-APERTURA'}`,
          status: r.status,
          messages: r.messages,
        }));
    }
    return [];
  }, [mode, catalogPreview, stockPreview, filter]);

  const rowsPage = usePagination(displayRows);

  const switchMode = (next: ImportMode) => {
    setMode(next);
    setSheet(null);
    setFileName('');
    setHeaderErrors([]);
    setError('');
    setFilter('todos');
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setError('');
    setSheet(null);
    setHeaderErrors([]);
    if (!file) return;
    try {
      const parsed = await readCatalogFile(file);
      const required = mode === 'catalogo' ? REQUIRED_CATALOG_HEADERS : REQUIRED_STOCK_HEADERS;
      const missing = validateHeaders(parsed.headers, required);
      setFileName(file.name);
      setSheet(parsed);
      setHeaderErrors(missing);
      rowsPage.setPage(1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo leer el archivo');
    }
    event.target.value = '';
  };

  const handleImport = async () => {
    setError('');
    try {
      if (mode === 'catalogo') {
        if (!catalogPreview || headerErrors.length > 0) return;
        const result = await importCatalog.mutateAsync({
          rows: mappedCatalogRows,
          policy,
          allowNewCategoriesAndBrands: allowNew,
          role,
          fileName,
        });
        onDone(
          `Importación de catálogo completada: ${result.applied} registro(s) aplicados` +
          `${result.preview.rejected.length ? `, ${result.preview.rejected.length} rechazado(s)` : ''}.`,
        );
      } else {
        if (!stockPreview || headerErrors.length > 0) return;
        const result = await importInitialStock.mutateAsync({ rows: mappedStockRows, role, fileName });
        onDone(`Existencias iniciales registradas: ${result.applied} movimiento(s) de apertura.`);
      }
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar la importación');
    }
  };

  const isPending = importCatalog.isPending || importInitialStock.isPending;
  const canImport = Boolean(sheet) && headerErrors.length === 0 && !isPending
    && (mode === 'catalogo'
      ? (catalogPreview?.valid.length ?? 0) > 0
      : (stockPreview?.valid.length ?? 0) > 0)
    && !(mode === 'catalogo' && catalogPreview?.aborted);

  return (
    <Modal
      title="Importar inventario"
      description="Archivos XLSX o CSV con validación previa, detección de duplicados y carga transaccional."
      onClose={onClose}
      wide
    >
      <div className={styles.root}>
        <div className={styles.tabs}>
          <button type="button" className={`${styles.tab} ${mode === 'catalogo' ? styles.tabActive : ''}`} onClick={() => switchMode('catalogo')}>
            Catálogo de productos
          </button>
          <button type="button" className={`${styles.tab} ${mode === 'existencias' ? styles.tabActive : ''}`} onClick={() => switchMode('existencias')}>
            Existencias iniciales (apertura)
          </button>
        </div>

        <div className={styles.toolbar}>
          <label className={styles.btnSecondary} style={{ cursor: 'pointer' }}>
            Seleccionar archivo XLSX / CSV
            <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => void handleFile(e)} style={{ display: 'none' }} aria-label="Archivo de importación" />
          </label>
          <button type="button" className={styles.btnGhost} onClick={() => downloadTemplate('xlsx')}>
            Plantilla XLSX
          </button>
          <button type="button" className={styles.btnGhost} onClick={() => downloadTemplate('csv')}>
            Plantilla CSV
          </button>
          {mode === 'existencias' && <>
            <button type="button" className={styles.btnGhost} onClick={() => downloadInitialStockTemplate('xlsx')}>
              Plantilla existencias XLSX
            </button>
            <button type="button" className={styles.btnGhost} onClick={() => downloadInitialStockTemplate('csv')}>
              Plantilla existencias CSV
            </button>
          </>}
          {fileName && <span className={styles.muted}>Archivo: <strong>{fileName}</strong></span>}
        </div>

        {error && <div className={`${styles.notice} ${styles.noticeError}`} role="alert">{error}</div>}

        {headerErrors.length > 0 && (
          <div className={`${styles.notice} ${styles.noticeError}`} role="alert">
            Encabezados obligatorios faltantes: <strong>{headerErrors.join(', ')}</strong>.
            Encabezados esperados: {mode === 'catalogo' ? CATALOG_IMPORT_HEADERS.join(', ') : INITIAL_STOCK_HEADERS.join(', ')}.
          </div>
        )}

        {mode === 'catalogo' && (
          <div className={styles.toolbar}>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Productos existentes:</label>
            <select value={policy} onChange={(e) => setPolicy(e.target.value as ExistingProductPolicy)} aria-label="Política de SKU existente">
              <option value="omitir">Omitir SKU existentes</option>
              <option value="actualizar">Actualizar campos permitidos</option>
              <option value="cancelar">Cancelar si hay SKU existentes</option>
            </select>
            <label className={styles.columnOption}>
              <input type="checkbox" className={styles.checkbox} checked={allowNew} onChange={(e) => setAllowNew(e.target.checked)} />
              Permitir categorías y marcas nuevas
            </label>
          </div>
        )}

        {sheet && headerErrors.length === 0 && (
          <>
            {mode === 'catalogo' && catalogPreview && (
              <>
                <div className={styles.summaryGrid}>
                  <div className={styles.summaryBox}><div className={styles.summaryLabel}>Total filas</div><div className={styles.summaryValue}>{catalogPreview.summary.total}</div></div>
                  <div className={styles.summaryBox}><div className={styles.summaryLabel}>A crear</div><div className={styles.summaryValue}>{catalogPreview.summary.toCreate}</div></div>
                  <div className={styles.summaryBox}><div className={styles.summaryLabel}>A actualizar</div><div className={styles.summaryValue}>{catalogPreview.summary.toUpdate}</div></div>
                  <div className={styles.summaryBox}><div className={styles.summaryLabel}>Omitidos</div><div className={styles.summaryValue}>{catalogPreview.summary.omitted}</div></div>
                  <div className={styles.summaryBox}><div className={styles.summaryLabel}>Rechazados</div><div className={styles.summaryValue}>{catalogPreview.summary.rejected}</div></div>
                </div>
                {(catalogPreview.summary.unknownCategories.length > 0 || catalogPreview.summary.unknownBrands.length > 0) && (
                  <div className={`${styles.notice} ${allowNew ? styles.noticeWarn : styles.noticeError}`}>
                    Categorías nuevas: {catalogPreview.summary.unknownCategories.join(', ') || 'ninguna'} ·
                    Marcas nuevas: {catalogPreview.summary.unknownBrands.join(', ') || 'ninguna'}
                  </div>
                )}
                {catalogPreview.aborted && (
                  <div className={`${styles.notice} ${styles.noticeError}`}>
                    La política «Cancelar» detiene la importación porque hay SKU ya registrados.
                  </div>
                )}
                <div className={styles.toolbar}>
                  <button type="button" className={`${styles.tab} ${filter === 'todos' ? styles.tabActive : ''}`} onClick={() => setFilter('todos')}>Todos ({catalogPreview.rows.length})</button>
                  <button type="button" className={`${styles.tab} ${filter === 'validos' ? styles.tabActive : ''}`} onClick={() => setFilter('validos')}>Válidos ({catalogPreview.valid.length})</button>
                  <button type="button" className={`${styles.tab} ${filter === 'rechazados' ? styles.tabActive : ''}`} onClick={() => setFilter('rechazados')}>Rechazados ({catalogPreview.rejected.length})</button>
                  <button type="button" className={styles.btnSecondary} onClick={() => downloadImportReport(catalogPreview)}>
                    Descargar reporte de errores XLSX
                  </button>
                </div>
              </>
            )}

            {mode === 'existencias' && stockPreview && (
              <>
                <div className={styles.summaryGrid}>
                  <div className={styles.summaryBox}><div className={styles.summaryLabel}>Total filas</div><div className={styles.summaryValue}>{stockPreview.rows.length}</div></div>
                  <div className={styles.summaryBox}><div className={styles.summaryLabel}>Válidas (apertura)</div><div className={styles.summaryValue}>{stockPreview.valid.length}</div></div>
                  <div className={styles.summaryBox}><div className={styles.summaryLabel}>Rechazadas</div><div className={styles.summaryValue}>{stockPreview.rejected.length}</div></div>
                </div>
                <div className={`${styles.notice} ${styles.noticeOk}`}>
                  Cada fila válida genera un movimiento «Apertura de inventario» y su lote; no se edita el stock manualmente.
                </div>
                <div className={styles.toolbar}>
                  <button type="button" className={`${styles.tab} ${filter === 'todos' ? styles.tabActive : ''}`} onClick={() => setFilter('todos')}>Todos</button>
                  <button type="button" className={`${styles.tab} ${filter === 'validos' ? styles.tabActive : ''}`} onClick={() => setFilter('validos')}>Válidos</button>
                  <button type="button" className={`${styles.tab} ${filter === 'rechazados' ? styles.tabActive : ''}`} onClick={() => setFilter('rechazados')}>Rechazados</button>
                  <button type="button" className={styles.btnSecondary} onClick={() => downloadInitialStockReport(stockPreview)}>
                    Descargar reporte de errores XLSX
                  </button>
                </div>
              </>
            )}

            <div className={styles.tableWrap} style={{ maxHeight: 300 }}>
              <table className={styles.table}>
                <thead>
                  <tr><th>Fila</th><th>SKU</th><th>Producto / Cantidad</th><th>Detalle</th><th>Estado</th><th>Validación</th></tr>
                </thead>
                <tbody>
                  {rowsPage.pageItems.map((r) => (
                    <tr key={`${r.rowNumber}_${r.code}`}>
                      <td className={styles.num}>{r.rowNumber}</td>
                      <td className={styles.code}>{r.code || '—'}</td>
                      <td>{r.name || '—'}</td>
                      <td className={styles.muted}>{r.detail}</td>
                      <td>
                        <span className={`${styles.pill} ${r.status === 'valida' ? styles.pillOk : r.status === 'rechazada' ? styles.pillDanger : styles.pillNeutral}`}>
                          {r.status}
                        </span>
                      </td>
                      <td className={styles.muted}>{r.messages.join(' · ') || 'OK'}</td>
                    </tr>
                  ))}
                  {displayRows.length === 0 && <tr><td colSpan={6} className={styles.muted}>Sin registros para este filtro.</td></tr>}
                </tbody>
              </table>
            </div>
            <Pagination state={rowsPage} />
          </>
        )}

        {!sheet && (
          <div className={styles.dropzone}>
            Cargue un archivo Excel (.xlsx) o CSV para validar encabezados, campos obligatorios, SKU duplicados, categorías y marcas antes de importar.
          </div>
        )}

        <div className={styles.footerBar}>
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <button type="button" className={styles.btnPrimary} disabled={!canImport} onClick={() => void handleImport()}>
            {isPending ? 'Importando…' : `Importar ${mode === 'catalogo' ? (catalogPreview?.valid.length ?? 0) : (stockPreview?.valid.length ?? 0)} registro(s) válidos`}
          </button>
        </div>
      </div>
    </Modal>
  );
}

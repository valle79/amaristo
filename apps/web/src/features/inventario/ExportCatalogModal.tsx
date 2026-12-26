import { useMemo, useState } from 'react';
import { stockFromMovements, type Movement, type Product, type Sku } from '@amaristo/domain';
import {
  CATALOG_EXPORT_COLUMNS,
  downloadCsv,
  downloadPdf,
  downloadXlsx,
} from '@/data/catalogFiles';
import { Button, Modal } from '@/ui/Kit';
import styles from './Inventario.module.css';

type ExportScope =
  | 'todos'
  | 'seleccionados'
  | 'filtrados'
  | 'sin_stock'
  | 'stock_bajo'
  | 'por_categoria'
  | 'activos'
  | 'inactivos';
type ExportFormat = 'xlsx' | 'csv' | 'pdf';

const SCOPE_LABELS: Record<ExportScope, string> = {
  todos: 'Catálogo completo',
  seleccionados: 'Productos seleccionados',
  filtrados: 'Productos filtrados',
  sin_stock: 'Productos sin stock',
  stock_bajo: 'Productos con stock bajo (≤ mínimo)',
  por_categoria: 'Productos por categoría',
  activos: 'Productos activos',
  inactivos: 'Productos inactivos',
};

export function ExportCatalogModal({ products, skus, movements, lots, stockBySku, filteredSkus, selectedSkuIds, showCosts, onClose, onDone }: {
  products: Product[];
  skus: Sku[];
  movements: Movement[];
  lots: { skuId: string; quantity: number }[];
  stockBySku: Record<string, number>;
  filteredSkus: Sku[];
  selectedSkuIds: string[];
  showCosts: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [scope, setScope] = useState<ExportScope>('todos');
  const [category, setCategory] = useState('');
  const [format, setFormat] = useState<ExportFormat>('xlsx');
  const [columns, setColumns] = useState<string[]>(
    CATALOG_EXPORT_COLUMNS.filter((c) => showCosts || c.key !== 'averageCost').map((c) => c.key),
  );

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const categories = useMemo(() => [...new Set(products.map((p) => p.category))].sort(), [products]);
  const activeLotsBySku = useMemo(() => {
    const map: Record<string, number> = {};
    for (const lot of lots) {
      if (lot.quantity > 0) map[lot.skuId] = (map[lot.skuId] ?? 0) + 1;
    }
    return map;
  }, [lots]);

  const stockOf = (sku: Sku): number => stockBySku[sku.id] ?? stockFromMovements(movements, sku.id);

  const exportSkus = useMemo(() => {
    switch (scope) {
      case 'seleccionados': return skus.filter((s) => selectedSkuIds.includes(s.id));
      case 'filtrados': return filteredSkus;
      case 'sin_stock': return skus.filter((s) => stockOf(s) === 0);
      case 'stock_bajo': return skus.filter((s) => stockOf(s) <= s.minStock);
      case 'por_categoria': return skus.filter((s) => productById.get(s.productId)?.category === category);
      case 'activos': return skus.filter((s) => s.active && productById.get(s.productId)?.active);
      case 'inactivos': return skus.filter((s) => !s.active || !productById.get(s.productId)?.active);
      default: return skus;
    }
  }, [scope, skus, selectedSkuIds, filteredSkus, category, productById, stockBySku, movements]);

  const selectedColumns = CATALOG_EXPORT_COLUMNS.filter((c) => columns.includes(c.key));
  const rows = exportSkus.map((sku) => {
    const product = productById.get(sku.productId);
    if (!product) return null;
    const ctx = {
      sku,
      product,
      stock: stockOf(sku),
      activeLots: activeLotsBySku[sku.id] ?? 0,
    };
    return selectedColumns.map((col) => col.getValue(ctx));
  }).filter((r): r is (string | number)[] => r !== null);

  const handleDownload = () => {
    const headers = selectedColumns.map((c) => c.label);
    const stamp = new Date().toISOString().slice(0, 10);
    const fileName = `catalogo-${scope}-${stamp}.${format}`;
    if (format === 'xlsx') downloadXlsx(headers, rows, fileName);
    else if (format === 'csv') downloadCsv(headers, rows, fileName);
    else downloadPdf(`Catálogo de inventario · ${SCOPE_LABELS[scope]}`, headers, rows, fileName);
    onDone(`Se exportaron ${rows.length} registro(s) en formato ${format.toUpperCase()}.`);
    onClose();
  };

  const toggleColumn = (key: string) => {
    setColumns((prev) => prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]);
  };

  return (
    <Modal
      title="Exportar catálogo"
      description="Seleccione el alcance, el formato y las columnas a incluir."
      onClose={onClose}
      wide
    >
      <div className={styles.root}>
        <div className={styles.formSections}>
          <div className={styles.formSection}>
            <h4 className={styles.formSectionTitle}>Alcance</h4>
            <div className={styles.formGrid}>
              <label className={styles.field}>
                Conjunto de productos
                <select value={scope} onChange={(e) => setScope(e.target.value as ExportScope)} aria-label="Alcance de exportación">
                  {(Object.keys(SCOPE_LABELS) as ExportScope[]).map((key) => (
                    <option key={key} value={key} disabled={key === 'seleccionados' && selectedSkuIds.length === 0}>
                      {SCOPE_LABELS[key]}{key === 'seleccionados' ? ` (${selectedSkuIds.length})` : ''}
                    </option>
                  ))}
                </select>
              </label>
              {scope === 'por_categoria' && (
                <label className={styles.field}>
                  Categoría
                  <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Categoría a exportar">
                    <option value="">Seleccione…</option>
                    {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
              )}
              <label className={styles.field}>
                Formato
                <select value={format} onChange={(e) => setFormat(e.target.value as ExportFormat)} aria-label="Formato de exportación">
                  <option value="xlsx">Excel (.xlsx)</option>
                  <option value="csv">CSV (.csv)</option>
                  <option value="pdf">PDF (.pdf)</option>
                </select>
              </label>
            </div>
          </div>

          <div className={styles.formSection}>
            <h4 className={styles.formSectionTitle}>Columnas ({selectedColumns.length})</h4>
            <div className={styles.columnGrid}>
              {CATALOG_EXPORT_COLUMNS.filter((c) => showCosts || c.key !== 'averageCost').map((col) => (
                <label key={col.key} className={styles.columnOption}>
                  <input type="checkbox" className={styles.checkbox} checked={columns.includes(col.key)} onChange={() => toggleColumn(col.key)} />
                  {col.label}
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className={`${styles.notice} ${styles.noticeOk}`}>
          Registros a exportar: <strong>{rows.length}</strong> · Columnas: <strong>{selectedColumns.length}</strong> · Formato: <strong>{format.toUpperCase()}</strong>
        </div>
        {format === 'pdf' && exportSkus.length > 0 && (
          <p className={styles.muted}>Vista previa de la primera fila: {rows[0]?.join(' | ')}</p>
        )}

        <div className={styles.footerBar}>
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <button type="button" className={styles.btnPrimary} disabled={rows.length === 0 || selectedColumns.length === 0} onClick={handleDownload}>
            Descargar {format.toUpperCase()}
          </button>
        </div>
      </div>
    </Modal>
  );
}

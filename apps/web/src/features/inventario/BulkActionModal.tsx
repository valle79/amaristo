import { useState } from 'react';
import type { Role } from '@amaristo/domain';
import { useBulkCatalogAction } from '@/data/hooks';
import { Button, Modal } from '@/ui/Kit';
import styles from './Inventario.module.css';

type BulkOperation = 'categoria' | 'marca' | 'precio' | 'stock_minimo' | 'activar' | 'desactivar';

const OPERATION_LABELS: Record<BulkOperation, string> = {
  categoria: 'Cambiar categoría',
  marca: 'Cambiar marca',
  precio: 'Actualizar precio de lista',
  stock_minimo: 'Modificar stock mínimo',
  activar: 'Activar productos',
  desactivar: 'Desactivar productos',
};

export function BulkActionModal({ skuIds, categories, brands, role, onClose, onDone }: {
  skuIds: string[];
  categories: string[];
  brands: string[];
  role: Role;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [operation, setOperation] = useState<BulkOperation>('categoria');
  const [category, setCategory] = useState('');
  const [brand, setBrand] = useState('');
  const [priceSoles, setPriceSoles] = useState('');
  const [minStock, setMinStock] = useState('');
  const [error, setError] = useState('');
  const bulk = useBulkCatalogAction();

  const needsValue = operation === 'categoria' || operation === 'marca' || operation === 'precio' || operation === 'stock_minimo';
  const hasValue = operation === 'categoria' ? Boolean(category.trim())
    : operation === 'marca' ? Boolean(brand.trim())
    : operation === 'precio' ? priceSoles !== ''
    : operation === 'stock_minimo' ? minStock !== ''
    : true;

  const handleApply = async () => {
    setError('');
    const changes: Parameters<typeof bulk.mutateAsync>[0]['changes'] = {};
    if (operation === 'categoria') changes.category = category.trim();
    if (operation === 'marca') changes.brand = brand.trim();
    if (operation === 'precio') changes.priceCents = Math.round(Number(priceSoles) * 100);
    if (operation === 'stock_minimo') changes.minStock = Number(minStock);
    if (operation === 'activar') changes.active = true;
    if (operation === 'desactivar') changes.active = false;
    try {
      const result = await bulk.mutateAsync({ skuIds, changes, role });
      onDone(
        `Acción masiva aplicada: ${result.affectedProducts} producto(s) y ${result.affectedSkus} SKU actualizado(s).`,
      );
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo aplicar la acción masiva');
    }
  };

  return (
    <Modal title="Acción masiva" description={`${skuIds.length} SKU seleccionado(s)`} onClose={onClose}>
      <div className={styles.root}>
        {error && <div className={`${styles.notice} ${styles.noticeError}`} role="alert">{error}</div>}
        <div className={styles.formSections}>
          <div className={styles.formSection}>
            <label className={styles.field}>
              Operación
              <select value={operation} onChange={(e) => { setOperation(e.target.value as BulkOperation); setError(''); }}>
                {(Object.keys(OPERATION_LABELS) as BulkOperation[]).map((op) => (
                  <option key={op} value={op}>{OPERATION_LABELS[op]}</option>
                ))}
              </select>
            </label>

            <div className={styles.formGrid} style={{ marginTop: 12 }}>
              {operation === 'categoria' && (
                <label className={styles.field}>
                  Nueva categoría *
                  <input list="inv-bulk-categories" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Categoría" />
                  <datalist id="inv-bulk-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
                </label>
              )}
              {operation === 'marca' && (
                <label className={styles.field}>
                  Nueva marca *
                  <input list="inv-bulk-brands" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Marca" />
                  <datalist id="inv-bulk-brands">{brands.map((b) => <option key={b} value={b} />)}</datalist>
                </label>
              )}
              {operation === 'precio' && (
                <label className={styles.field}>
                  Nuevo precio de lista (S/) *
                  <input type="number" min="0" step="0.01" value={priceSoles} onChange={(e) => setPriceSoles(e.target.value)} />
                </label>
              )}
              {operation === 'stock_minimo' && (
                <label className={styles.field}>
                  Nuevo stock mínimo *
                  <input type="number" min="0" step="1" value={minStock} onChange={(e) => setMinStock(e.target.value)} />
                </label>
              )}
            </div>
            {!needsValue && (
              <p className={styles.fieldHint} style={{ marginTop: 10 }}>
                Se {operation === 'activar' ? 'activarán' : 'desactivarán'} los SKU seleccionados y sus productos padre.
              </p>
            )}
          </div>
        </div>

        <div className={`${styles.notice} ${styles.noticeWarn}`}>
          No se permite modificar el stock actual de forma masiva ni manual. El stock se actualiza únicamente mediante movimientos del kardex.
          {operation === 'categoria' || operation === 'marca'
            ? ' Categoría y marca se aplican al producto padre de los SKU seleccionados.'
            : ''}
        </div>

        <div className={styles.footerBar}>
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <button type="button" className={styles.btnPrimary} disabled={!hasValue || bulk.isPending} onClick={() => void handleApply()}>
            {bulk.isPending ? 'Aplicando…' : 'Aplicar a seleccionados'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

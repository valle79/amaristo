import { useMemo, useState } from 'react';
import {
  isLotExpired,
  signedQuantity,
  type Lot,
  type Movement,
  type Product,
  type Role,
  type Sku,
} from '@amaristo/domain';
import { useCatalogAudit } from '@/data/hooks';
import { Pagination, usePagination } from '@/ui/Pagination';
import { Button, formatDate, formatSoles, Modal } from '@/ui/Kit';
import styles from './Inventario.module.css';

type DetailTab = 'general' | 'movimientos' | 'lotes' | 'auditoria';

export function ProductDetailModal({ product, sku, movements, lots, stock, showCosts, role, onClose, onMovement, onBarcode }: {
  product: Product;
  sku: Sku;
  movements: Movement[];
  lots: Lot[];
  stock: number;
  showCosts: boolean;
  role: Role;
  onClose: () => void;
  onMovement: (skuId: string) => void;
  onBarcode: (skuId: string) => void;
}) {
  const [tab, setTab] = useState<DetailTab>('general');
  const audit = useCatalogAudit();
  const skuMovements = useMemo(
    () => movements.filter((m) => m.skuId === sku.id).sort((a, b) => b.date.localeCompare(a.date)),
    [movements, sku.id],
  );
  const skuLots = useMemo(() => lots.filter((l) => l.skuId === sku.id), [lots, sku.id]);
  const skuAudit = useMemo(
    () => (audit.data ?? [])
      .filter((e) => e.entityId === sku.id || e.entityId === product.id || e.skuId === sku.id)
      .sort((a, b) => b.date.localeCompare(a.date)),
    [audit.data, sku.id, product.id],
  );
  const movementPage = usePagination(skuMovements);
  const lotPage = usePagination(skuLots);
  const auditPage = usePagination(skuAudit);
  const lotById = useMemo(() => new Map(lots.map((l) => [l.id, l])), [lots]);
  const today = new Date().toISOString();
  const stockTone = stock === 0 ? styles.pillDanger : stock <= sku.minStock ? styles.pillWarn : styles.pillOk;
  const canMove = role !== 'Vendedor';

  return (
    <Modal
      title={`Ficha de producto · ${sku.code}`}
      description={`${product.name} · ${product.brand} / ${product.category}`}
      onClose={onClose}
      wide
    >
      <div className={styles.root}>
        <div className={styles.tabs}>
          <button type="button" className={`${styles.tab} ${tab === 'general' ? styles.tabActive : ''}`} onClick={() => setTab('general')}>Información general</button>
          <button type="button" className={`${styles.tab} ${tab === 'movimientos' ? styles.tabActive : ''}`} onClick={() => setTab('movimientos')}>Movimientos ({skuMovements.length})</button>
          <button type="button" className={`${styles.tab} ${tab === 'lotes' ? styles.tabActive : ''}`} onClick={() => setTab('lotes')}>Lotes ({skuLots.length})</button>
          <button type="button" className={`${styles.tab} ${tab === 'auditoria' ? styles.tabActive : ''}`} onClick={() => setTab('auditoria')}>Historial de modificaciones ({skuAudit.length})</button>
        </div>

        {tab === 'general' && (
          <>
            <div className={styles.detailGrid}>
              <div className={styles.detailItem}><span className={styles.detailLabel}>SKU</span><span className={`${styles.detailValue} ${styles.code}`}>{sku.code}</span></div>
              <div className={styles.detailItem}>
                <span className={styles.detailLabel}>Código de barras</span>
                <span className={styles.detailValue}>
                  {sku.barcode ?? product.barcode ?? '—'}
                  <button type="button" className={styles.btnGhost} style={{ marginLeft: 8 }} onClick={() => onBarcode(sku.id)}>
                    Ver etiqueta
                  </button>
                </span>
              </div>
              <div className={styles.detailItem}><span className={styles.detailLabel}>Categoría</span><span className={styles.detailValue}>{product.category}</span></div>
              <div className={styles.detailItem}><span className={styles.detailLabel}>Marca</span><span className={styles.detailValue}>{product.brand}</span></div>
              <div className={styles.detailItem}><span className={styles.detailLabel}>Presentación</span><span className={styles.detailValue}>{sku.presentation}</span></div>
              <div className={styles.detailItem}><span className={styles.detailLabel}>Variante</span><span className={styles.detailValue}>{sku.variant || '—'}</span></div>
              <div className={styles.detailItem}><span className={styles.detailLabel}>Unidades por empaque</span><span className={styles.detailValue}>{sku.unitsPerPack}</span></div>
              <div className={styles.detailItem}><span className={styles.detailLabel}>Estado</span><span className={styles.detailValue}>{product.active && sku.active ? 'Activo' : 'Inactivo'}</span></div>
              {showCosts && <div className={styles.detailItem}><span className={styles.detailLabel}>Costo promedio</span><span className={styles.detailValue}>{formatSoles(sku.averageCostCents)}</span></div>}
              <div className={styles.detailItem}><span className={styles.detailLabel}>Precio de venta</span><span className={styles.detailValue}>{formatSoles(sku.priceCents)}</span></div>
              <div className={styles.detailItem}>
                <span className={styles.detailLabel}>Stock actual (kardex)</span>
                <span className={styles.detailValue}><span className={`${styles.pill} ${stockTone}`}>{stock} und.</span></span>
              </div>
              <div className={styles.detailItem}><span className={styles.detailLabel}>Stock mínimo</span><span className={styles.detailValue}>{sku.minStock}</span></div>
              <div className={styles.detailItem}><span className={styles.detailLabel}>Stock óptimo</span><span className={styles.detailValue}>{sku.optimalStock}</span></div>
              <div className={styles.detailItem}><span className={styles.detailLabel}>Creado</span><span className={styles.detailValue} style={{ fontSize: '0.8rem' }}>{formatDate(sku.createdAt ?? product.createdAt)}</span></div>
              <div className={styles.detailItem}><span className={styles.detailLabel}>Última modificación</span><span className={styles.detailValue} style={{ fontSize: '0.8rem' }}>{formatDate(sku.updatedAt ?? product.updatedAt)}</span></div>
            </div>
            {sku.notes && <p className={styles.muted} style={{ marginTop: 12 }}>Notas: {sku.notes}</p>}
            {(sku.sourceSheet || sku.sourceRow) && (
              <p className={styles.muted}>Origen del catálogo: {sku.sourceSheet ?? '—'} · fila {sku.sourceRow ?? '—'}</p>
            )}
            <div className={`${styles.notice} ${styles.noticeOk}`} style={{ marginTop: 12 }}>
              El stock se calcula exclusivamente a partir de los movimientos del kardex; nunca se edita manualmente.
            </div>
            {canMove && (
              <div className={styles.footerBar}>
                <button type="button" className={styles.btnPrimary} onClick={() => onMovement(sku.id)}>Registrar movimiento</button>
              </div>
            )}
          </>
        )}

        {tab === 'movimientos' && (
          <>
            <div className={styles.tableWrap} style={{ maxHeight: 380 }}>
              <table className={styles.table}>
                <thead>
                  <tr><th>Fecha</th><th>Tipo</th><th>Motivo</th><th className={styles.num}>Cantidad</th><th>Documento</th><th>Lote</th><th>Usuario</th><th>Nota</th></tr>
                </thead>
                <tbody>
                  {movementPage.pageItems.map((m) => (
                    <tr key={m.id}>
                      <td>{formatDate(m.date)}</td>
                      <td>{m.type}</td>
                      <td>{m.reason}</td>
                      <td className={styles.num}>{signedQuantity(m) > 0 ? `+${m.quantity}` : `-${m.quantity}`}</td>
                      <td className={styles.code}>{m.document}</td>
                      <td>{m.lotId ? lotById.get(m.lotId)?.code ?? m.lotId : '—'}</td>
                      <td>{m.user}</td>
                      <td className={styles.muted}>{m.note ?? '—'}</td>
                    </tr>
                  ))}
                  {skuMovements.length === 0 && <tr><td colSpan={8} className={styles.muted}>Sin movimientos registrados para este SKU.</td></tr>}
                </tbody>
              </table>
            </div>
            <Pagination state={movementPage} />
          </>
        )}

        {tab === 'lotes' && (
          <>
            <div className={styles.tableWrap} style={{ maxHeight: 380 }}>
              <table className={styles.table}>
                <thead>
                  <tr><th>Código</th><th>Vencimiento</th><th className={styles.num}>Cantidad</th><th>Estado</th></tr>
                </thead>
                <tbody>
                  {lotPage.pageItems.map((l) => {
                    const expired = isLotExpired(l, today);
                    const soon = !expired && l.expiresAt
                      && new Date(l.expiresAt).getTime() - Date.now() < 30 * 86400000;
                    return (
                      <tr key={l.id}>
                        <td className={styles.code}>{l.code}</td>
                        <td>{formatDate(l.expiresAt)}</td>
                        <td className={styles.num}>{l.quantity}</td>
                        <td>
                          <span className={`${styles.pill} ${expired ? styles.pillDanger : soon ? styles.pillWarn : styles.pillOk}`}>
                            {expired ? 'Vencido' : soon ? 'Por vencer' : 'Vigente'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {skuLots.length === 0 && <tr><td colSpan={4} className={styles.muted}>Sin lotes registrados.</td></tr>}
                </tbody>
              </table>
            </div>
            <Pagination state={lotPage} />
          </>
        )}

        {tab === 'auditoria' && (
          <>
            <div className={styles.tableWrap} style={{ maxHeight: 380 }}>
              <table className={styles.table}>
                <thead>
                  <tr><th>Fecha</th><th>Acción</th><th>Usuario</th><th>Documento</th><th>Cambios</th></tr>
                </thead>
                <tbody>
                  {auditPage.pageItems.map((e) => (
                    <tr key={e.id}>
                      <td>{formatDate(e.date)}</td>
                      <td><span className={`${styles.pill} ${styles.pillInfo}`}>{e.action}</span></td>
                      <td>{e.user}</td>
                      <td className={styles.code}>{e.document ?? '—'}</td>
                      <td className={styles.muted}>
                        {e.changes.map((c) => `${c.field}: ${c.before ?? '—'} → ${c.after ?? '—'}`).join(' · ')}
                      </td>
                    </tr>
                  ))}
                  {skuAudit.length === 0 && <tr><td colSpan={5} className={styles.muted}>Sin modificaciones registradas desde la implementación de la auditoría.</td></tr>}
                </tbody>
              </table>
            </div>
            <Pagination state={auditPage} />
          </>
        )}

        <div className={styles.footerBar}>
          <Button type="button" variant="secondary" onClick={onClose}>Cerrar</Button>
        </div>
      </div>
    </Modal>
  );
}

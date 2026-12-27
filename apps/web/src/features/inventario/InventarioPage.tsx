import { useMemo, useState } from 'react';
import {
  signedQuantity,
  stockFromMovements,
  type MovementReason,
  type Product,
  type Sku,
} from '@amaristo/domain';
import { useApp } from '@/app/providers/AppProvider';
import {
  useCatalog,
  useCommunications,
  usePermissions,
  useRegisterInventoryMovement,
  useSetCatalogActive,
  useStockAlerts,
} from '@/data/hooks';
import { retryStockAlert } from '@/data/whatsappApi';
import { WhatsAppActivity } from '@/ui/WhatsAppActivity';
import { Pagination, usePagination } from '@/ui/Pagination';
import { PageSection } from '@/ui/PageSection';
import { Badge, Button, EmptyState, ErrorBanner, Field, Modal, Panel, SuccessBanner, TableWrap, formatDate, formatSoles } from '@/ui/Kit';
import shared from '@/ui/Kit.module.css';
import type { BarcodeLabelItem } from '@/data/barcodeLabels';
import { BarcodeLabelModal } from './BarcodeLabelModal';
import { BulkActionModal } from './BulkActionModal';
import { ExportCatalogModal } from './ExportCatalogModal';
import { ImportCatalogModal } from './ImportCatalogModal';
import { ProductDetailModal } from './ProductDetailModal';
import { ProductFormModal } from './ProductFormModal';
import styles from './Inventario.module.css';

type Tab = 'catalogo' | 'alertas' | 'kardex' | 'lotes';
type MovType = 'Entrada por compra' | 'Devolución de cliente' | 'Ajuste positivo' | 'Ajuste negativo' | 'Devolución a proveedor' | 'Merma';

const ENTRY_TYPES: MovType[] = ['Entrada por compra', 'Devolución de cliente', 'Ajuste positivo'];
const EXIT_TYPES: MovType[] = ['Ajuste negativo', 'Devolución a proveedor', 'Merma'];
const REASONS: MovementReason[] = ['Compra', 'Conteo', 'Rotura', 'Vencimiento', 'Faltante', 'Defecto', 'Degustación', 'Anulación'];

export function InventarioPage() {
  const { role } = useApp();
  const perms = usePermissions(role);
  const catalog = useCatalog();
  const alerts = useStockAlerts();
  const logs = useCommunications();
  const setActive = useSetCatalogActive();
  const [tab, setTab] = useState<Tab>('catalogo');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Todas');
  const [brand, setBrand] = useState('Todas');
  const [status, setStatus] = useState<'todos' | 'activos' | 'inactivos'>('todos');
  const [stockLevel, setStockLevel] = useState<'todos' | 'sin_stock' | 'bajo_minimo' | 'ok'>('todos');
  const [selected, setSelected] = useState<string[]>([]);
  const [modalSku, setModalSku] = useState<string | null>(null);
  const [detailSku, setDetailSku] = useState<string | null>(null);
  const [formProduct, setFormProduct] = useState<Product | null | undefined>(undefined);
  const [labelSkus, setLabelSkus] = useState<string[] | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [showBulk, setShowBulk] = useState(false);
  const [historySku, setHistorySku] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const products = catalog.products.data ?? [];
  const skus = catalog.skus.data ?? [];
  const lots = catalog.lots.data ?? [];
  const movements = catalog.movements.data ?? [];
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const skuById = useMemo(() => new Map(skus.map((s) => [s.id, s])), [skus]);
  const categories = useMemo(() => [...new Set(products.map((p) => p.category))].sort(), [products]);
  const brands = useMemo(() => [...new Set(products.map((p) => p.brand))].sort(), [products]);
  const stockBySku = alerts.data?.stockBySku ?? {};
  const showCosts = perms.viewCosts !== 'none';
  const canWrite = perms.registerEntriesAndMermas;

  const stockOf = (sku: Sku): number => stockBySku[sku.id] ?? stockFromMovements(movements, sku.id);

  const alertLogs = (logs.data?.content ?? []).filter((l) => l.kind === 'stock_alert' && l.channel === 'WhatsApp');
  const lastAlertBySku = new Map<string, typeof alertLogs[number]>();
  for (const l of alertLogs.slice().sort((a, b) => b.date.localeCompare(a.date))) {
    if (l.skuId && !lastAlertBySku.has(l.skuId)) lastAlertBySku.set(l.skuId, l);
  }

  const filteredSkus = useMemo(() => skus.filter((s) => {
    const product = productById.get(s.productId);
    if (!product) return false;
    const stock = stockOf(s);
    const text = `${s.code} ${s.barcode ?? ''} ${product.name} ${product.brand} ${product.category} ${s.presentation} ${s.variant}`.toLowerCase();
    if (!text.includes(search.toLowerCase())) return false;
    if (category !== 'Todas' && product.category !== category) return false;
    if (brand !== 'Todas' && product.brand !== brand) return false;
    if (status === 'activos' && !(product.active && s.active)) return false;
    if (status === 'inactivos' && (product.active && s.active)) return false;
    if (stockLevel === 'sin_stock' && stock !== 0) return false;
    if (stockLevel === 'bajo_minimo' && !(stock > 0 && stock <= s.minStock)) return false;
    if (stockLevel === 'ok' && stock <= s.minStock) return false;
    return true;
  }), [skus, productById, search, category, brand, status, stockLevel, stockBySku, movements]);

  const skusPage = usePagination(filteredSkus);
  const pageIds = skusPage.pageItems.map((s) => s.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selected.includes(id));
  const selectedOnPage = pageIds.filter((id) => selected.includes(id)).length;

  const toggleOne = (id: string) => {
    setSelected((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  };
  const togglePage = () => {
    setSelected((prev) => allPageSelected
      ? prev.filter((id) => !pageIds.includes(id))
      : [...new Set([...prev, ...pageIds])]);
  };
  const clearSelection = () => setSelected([]);

  const labelItems = (ids: string[]): BarcodeLabelItem[] => ids.map((id) => {
    const sku = skuById.get(id);
    const product = sku ? productById.get(sku.productId) : undefined;
    return {
      barcode: sku?.barcode ?? product?.barcode ?? '',
      skuCode: sku?.code ?? id,
      name: product?.name ?? 'Producto',
      detail: [sku?.presentation, sku?.variant].filter(Boolean).join(' / ') || undefined,
    };
  });

  const kpis = useMemo(() => {
    const activeSkus = skus.filter((s) => s.active && productById.get(s.productId)?.active).length;
    const agotados = skus.filter((s) => stockOf(s) === 0).length;
    const bajoMinimo = skus.filter((s) => stockOf(s) > 0 && stockOf(s) <= s.minStock).length;
    const valorizado = showCosts
      ? skus.reduce((sum, s) => sum + stockOf(s) * s.averageCostCents, 0)
      : 0;
    return { total: skus.length, activeSkus, agotados, bajoMinimo, valorizado };
  }, [skus, productById, stockBySku, movements, showCosts]);

  const allAlerts = alerts.data?.alerts ?? [];
  const alertsPage = usePagination(allAlerts);
  const sortedMovements = useMemo(
    () => movements.slice().sort((a, b) => b.date.localeCompare(a.date)),
    [movements],
  );
  const movementsPage = usePagination(sortedMovements);
  const activeLots = useMemo(() => lots.filter((l) => l.quantity > 0), [lots]);
  const lotsPage = usePagination(activeLots);

  const retryAlert = async (logId: string) => {
    setFeedback(null);
    try {
      const res = await retryStockAlert(logId);
      setFeedback(res.ok
        ? { type: 'ok', text: 'Alerta reenviada al administrador.' }
        : { type: 'err', text: `No se pudo reintentar: ${res.error ?? 'error del proveedor'}` });
    } catch (e) {
      setFeedback({ type: 'err', text: e instanceof Error ? e.message : 'No se pudo reintentar' });
    }
  };

  const applyQuickActive = async (active: boolean) => {
    setFeedback(null);
    try {
      const result = await setActive.mutateAsync({ skuIds: selected, active, role });
      setFeedback({ type: 'ok', text: `${result.affectedSkus} SKU ${active ? 'activados' : 'desactivados'}.` });
      clearSelection();
    } catch (e) {
      setFeedback({ type: 'err', text: e instanceof Error ? e.message : 'No se pudo actualizar el estado' });
    }
  };

  return (
    <div className={styles.root}>
      <PageSection
        title="Inventario"
        subtitle="Catálogo, existencias calculadas desde kardex, alertas, lotes y control de movimientos."
        actions={
          <div className={styles.tabs} style={{ marginBottom: 0, borderBottom: 'none', paddingBottom: 0 }}>
            {(['catalogo', 'alertas', 'kardex', 'lotes'] as Tab[]).map((t) => (
              <button key={t} type="button" className={`${styles.tab} ${tab === t ? styles.tabActive : ''}`} onClick={() => setTab(t)}>
                {t === 'catalogo' ? 'Catálogo' : t === 'alertas' ? `Alertas (${allAlerts.length})` : t === 'kardex' ? `Kardex (${movements.length})` : `Lotes (${activeLots.length})`}
              </button>
            ))}
          </div>
        }
      >
        {feedback?.type === 'ok' && <SuccessBanner message={feedback.text} />}
        {feedback?.type === 'err' && <ErrorBanner message={feedback.text} />}

        {tab === 'catalogo' && (
          <>
            <div className={styles.kpiGrid}>
              <div className={`${styles.kpiCard} ${styles.kpiCardAccent}`}>
                <span className={styles.kpiLabel}>SKU registrados</span>
                <span className={styles.kpiValue}>{kpis.total}</span>
                <span className={styles.kpiDetail}>{products.length} productos</span>
              </div>
              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Activos</span>
                <span className={styles.kpiValue}>{kpis.activeSkus}</span>
                <span className={styles.kpiDetail}>Disponibles en catálogo</span>
              </div>
              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Agotados</span>
                <span className={styles.kpiValue} style={{ color: '#DC2626' }}>{kpis.agotados}</span>
                <span className={styles.kpiDetail}>Stock = 0</span>
              </div>
              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>Bajo mínimo</span>
                <span className={styles.kpiValue} style={{ color: '#D97706' }}>{kpis.bajoMinimo}</span>
                <span className={styles.kpiDetail}>Requieren reposición</span>
              </div>
              {showCosts && (
                <div className={styles.kpiCard}>
                  <span className={styles.kpiLabel}>Valorización</span>
                  <span className={styles.kpiValue}>{formatSoles(kpis.valorizado)}</span>
                  <span className={styles.kpiDetail}>Al costo promedio</span>
                </div>
              )}
            </div>

            <div className={styles.panel}>
              <div className={styles.panelHeader}>
                <div>
                  <h3 className={styles.panelTitle}>Catálogo de productos</h3>
                  <p className={styles.panelSubtitle}>El stock se calcula sumando entradas y salidas del kardex; nunca se edita a mano.</p>
                </div>
                <div className={styles.actions}>
                  {canWrite && <button type="button" className={styles.btnPrimary} onClick={() => setFormProduct(null)}>+ Nuevo producto</button>}
                  {canWrite && <button type="button" className={styles.btnSecondary} onClick={() => setShowImport(true)}>Importar</button>}
                  <button type="button" className={styles.btnSecondary} onClick={() => setShowExport(true)}>Exportar</button>
                </div>
              </div>

              <div className={styles.toolbar}>
                <input
                  className={styles.search}
                  placeholder="Buscar por SKU, producto, marca, categoría o código de barras…"
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); skusPage.setPage(1); }}
                  aria-label="Buscador global de inventario"
                />
                <select value={category} onChange={(e) => { setCategory(e.target.value); skusPage.setPage(1); }} aria-label="Filtrar por categoría">
                  <option value="Todas">Todas las categorías</option>
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <select value={brand} onChange={(e) => { setBrand(e.target.value); skusPage.setPage(1); }} aria-label="Filtrar por marca">
                  <option value="Todas">Todas las marcas</option>
                  {brands.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
                <select value={status} onChange={(e) => { setStatus(e.target.value as typeof status); skusPage.setPage(1); }} aria-label="Filtrar por estado">
                  <option value="todos">Activos e inactivos</option>
                  <option value="activos">Solo activos</option>
                  <option value="inactivos">Solo inactivos</option>
                </select>
                <select value={stockLevel} onChange={(e) => { setStockLevel(e.target.value as typeof stockLevel); skusPage.setPage(1); }} aria-label="Filtrar por nivel de stock">
                  <option value="todos">Todo nivel de stock</option>
                  <option value="sin_stock">Sin stock</option>
                  <option value="bajo_minimo">Stock bajo (≤ mín.)</option>
                  <option value="ok">Stock ok</option>
                </select>
                {(search || category !== 'Todas' || brand !== 'Todas' || status !== 'todos' || stockLevel !== 'todos') && (
                  <button type="button" className={styles.btnGhost} onClick={() => { setSearch(''); setCategory('Todas'); setBrand('Todas'); setStatus('todos'); setStockLevel('todos'); skusPage.setPage(1); }}>
                    Limpiar filtros
                  </button>
                )}
              </div>

              {selected.length > 0 && (
                <div className={styles.bulkBar}>
                  <strong>{selected.length} seleccionado(s)</strong>
                  <button type="button" className={styles.btnSecondary} onClick={() => setShowBulk(true)}>Acción masiva…</button>
                  {canWrite && <button type="button" className={styles.btnSecondary} onClick={() => void applyQuickActive(true)}>Activar</button>}
                  {canWrite && <button type="button" className={styles.btnSecondary} onClick={() => void applyQuickActive(false)}>Desactivar</button>}
                  <button type="button" className={styles.btnSecondary} onClick={() => setShowExport(true)}>Exportar seleccionados</button>
                  <button type="button" className={styles.btnSecondary} onClick={() => setLabelSkus(selected)}>Etiquetas ({selected.length})</button>
                  <button type="button" className={styles.btnGhost} style={{ color: '#FFFFFF' }} onClick={clearSelection}>Limpiar</button>
                </div>
              )}

              <div className={styles.tableWrap} style={{ maxHeight: 620 }}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th><input type="checkbox" className={styles.checkbox} checked={allPageSelected} onChange={togglePage} aria-label="Seleccionar página" /></th>
                      <th>SKU</th><th>Producto</th><th>Marca</th><th>Categoría</th><th>Presentación / variante</th>
                      <th>Cód. barras</th>
                      <th className={styles.num}>Stock</th><th className={styles.num}>Mín.</th>
                      {showCosts && <th className={styles.num}>Costo prom.</th>}
                      <th className={styles.num}>Precio lista</th><th>Estado</th><th>Alerta WhatsApp</th><th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {skusPage.pageItems.map((s) => {
                      const product = productById.get(s.productId);
                      const stock = stockOf(s);
                      const isSelected = selected.includes(s.id);
                      const isActive = Boolean(product?.active && s.active);
                      return (
                        <tr key={s.id} className={isSelected ? styles.selected : ''}>
                          <td><input type="checkbox" className={styles.checkbox} checked={isSelected} onChange={() => toggleOne(s.id)} aria-label={`Seleccionar ${s.code}`} /></td>
                          <td className={styles.code}>{s.code}</td>
                          <td><strong>{product?.name}</strong></td>
                          <td>{product?.brand}</td>
                          <td>{product?.category}</td>
                          <td>{s.presentation} / {s.variant || '—'}</td>
                          <td className={styles.num}>{s.barcode ?? product?.barcode ?? '—'}</td>
                          <td className={styles.num}>
                            <span className={`${styles.pill} ${stock === 0 ? styles.pillDanger : stock <= s.minStock ? styles.pillWarn : styles.pillOk}`}>{stock}</span>
                          </td>
                          <td className={styles.num}>{s.minStock}</td>
                          {showCosts && <td className={styles.num}>{formatSoles(s.averageCostCents)}</td>}
                          <td className={styles.num}>{formatSoles(s.priceCents)}</td>
                          <td><span className={`${styles.pill} ${isActive ? styles.pillOk : styles.pillNeutral}`}>{isActive ? 'Activo' : 'Inactivo'}</span></td>
                          <td>
                            {stock <= s.minStock ? (
                              <div className={shared.rowActions}>
                                <Badge tone={lastAlertBySku.get(s.id)?.status === 'Fallido' ? 'red' : 'gold'}>
                                  {lastAlertBySku.get(s.id)?.status ?? 'Sin envío'}
                                </Badge>
                                <button type="button" className={styles.btnGhost} onClick={() => setHistorySku(s.id)}>Ver envío</button>
                              </div>
                            ) : <span className={styles.muted}>Stock ok</span>}
                          </td>
                          <td>
                            <div className={shared.rowActions}>
                              <button type="button" className={styles.btnGhost} onClick={() => setDetailSku(s.id)}>Ficha</button>
                              <button type="button" className={styles.btnGhost} onClick={() => setLabelSkus([s.id])}>Etiqueta</button>
                              {canWrite && <button type="button" className={styles.btnSecondary} onClick={() => setModalSku(s.id)}>Movimiento</button>}
                              {canWrite && product && <button type="button" className={styles.btnGhost} onClick={() => setFormProduct(product)}>Editar</button>}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredSkus.length === 0 && <tr><td colSpan={14}><EmptyState>Sin SKU para los filtros aplicados.</EmptyState></td></tr>}
                  </tbody>
                </table>
              </div>
              <Pagination state={skusPage} />
              <p className={styles.muted} style={{ marginTop: 8 }}>
                Mostrando {skusPage.pageItems.length} de {filteredSkus.length} SKU filtrados · {selectedOnPage} seleccionados en esta página
              </p>
            </div>
          </>
        )}

        {tab === 'alertas' && (
          <Panel title="Alertas de reposición y vencimiento" subtitle="Agotado, bajo mínimo, reposición próxima, lote por vencer y sin rotación.">
            <TableWrap style={{ maxHeight: 600 }}>
              <table>
                <thead><tr><th>SKU</th><th>Tipo</th><th>Detalle</th></tr></thead>
                <tbody>
                  {alertsPage.pageItems.map((a, i) => (
                    <tr key={`${a.skuId}_${a.type}_${(alertsPage.page - 1) * alertsPage.pageSize + i}`}>
                      <td className={styles.code}>{a.code}</td>
                      <td><Badge tone={a.type === 'Agotado' || a.type === 'Por vencer' ? 'red' : 'gold'}>{a.type}</Badge></td>
                      <td>{a.detail}</td>
                    </tr>
                  ))}
                  {allAlerts.length === 0 && <tr><td colSpan={3}><EmptyState>Sin alertas activas.</EmptyState></td></tr>}
                </tbody>
              </table>
            </TableWrap>
            <Pagination state={alertsPage} />
            <div style={{ marginTop: 18 }}>
              <Panel title="Notificaciones enviadas al administrador por WhatsApp">
                <WhatsAppActivity logs={alertLogs} onRetry={(id) => void retryAlert(id)} />
              </Panel>
            </div>
          </Panel>
        )}

        {tab === 'kardex' && (
          <Panel title={`Kardex (${movements.length})`} subtitle="Todos los movimientos registrados, ordenados del más reciente al más antiguo.">
            <TableWrap style={{ maxHeight: 620 }}>
              <table>
                <thead><tr><th>Fecha</th><th>SKU</th><th>Tipo</th><th>Motivo</th><th className={shared.num}>Cantidad</th><th>Documento</th><th>Usuario</th><th>Nota</th></tr></thead>
                <tbody>
                  {movementsPage.pageItems.map((m) => (
                    <tr key={m.id}>
                      <td>{formatDate(m.date)}</td>
                      <td className={styles.code}>{skuById.get(m.skuId)?.code ?? m.skuId}</td>
                      <td>{m.type}</td>
                      <td>{m.reason}</td>
                      <td className={shared.num}>{signedQuantity(m) > 0 ? `+${m.quantity}` : `-${m.quantity}`}</td>
                      <td>{m.document}</td>
                      <td>{m.user}</td>
                      <td>{m.note ?? '—'}</td>
                    </tr>
                  ))}
                  {sortedMovements.length === 0 && <tr><td colSpan={8}><EmptyState>Sin movimientos registrados.</EmptyState></td></tr>}
                </tbody>
              </table>
            </TableWrap>
            <Pagination state={movementsPage} />
          </Panel>
        )}

        {tab === 'lotes' && (
          <Panel title={`Lotes (${activeLots.length})`} subtitle="Control FEFO por fecha de vencimiento.">
            <TableWrap style={{ maxHeight: 620 }}>
              <table>
                <thead><tr><th>Código</th><th>SKU</th><th>Vencimiento</th><th className={shared.num}>Cantidad</th></tr></thead>
                <tbody>
                  {lotsPage.pageItems.map((l) => (
                    <tr key={l.id}>
                      <td className={styles.code}>{l.code}</td>
                      <td className={styles.code}>{skuById.get(l.skuId)?.code ?? l.skuId}</td>
                      <td>{formatDate(l.expiresAt)}</td>
                      <td className={shared.num}>{l.quantity}</td>
                    </tr>
                  ))}
                  {activeLots.length === 0 && <tr><td colSpan={4}><EmptyState>Sin lotes con stock disponible.</EmptyState></td></tr>}
                </tbody>
              </table>
            </TableWrap>
            <Pagination state={lotsPage} />
          </Panel>
        )}

        {historySku && (
          <Modal title={`Alertas de WhatsApp · ${skuById.get(historySku)?.code ?? ''}`} onClose={() => setHistorySku(null)} wide>
            <div className={styles.root}>
              <WhatsAppActivity
                logs={alertLogs.filter((l) => l.skuId === historySku)}
                onRetry={(id) => void retryAlert(id)}
              />
              <div className={styles.footerBar}>
                <Button onClick={() => setHistorySku(null)}>Cerrar</Button>
              </div>
            </div>
          </Modal>
        )}

        {formProduct !== undefined && (
          <ProductFormModal
            product={formProduct ?? undefined}
            skus={formProduct ? skus.filter((s) => s.productId === formProduct.id) : []}
            categories={categories}
            brands={brands}
            role={role}
            onClose={() => setFormProduct(undefined)}
            onDone={(text) => setFeedback({ type: 'ok', text })}
          />
        )}

        {detailSku && skuById.get(detailSku) && productById.get(skuById.get(detailSku)!.productId) && (
          <ProductDetailModal
            product={productById.get(skuById.get(detailSku)!.productId)!}
            sku={skuById.get(detailSku)!}
            movements={movements}
            lots={lots}
            stock={stockOf(skuById.get(detailSku)!)}
            showCosts={showCosts}
            role={role}
            onClose={() => setDetailSku(null)}
            onMovement={(skuId) => { setDetailSku(null); setModalSku(skuId); }}
            onBarcode={(skuId) => setLabelSkus([skuId])}
          />
        )}

        {labelSkus && (
          <BarcodeLabelModal
            items={labelItems(labelSkus)}
            onClose={() => setLabelSkus(null)}
            onDone={(text) => setFeedback({ type: 'ok', text })}
          />
        )}

        {showImport && (
          <ImportCatalogModal
            products={products}
            skus={skus}
            movements={movements}
            role={role}
            onClose={() => setShowImport(false)}
            onDone={(text) => setFeedback({ type: 'ok', text })}
          />
        )}

        {showExport && (
          <ExportCatalogModal
            products={products}
            skus={skus}
            movements={movements}
            lots={lots}
            stockBySku={stockBySku}
            filteredSkus={filteredSkus}
            selectedSkuIds={selected}
            showCosts={showCosts}
            onClose={() => setShowExport(false)}
            onDone={(text) => setFeedback({ type: 'ok', text })}
          />
        )}

        {showBulk && (
          <BulkActionModal
            skuIds={selected}
            categories={categories}
            brands={brands}
            role={role}
            onClose={() => setShowBulk(false)}
            onDone={(text) => { setFeedback({ type: 'ok', text }); clearSelection(); }}
          />
        )}

        {modalSku && (
          <MovementModal
            skuId={modalSku}
            skuLabel={`${skuById.get(modalSku)?.code ?? ''} · ${productById.get(skuById.get(modalSku)?.productId ?? '')?.name ?? ''}`}
            user={role}
            onClose={() => setModalSku(null)}
            onDone={(text) => { setModalSku(null); setFeedback({ type: 'ok', text }); }}
            onError={(text) => setFeedback({ type: 'err', text })}
          />
        )}
      </PageSection>
    </div>
  );
}

function MovementModal({ skuId, skuLabel, user, onClose, onDone, onError }: {
  skuId: string;
  skuLabel: string;
  user: string;
  onClose: () => void;
  onDone: (text: string) => void;
  onError: (text: string) => void;
}) {
  const register = useRegisterInventoryMovement();
  const [type, setType] = useState<MovType>('Entrada por compra');
  const [quantity, setQuantity] = useState('1');
  const [unitCost, setUnitCost] = useState('0.00');
  const [reason, setReason] = useState<MovementReason>('Compra');
  const [document, setDocument] = useState('');
  const [note, setNote] = useState('');
  const [lotCode, setLotCode] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [localError, setLocalError] = useState('');

  const isIn = ENTRY_TYPES.includes(type);
  const allowedReasons = isIn
    ? REASONS.filter((r) => ['Compra', 'Conteo', 'Anulación'].includes(r))
    : REASONS.filter((r) => ['Rotura', 'Vencimiento', 'Faltante', 'Defecto', 'Degustación', 'Conteo', 'Anulación'].includes(r));

  return (
    <Modal title={`Registrar movimiento · ${skuLabel}`} onClose={onClose}>
      <form onSubmit={async (e) => {
        e.preventDefault();
        setLocalError('');
        try {
          await register.mutateAsync({
            skuId,
            type,
            quantity: Number(quantity),
            unitCostSoles: Number(unitCost),
            reason: allowedReasons.includes(reason) ? reason : allowedReasons[0],
            document: document.trim() || `MOV-${Date.now().toString().slice(-6)}`,
            note,
            user,
            lotCode: lotCode.trim() || undefined,
            expiresAt: expiresAt ? new Date(`${expiresAt}T12:00:00`).toISOString() : undefined,
          });
          onDone('Movimiento registrado y stock actualizado desde el kardex.');
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'No se pudo registrar el movimiento';
          setLocalError(msg);
          onError(msg);
        }
      }}>
        <ErrorBanner message={localError} />
        <div className={shared.formGrid}>
          <Field label="Tipo de movimiento">
            <select value={type} onChange={(e) => { setType(e.target.value as MovType); setReason('Compra'); }}>
              {[...ENTRY_TYPES, ...EXIT_TYPES].map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="Cantidad (entera)">
            <input type="number" min="1" step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
          </Field>
          <Field label="Costo unitario (S/)">
            <input type="number" min="0" step="0.01" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} required />
          </Field>
          <Field label="Motivo">
            <select value={reason} onChange={(e) => setReason(e.target.value as MovementReason)}>
              {allowedReasons.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </Field>
          <Field label="Documento / guía" hint="Obligatorio para trazabilidad">
            <input value={document} onChange={(e) => setDocument(e.target.value)} placeholder="Ej. C-00123 o M-0004" />
          </Field>
          {isIn && <>
            <Field label="Código de lote">
              <input value={lotCode} onChange={(e) => setLotCode(e.target.value)} placeholder="Opcional" />
            </Field>
            <Field label="Fecha de vencimiento">
              <input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
            </Field>
          </>}
          <Field label="Nota" hint={type === 'Merma' ? 'Obligatoria para mermas' : 'Opcional'} required={type === 'Merma'}>
            <input value={note} onChange={(e) => setNote(e.target.value)} required={type === 'Merma'} />
          </Field>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={register.isPending}>Registrar</Button>
        </div>
      </form>
    </Modal>
  );
}

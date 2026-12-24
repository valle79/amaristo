import { useMemo, useState } from 'react';
import { stockFromMovements, type MovementReason } from '@amaristo/domain';

type MovType = 'Entrada por compra' | 'Devolución de cliente' | 'Ajuste positivo' | 'Ajuste negativo' | 'Devolución a proveedor' | 'Merma';
import { useApp } from '@/app/providers/AppProvider';
import { useCatalog, useCommunications, usePermissions, useRegisterInventoryMovement, useStockAlerts } from '@/data/hooks';
import { retryStockAlert } from '@/data/whatsappApi';
import { WhatsAppActivity } from '@/ui/WhatsAppActivity';
import { Pagination, usePagination } from '@/ui/Pagination';
import { PageSection } from '@/ui/PageSection';
import { Badge, Button, EmptyState, ErrorBanner, Field, Modal, Panel, SuccessBanner, TableWrap, formatDate, formatSoles } from '@/ui/Kit';
import shared from '@/ui/Kit.module.css';

type Tab = 'catalogo' | 'alertas' | 'kardex' | 'lotes';

const ENTRY_TYPES: MovType[] = ['Entrada por compra', 'Devolución de cliente', 'Ajuste positivo'];
const EXIT_TYPES: MovType[] = ['Ajuste negativo', 'Devolución a proveedor', 'Merma'];
const REASONS: MovementReason[] = ['Compra', 'Conteo', 'Rotura', 'Vencimiento', 'Faltante', 'Defecto', 'Degustación', 'Anulación'];

export function InventarioPage() {
  const { role } = useApp();
  const perms = usePermissions(role);
  const catalog = useCatalog();
  const alerts = useStockAlerts();
  const logs = useCommunications();
  const register = useRegisterInventoryMovement();
  const [tab, setTab] = useState<Tab>('catalogo');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Todas');
  const [modalSku, setModalSku] = useState<string | null>(null);
  const [historySku, setHistorySku] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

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

  const products = catalog.products.data ?? [];
  const skus = catalog.skus.data ?? [];
  const lots = catalog.lots.data ?? [];
  const movements = catalog.movements.data ?? [];
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const skuById = useMemo(() => new Map(skus.map((s) => [s.id, s])), [skus]);
  const categories = useMemo(() => [...new Set(products.map((p) => p.category))].sort(), [products]);
  const stockBySku = alerts.data?.stockBySku ?? {};
  const showCosts = perms.viewCosts !== 'none';

  const alertLogs = (logs.data ?? []).filter((l) => l.kind === 'stock_alert' && l.channel === 'WhatsApp');
  const lastAlertBySku = new Map<string, typeof alertLogs[number]>();
  for (const l of alertLogs.slice().sort((a, b) => b.date.localeCompare(a.date))) {
    if (l.skuId && !lastAlertBySku.has(l.skuId)) lastAlertBySku.set(l.skuId, l);
  }

  const filteredSkus = skus.filter((s) => {
    const product = productById.get(s.productId);
    const text = `${s.code} ${product?.name ?? ''} ${product?.brand ?? ''} ${product?.category ?? ''} ${s.presentation}`.toLowerCase();
    return (category === 'Todas' || product?.category === category) && text.includes(search.toLowerCase());
  });
  const skusPage = usePagination(filteredSkus);

  const allAlerts = alerts.data?.alerts ?? [];
  const alertsPage = usePagination(allAlerts);

  const sortedMovements = useMemo(
    () => movements.slice().sort((a, b) => b.date.localeCompare(a.date)),
    [movements],
  );
  const movementsPage = usePagination(sortedMovements);

  const activeLots = useMemo(() => lots.filter((l) => l.quantity > 0), [lots]);
  const lotsPage = usePagination(activeLots);

  return (
    <PageSection
      title="Inventario"
      subtitle="Catálogo, stock calculado desde kardex, alertas, lotes y registro de entradas o mermas."
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {(['catalogo', 'alertas', 'kardex', 'lotes'] as Tab[]).map((t) => (
            <Button key={t} size="sm" variant={tab === t ? 'primary' : 'secondary'} onClick={() => setTab(t)}>
              {t === 'catalogo' ? 'Catálogo' : t === 'alertas' ? `Alertas (${alerts.data?.alerts.length ?? 0})` : t === 'kardex' ? 'Kardex' : 'Lotes'}
            </Button>
          ))}
        </div>
      }
    >
      {feedback?.type === 'ok' && <SuccessBanner message={feedback.text} />}
      {feedback?.type === 'err' && <ErrorBanner message={feedback.text} />}

      {tab === 'catalogo' && (
        <Panel title={`SKU (${filteredSkus.length})`} subtitle="El stock se calcula sumando entradas y salidas; nunca se edita a mano.">
          <div className={shared.toolbar}>
            <input placeholder="Buscar SKU, producto, marca o categoría…" value={search} onChange={(e) => { setSearch(e.target.value); skusPage.setPage(1); }} aria-label="Buscar en catálogo" style={{ flex: 1, minWidth: 240 }} />
            <select value={category} onChange={(e) => { setCategory(e.target.value); skusPage.setPage(1); }} aria-label="Filtrar por categoría">
              <option value="Todas">Todas las categorías</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <TableWrap style={{ maxHeight: 620 }}>
            <table>
              <thead>
                <tr>
                  <th>SKU</th><th>Producto</th><th>Marca</th><th>Categoría</th><th>Presentación / variante</th>
                  <th className={shared.num}>Stock</th><th className={shared.num}>Mín.</th>
                  {showCosts && <th className={shared.num}>Costo prom.</th>}
                  <th className={shared.num}>Precio lista</th><th>Alerta WhatsApp</th><th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {skusPage.pageItems.map((s) => {
                  const product = productById.get(s.productId);
                  const stock = stockBySku[s.id] ?? stockFromMovements(movements, s.id);
                  return (
                    <tr key={s.id}>
                      <td className={shared.num}>{s.code}</td>
                      <td><strong>{product?.name}</strong></td>
                      <td>{product?.brand}</td>
                      <td>{product?.category}</td>
                      <td>{s.presentation} / {s.variant}</td>
                      <td className={shared.num}>
                        <Badge tone={stock === 0 ? 'red' : stock <= s.minStock ? 'gold' : 'green'}>{stock}</Badge>
                      </td>
                      <td className={shared.num}>{s.minStock}</td>
                      {showCosts && <td className={shared.num}>{formatSoles(s.averageCostCents)}</td>}
                      <td className={shared.num}>{formatSoles(s.priceCents)}</td>
                      <td>
                        {stock <= s.minStock ? (
                          <div className={shared.rowActions}>
                            <Badge tone={lastAlertBySku.get(s.id)?.status === 'Fallido' ? 'red' : 'gold'}>
                              {lastAlertBySku.get(s.id)?.status ?? 'Sin envío'}
                            </Badge>
                            <Button size="sm" variant="ghost" onClick={() => setHistorySku(s.id)}>Ver envío</Button>
                          </div>
                        ) : <span style={{ color: 'var(--ink-muted)', fontSize: '0.76rem' }}>Stock ok</span>}
                      </td>
                      <td>
                        {perms.registerEntriesAndMermas && <div className={shared.rowActions}>
                          <Button size="sm" variant="secondary" onClick={() => setModalSku(s.id)}>Movimiento</Button>
                        </div>}
                      </td>
                    </tr>
                  );
                })}
                {filteredSkus.length === 0 && <tr><td colSpan={11}><EmptyState>Sin SKU para los filtros aplicados.</EmptyState></td></tr>}
              </tbody>
            </table>
          </TableWrap>
          <Pagination state={skusPage} />
        </Panel>
      )}

      {tab === 'alertas' && (
        <Panel title="Alertas de reposición y vencimiento" subtitle="Agotado, bajo mínimo, reposición próxima, lote por vencer y sin rotación.">
          <TableWrap style={{ maxHeight: 600 }}>
            <table>
              <thead><tr><th>SKU</th><th>Tipo</th><th>Detalle</th></tr></thead>
              <tbody>
                {alertsPage.pageItems.map((a, i) => (
                  <tr key={`${a.skuId}_${a.type}_${(alertsPage.page - 1) * alertsPage.pageSize + i}`}>
                    <td className={shared.num}>{a.code}</td>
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
                    <td className={shared.num}>{skuById.get(m.skuId)?.code ?? m.skuId}</td>
                    <td>{m.type}</td>
                    <td>{m.reason}</td>
                    <td className={shared.num}>{m.type === 'Venta' || m.type === 'Merma' || m.type === 'Ajuste negativo' || m.type === 'Devolución a proveedor' ? `-${m.quantity}` : `+${m.quantity}`}</td>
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
        <Panel title={`Lotes (${lots.length})`} subtitle="Control FEFO por fecha de vencimiento.">
          <TableWrap style={{ maxHeight: 620 }}>
            <table>
              <thead><tr><th>Código</th><th>SKU</th><th>Vencimiento</th><th className={shared.num}>Cantidad</th></tr></thead>
              <tbody>
                {lotsPage.pageItems.map((l) => (
                  <tr key={l.id}>
                    <td>{l.code}</td>
                    <td className={shared.num}>{skuById.get(l.skuId)?.code ?? l.skuId}</td>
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
          <WhatsAppActivity
            logs={alertLogs.filter((l) => l.skuId === historySku)}
            onRetry={(id) => void retryAlert(id)}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
            <Button onClick={() => setHistorySku(null)}>Cerrar</Button>
          </div>
        </Modal>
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
          onDone('Movimiento registrado y stock actualizado.');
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
          <Field label="Nota" hint="Obligatoria para mermas">
            <input value={note} onChange={(e) => setNote(e.target.value)} />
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

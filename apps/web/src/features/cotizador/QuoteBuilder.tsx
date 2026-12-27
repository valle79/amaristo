import { useMemo, useState } from 'react';
import {
  calculateQuoteLine,
  loyaltyDiscountRate,
  signedQuantity,
  sumQuoteTotals,
  type Role,
  type Sku,
} from '@amaristo/domain';
import { useCatalog, useClients, useConfig, useCreateQuote } from '@/data/hooks';
import { Badge, Button, EmptyState, ErrorBanner, Field, Modal, Panel, TableWrap, formatSoles } from '@/ui/Kit';
import shared from '@/ui/Kit.module.css';
import { ProductPicker, type ProductPickerOption } from './ProductPicker';
import styles from './QuoteBuilder.module.css';

export function QuoteBuilder({ initialClientId, role, onClose, onDone, onError }: {
  initialClientId?: string;
  role: Role;
  onClose: () => void;
  onDone: (text: string) => void;
  onError: (text: string) => void;
}) {
  const clients = useClients();
  const catalog = useCatalog();
  const config = useConfig();
  const create = useCreateQuote();
  const [clientId, setClientId] = useState(initialClientId ?? '');
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [status, setStatus] = useState<'Borrador' | 'Enviada'>('Enviada');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const cfg = config.data;
  const clientList = clients.data?.content ?? [];
  const client = clientList.find((c) => c.id === clientId);
  const skus = catalog.skus.data ?? [];
  const products = catalog.products.data ?? [];
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const skuById = useMemo(() => new Map(skus.map((s) => [s.id, s])), [skus]);
  const stockBySku = useMemo(() => {
    const totals = new Map<string, number>();
    for (const m of catalog.movements.data ?? []) {
      totals.set(m.skuId, (totals.get(m.skuId) ?? 0) + signedQuantity(m));
    }
    return totals;
  }, [catalog.movements.data]);
  const pickerOptions: ProductPickerOption[] = useMemo(() => skus.map((s) => {
    const p = productById.get(s.productId);
    return {
      sku: s,
      productName: p?.name ?? s.code,
      brand: p?.brand ?? '',
      category: p?.category ?? 'Sin categoría',
      stock: stockBySku.get(s.id) ?? 0,
      minStock: s.minStock,
    };
  }), [skus, productById, stockBySku]);
  const selectedSkuIds = useMemo(() => new Set(rows.map((r) => r.skuId)), [rows]);
  const loyaltyRate = client ? loyaltyDiscountRate(client.loyaltyLevel, cfg?.loyaltyLevels) : 0;
  const maxDiscountRate = role === 'Administrador' ? 1 : (cfg?.manualDiscountMaxSeller ?? 0.03);

  const computed = rows.map((row) => {
    const sku = skuById.get(row.skuId);
    if (!sku || !cfg) return null;
    const calc = calculateQuoteLine({
      unitListPriceCents: sku.priceCents,
      quantity: row.quantity,
      unitCostWithoutIgvCents: sku.averageCostCents,
      loyaltyRate,
      manualRate: Math.min(maxDiscountRate, Math.max(0, row.manualRate)),
      maxManualRate: maxDiscountRate,
      igvRate: cfg.igvRate,
      tiers: cfg.volumeDiscountTiers,
    });
    return { row, sku, calc };
  }).filter((x): x is NonNullable<typeof x> => x !== null);

  const totals = sumQuoteTotals(computed.map(({ calc }) => ({
    grossCents: calc.grossCents,
    lineTotalCents: calc.lineTotalCents,
    lineBaseCents: calc.lineBaseCents,
    lineIgvCents: calc.lineIgvCents,
    lineCostCents: calc.lineCostCents,
  })));
  const needsApproval = computed.some(({ calc }) => calc.belowMinimumMargin) ||
    (role !== 'Administrador' && computed.some(({ calc }) => calc.manualRate > (cfg?.manualDiscountMaxSeller ?? 0.03)));
  const discountBreakdown = computed.reduce((acc, { calc }) => {
    const volume = Math.round(calc.grossCents * calc.volumeRate);
    const loyalty = Math.round((calc.grossCents - volume) * calc.loyaltyRate);
    return { volumeCents: acc.volumeCents + volume, loyaltyCents: acc.loyaltyCents + loyalty };
  }, { volumeCents: 0, loyaltyCents: 0 });
  const manualDiscountCents = Math.max(0, totals.discountCents - discountBreakdown.volumeCents - discountBreakdown.loyaltyCents);
  const firstRate = rows[0]?.manualRate ?? 0;
  const generalDiscountRate = rows.length > 0 && rows.every((r) => r.manualRate === firstRate) ? firstRate : null;

  const addSku = (sku: Sku) => {
    if ((stockBySku.get(sku.id) ?? 0) <= 0) return;
    setRows((prev) => {
      const existing = prev.find((r) => r.skuId === sku.id);
      if (existing) return prev.map((r) => (r.skuId === sku.id ? { ...r, quantity: r.quantity + 1 } : r));
      return [...prev, { key: `${sku.id}_${Date.now()}`, skuId: sku.id, quantity: 1, manualRate: 0 }];
    });
  };

  return (
    <Modal title="Nueva cotización" onClose={onClose} wide>
      <ErrorBanner message={error} />
      {initialClientId && client && (
        <div className={styles.context}>
          <div className={styles.contextMain}>
            <span className={styles.contextLabel}>Cliente seleccionado</span>
            <strong className={styles.contextName}>{client.tradeName}</strong>
            <Badge tone="gold">{client.loyaltyLevel}</Badge>
            <span className={styles.contextMeta}>Descuento por fidelidad: {(loyaltyRate * 100).toFixed(0)} %</span>
          </div>
          <span className={styles.contextMeta}>Puedes cambiarlo en el selector de abajo</span>
        </div>
      )}

      <p className={styles.sectionLabel}>1 · Datos de la cotización</p>
      <div className={shared.formGrid} style={{ marginBottom: 16 }}>
        <Field label="Cliente">
          <select value={clientId} onChange={(e) => setClientId(e.target.value)}>
            <option value="">Seleccionar cliente…</option>
            {clientList.map((c) => <option key={c.id} value={c.id}>{c.tradeName} · {c.loyaltyLevel}</option>)}
          </select>
        </Field>
        <Field label="Estado inicial">
          <select value={status} onChange={(e) => setStatus(e.target.value as 'Borrador' | 'Enviada')}>
            <option value="Enviada">Enviada</option>
            <option value="Borrador">Borrador</option>
          </select>
        </Field>
        <Field label="Notas">
          <input value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>

      <p className={styles.sectionLabel}>2 · Selección de productos</p>
      <ProductPicker options={pickerOptions} selectedSkuIds={selectedSkuIds} onAdd={addSku} />

      <p className={styles.sectionLabel}>3 · Líneas y totales</p>
      <Panel title="Líneas de cotización">
        <TableWrap style={{ maxHeight: 320 }}>
          <table>
            <thead>
              <tr>
                <th>Producto</th><th className={shared.num}>Stock</th><th className={shared.num}>Cant.</th>
                <th className={shared.num}>Descuento %</th>
                <th className={shared.num}>Total línea</th><th className={shared.num}>Margen</th><th></th>
              </tr>
            </thead>
            <tbody>
              {computed.map(({ row, sku, calc }) => {
                const stock = stockBySku.get(sku.id) ?? 0;
                return (
                <tr key={row.key}>
                  <td>
                    <strong>{productById.get(sku.productId)?.name ?? sku.code}</strong>
                    <br />
                    <span style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                      {sku.presentation} / {sku.variant} · <span style={{ fontFamily: 'var(--font-mono)' }}>{sku.code}</span>
                    </span>
                    {(calc.volumeRate > 0 || calc.loyaltyRate > 0) && (
                      <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                        {calc.volumeRate > 0 && <span>Volumen {(calc.volumeRate * 100).toFixed(0)} %</span>}
                        {calc.volumeRate > 0 && calc.loyaltyRate > 0 && ' · '}
                        {calc.loyaltyRate > 0 && <span>Fidelidad {(calc.loyaltyRate * 100).toFixed(0)} %</span>}
                      </div>
                    )}
                  </td>
                  <td className={shared.num}>
                    <Badge tone={stock <= 0 ? 'red' : stock < row.quantity ? 'gold' : 'green'}>{stock}</Badge>
                    {stock < row.quantity && <div style={{ fontSize: '0.72rem', color: 'var(--vino)' }}>Cant. &gt; stock</div>}
                  </td>
                  <td><input type="number" min="1" step="1" value={row.quantity} onChange={(e) => setRows((p) => p.map((r) => r.key === row.key ? { ...r, quantity: Math.max(1, Math.floor(Number(e.target.value) || 1)) } : r))} style={{ width: 68, padding: 4 }} /></td>
                  <td>
                    <input type="number" min="0" max={maxDiscountRate * 100} step="0.5" value={Number((row.manualRate * 100).toFixed(2))} title="Descuento adicional sobre esta línea (%)" onChange={(e) => setRows((p) => p.map((r) => r.key === row.key ? { ...r, manualRate: Math.min(maxDiscountRate, Math.max(0, (Number(e.target.value) || 0) / 100)) } : r))} style={{ width: 68, padding: 4 }} />
                  </td>
                  <td className={shared.num}>{formatSoles(calc.lineTotalCents)}</td>
                  <td className={shared.num}>{calc.belowMinimumMargin ? <Badge tone="red">{(calc.marginRate * 100).toFixed(2)} %</Badge> : `${(calc.marginRate * 100).toFixed(2)} %`}</td>
                  <td><Button size="sm" variant="ghost" onClick={() => setRows((p) => p.filter((r) => r.key !== row.key))}>Quitar</Button></td>
                </tr>
                );
              })}
              {computed.length === 0 && <tr><td colSpan={7}><EmptyState>Agrega al menos un producto para calcular la cotización.</EmptyState></td></tr>}
            </tbody>
          </table>
        </TableWrap>
          <div style={{ maxWidth: 340, marginLeft: 'auto', marginTop: 12 }}>
            <div className={shared.totalLine}><span>Subtotal</span><strong>{formatSoles(totals.subtotalCents)}</strong></div>
            <div className={shared.totalLine}><span>Descuentos</span><strong>-{formatSoles(totals.discountCents)}</strong></div>
            <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', paddingLeft: 6, marginTop: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Volumen</span><strong style={{ fontFamily: 'var(--font-mono)' }}>-{formatSoles(discountBreakdown.volumeCents)}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Fidelidad</span><strong style={{ fontFamily: 'var(--font-mono)' }}>-{formatSoles(discountBreakdown.loyaltyCents)}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Adicional</span><strong style={{ fontFamily: 'var(--font-mono)' }}>-{formatSoles(manualDiscountCents)}</strong></div>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 10, fontSize: '0.78rem', color: 'var(--ciruela)', fontWeight: 600 }}>
              Descuento adicional a todas las líneas (%)
              <input
                type="number"
                min="0"
                max={maxDiscountRate * 100}
                step="0.5"
                value={generalDiscountRate === null ? '' : Number((generalDiscountRate * 100).toFixed(2))}
                placeholder={rows.length === 0 || generalDiscountRate !== null ? '0' : 'Distintos por línea'}
                onChange={(e) => {
                  const rate = Math.min(maxDiscountRate, Math.max(0, (Number(e.target.value) || 0) / 100));
                  setRows((p) => p.map((r) => ({ ...r, manualRate: rate })));
                }}
                style={{ width: 80, padding: 5 }}
              />
            </label>
            <div className={shared.totalLine}><span>Base imponible</span><strong>{formatSoles(totals.baseCents)}</strong></div>
            <div className={shared.totalLine}><span>IGV</span><strong>{formatSoles(totals.igvCents)}</strong></div>
            <div className={`${shared.totalLine} ${shared.totalHighlight}`}><span>Total</span><strong>{formatSoles(totals.totalCents)}</strong></div>
            {needsApproval && <ErrorBanner message="Una o más líneas están bajo el margen mínimo o superan el descuento del vendedor; requiere aprobación de Administrador." />}
          </div>
      </Panel>

      <div className={styles.stickyFooter}>
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button disabled={!clientId || computed.length === 0 || create.isPending} onClick={async () => {
          setError('');
          try {
            await create.mutateAsync({
              clientId,
              seller: role,
              sellerRole: role,
              status,
              notes,
              lines: rows.map((r) => ({ skuId: r.skuId, quantity: r.quantity, manualRate: r.manualRate })),
            });
            onDone('Cotización guardada.');
          } catch (e) {
            const msg = e instanceof Error ? e.message : 'No se pudo guardar';
            setError(msg);
            onError(msg);
          }
        }}>Guardar cotización</Button>
      </div>
    </Modal>
  );
}

interface DraftRow {
  key: string;
  skuId: string;
  quantity: number;
  manualRate: number;
}

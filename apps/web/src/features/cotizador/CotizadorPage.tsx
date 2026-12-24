import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye, Send, Check, X, ShoppingCart, Printer } from 'lucide-react';
import {
  calculateQuoteLine,
  loyaltyDiscountRate,
  signedQuantity,
  sumQuoteTotals,
  type Client,
  type PaymentMethod,
  type Quote,
  type QuoteLine,
  type QuoteStatus,
  type Sku,
} from '@amaristo/domain';
import { useApp } from '@/app/providers/AppProvider';
import {
  useCatalog,
  useClients,
  useConfig,
  useConvertQuoteToSale,
  useCreateQuote,
  usePermissions,
  useQuotes,
  useShareWhatsApp,
  useUpdateQuoteStatus,
} from '@/data/hooks';
import { PageSection } from '@/ui/PageSection';
import { Pagination, usePagination } from '@/ui/Pagination';
import { Badge, Button, EmptyState, ErrorBanner, Field, Modal, Panel, SuccessBanner, TableWrap, formatDate, formatSoles } from '@/ui/Kit';
import { ProductPicker, type ProductPickerOption } from './ProductPicker';
import shared from '@/ui/Kit.module.css';
import styles from './CotizadorPage.module.css';

interface DraftRow {
  key: string;
  skuId: string;
  quantity: number;
  manualRate: number;
}

function statusTone(status: QuoteStatus): 'neutral' | 'gold' | 'green' | 'red' | 'plum' {
  switch (status) {
    case 'Aprobada': case 'Convertida': return 'green';
    case 'Enviada': return 'gold';
    case 'Borrador': return 'plum';
    case 'Rechazada': case 'Vencida': return 'red';
    default: return 'neutral';
  }
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/** Imprime únicamente la cotización seleccionada, aislada del DOM de la aplicación. */
function printQuote(quote: Quote, showMargins: boolean): void {
  const printWindow = window.open('', '_blank', 'width=900,height=700');

  if (!printWindow) {
    alert('El navegador bloqueó la ventana de impresión. Permite las ventanas emergentes e inténtalo nuevamente.');
    return;
  }

  const rows = quote.lines.map((line) => `
    <tr>
      <td>${escapeHtml(line.code)}</td>
      <td>${escapeHtml(line.productName)} · ${escapeHtml(line.presentation)}</td>
      <td class="number">${escapeHtml(line.quantity)}</td>
      <td class="number">${escapeHtml(formatSoles(line.lineTotalCents))}</td>
      ${showMargins ? `<td class="number">${Number(line.marginRate * 100).toFixed(2)} %</td>` : ''}
    </tr>
  `).join('');

  const marginHeader = showMargins ? '<th class="number">Margen</th>' : '';

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Cotización ${escapeHtml(quote.number)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; color: #29232b; margin: 0; padding: 32px; font-size: 12px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #DAB14E; padding-bottom: 18px; margin-bottom: 24px; }
    .brand-section {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.company-logo {
  display: block;
  width: 60px !important;
  height: 60px !important;
  max-width: 60px !important;
  max-height: 60px !important;
  min-width: 60px;
  object-fit: contain;
  flex-shrink: 0;
}

.brand {
  font-size: 22px;
  font-weight: 700;
  color: #51243f;
}

.notice {
  margin-top: 5px;
  font-size: 10px;
  color: #777;
}
    .notice { margin-top: 6px; font-size: 10px; color: #777; }
    .quote-info { text-align: right; line-height: 1.8; }
    .quote-number { font-size: 18px; font-weight: 700; color: #51243f; }
    .client { margin-bottom: 22px; line-height: 1.8; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    thead { display: table-header-group; }
    tfoot { display: table-footer-group; }
    tr { page-break-inside: avoid; break-inside: avoid; }
    th { background: #51243f !important; color: #fff !important; text-align: left; padding: 10px 8px; font-size: 10px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    td { border-bottom: 1px solid #e5e0e4; padding: 10px 8px; vertical-align: top; }
    .number { text-align: right; white-space: nowrap; }
    .totals { width: 320px; max-width: 100%; margin-left: auto; margin-top: 24px; }
    .total-line { display: flex; justify-content: space-between; padding: 8px 4px; border-bottom: 1px solid #e5e0e4; }
    .total-final { background: #f5f0f4; color: #51243f; font-size: 16px; font-weight: 700; border-bottom: 3px solid #DAB14E; margin-top: 4px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .footer { margin-top: 40px; padding-top: 12px; border-top: 1px solid #ddd; text-align: center; color: #777; font-size: 10px; }
    @page { size: A4; margin: 15mm; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <header class="header">

<div class="brand-section">
  <img
    src="${window.location.origin}/logo_amaristo_circular.png"
    alt="Logo Comercial Amaristo"
    class="company-logo"
  />

  <div>
    <div class="brand">Comercial Amaristo</div>
    <div class="notice">Distribuidora de Bebidas y Licores</div>
  </div>
</div>

    <div class="quote-info">
      <div class="quote-number">${escapeHtml(quote.number)}</div>
      <div>Emitida: ${escapeHtml(formatDate(quote.issuedAt))}</div>
      <div>Válida hasta: ${escapeHtml(formatDate(quote.validUntil))}</div>
    </div>
  </header>
  <section class="client">
    <strong>Cliente:</strong> ${escapeHtml(quote.clientName)} · ${escapeHtml(quote.clientLoyaltyLevel)}<br />
    <strong>Vendedor:</strong> ${escapeHtml(quote.seller)}
  </section>
  <table>
    <thead><tr><th>SKU</th><th>Producto</th><th class="number">Cant.</th><th class="number">Total</th>${marginHeader}</tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <section class="totals">
    <div class="total-line"><span>Base imponible</span><strong>${escapeHtml(formatSoles(quote.totals.baseCents))}</strong></div>
    <div class="total-line"><span>IGV</span><strong>${escapeHtml(formatSoles(quote.totals.igvCents))}</strong></div>
    <div class="total-line total-final"><span>Total</span><strong>${escapeHtml(formatSoles(quote.totals.totalCents))}</strong></div>
  </section>
  <footer class="footer">Comercial Amaristo · Documento generado desde el sistema de cotizaciones.</footer>
</body>
</html>`;

  // Se escribe un documento nuevo: no hereda el modal, tablas ni CSS de la aplicación.
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();

  // Espera a que el navegador procese el documento antes de abrir el diálogo.
  window.setTimeout(() => {
    if (!printWindow.closed) {
      printWindow.focus();
      printWindow.print();
    }
  }, 400);
}

export function CotizadorPage() {
  const { role, demoNotice } = useApp();
  const perms = usePermissions(role);
  const quotes = useQuotes();
  const clients = useClients();
  const updateStatus = useUpdateQuoteStatus();
  const convert = useConvertQuoteToSale();
  const [params, setParams] = useSearchParams();
  const [showBuilder, setShowBuilder] = useState(false);
  const [viewQuote, setViewQuote] = useState<Quote | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Efectivo');
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const share = useShareWhatsApp();
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const openBuilder = () => {
    setParams({});
    setShowBuilder(true);
  };

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setFeedback(null);
    try {
      await fn();
      setFeedback({ type: 'ok', text: ok });
    } catch (e) {
      setFeedback({ type: 'err', text: e instanceof Error ? e.message : 'No se pudo completar la operación' });
    }
  };

  const shareQuoteOneClick = async (q: Quote): Promise<boolean> => {
    const client = (clients.data ?? []).find((c) => c.id === q.clientId);
    if (!client) {
      setFeedback({ type: 'err', text: `Cliente no encontrado para ${q.number}.` });
      return false;
    }
    setFeedback(null);
    try {
      const { mode, log } = await share.shareQuote(q, client, role);
      if (q.status === 'Borrador') await updateStatus.mutateAsync({ quoteId: q.id, status: 'Enviada', role });
      setFeedback({ type: 'ok', text: mode === 'cloud'
        ? `Cotización ${q.number} enviada por WhatsApp a ${log.recipient}.`
        : `WhatsApp abierto con ${q.number} lista para enviar a ${log.recipient}.` });
      return true;
    } catch (e) {
      setFeedback({ type: 'err', text: e instanceof Error ? e.message : 'No se pudo enviar por WhatsApp' });
      return false;
    }
  };

  const list = (quotes.data ?? []).slice().sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  const pagination = usePagination(list);

  return (
    <PageSection
      title="Cotizador"
      subtitle="Talonario con descuento por volumen, fidelidad, descuento manual y control de margen mínimo."
      actions={perms.manageClientsAndQuote && <Button onClick={openBuilder}>+ Nueva cotización</Button>}
    >
      {feedback?.type === 'ok' && <SuccessBanner message={feedback.text} />}
      {feedback?.type === 'err' && <ErrorBanner message={feedback.text} />}

      <Panel title={`Cotizaciones (${list.length})`}>
        <TableWrap style={{ maxHeight: 600 }}>
          <table>
            <thead>
              <tr>
                <th>Número</th><th>Cliente</th><th>Emitida</th><th>Válida hasta</th><th>Vendedor</th>
                <th className={shared.num}>Total</th><th>Estado</th><th>Margen</th><th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {pagination.pageItems.map((q) => (
                <tr key={q.id}>
                  <td className={shared.num}>{q.number}</td>
                  <td><strong>{q.clientName}</strong><br /><span style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>{q.clientLoyaltyLevel}</span></td>
                  <td>{formatDate(q.issuedAt)}</td>
                  <td>{formatDate(q.validUntil)}</td>
                  <td>{q.seller}</td>
                  <td className={shared.num}>{formatSoles(q.totals.totalCents)}</td>
                  <td><Badge tone={statusTone(q.status)}>{q.status}</Badge>{q.requiresAdminApproval && <><br /><Badge tone="red">Requiere_admin</Badge></>}</td>
                  <td className={shared.num}>{perms.viewMargins ? `${(q.totals.marginRate * 100).toFixed(2)} %` : '—'}</td>
                  <td>
                    <div className={shared.rowActions}>
                      <Button size="sm" variant="secondary" onClick={() => setViewQuote(q)} title="Ver detalles">
                        <Eye size={16} />
                      </Button>
                      {perms.manageClientsAndQuote && ['Borrador', 'Enviada', 'Aprobada'].includes(q.status) && (
                        <Button size="sm" disabled={share.isPending} onClick={() => void shareQuoteOneClick(q)} title="Enviar por WhatsApp">
                          <Send size={16} />
                        </Button>
                      )}
                      {perms.approveBelowMargin && q.status === 'Enviada' && (
                        <Button size="sm" onClick={() => run(() => updateStatus.mutateAsync({ quoteId: q.id, status: 'Aprobada', role }), `Cotización ${q.number} aprobada.`)} title="Aprobar">
                          <Check size={16} />
                        </Button>
                      )}
                      {perms.manageClientsAndQuote && ['Enviada', 'Aprobada'].includes(q.status) && (
                        <Button size="sm" variant="ghost" onClick={() => setRejectId(q.id)} title="Rechazar">
                          <X size={16} />
                        </Button>
                      )}
                      {perms.manageClientsAndQuote && ['Aprobada', 'Enviada'].includes(q.status) && !q.requiresAdminApproval && (
                        <Button size="sm" onClick={() => run(() => convert.mutateAsync({ quoteId: q.id, paymentMethod, user: role, role }), `Venta generada desde ${q.number}.`)} title="Convertir a venta">
                          <ShoppingCart size={16} />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {list.length === 0 && <tr><td colSpan={9}><EmptyState>No hay cotizaciones registradas.</EmptyState></td></tr>}
            </tbody>
          </table>
        </TableWrap>
        <Pagination state={pagination} />
      </Panel>

      {showBuilder && perms.manageClientsAndQuote && (
        <QuoteBuilder
          initialClientId={params.get('clientId') ?? undefined}
          role={role}
          onClose={() => setShowBuilder(false)}
          onDone={(text) => { setShowBuilder(false); setFeedback({ type: 'ok', text }); }}
          onError={(text) => setFeedback({ type: 'err', text })}
        />
      )}

      {viewQuote && (
        <Modal title={`Cotización ${viewQuote.number}`} onClose={() => setViewQuote(null)} wide>
          <QuotePrint quote={viewQuote} demoNotice={demoNotice} showMargins={perms.viewMargins} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
            {perms.manageClientsAndQuote && ['Borrador', 'Enviada', 'Aprobada'].includes(viewQuote.status) && (
              <Button disabled={share.isPending} onClick={() => void shareQuoteOneClick(viewQuote).then((ok) => { if (ok) setViewQuote(null); })}>
                <Send size={16} style={{ marginRight: 6 }} />
                Enviar por WhatsApp
              </Button>
            )}
            <Button variant="secondary" onClick={() => printQuote(viewQuote, perms.viewMargins)}>
              <Printer size={16} style={{ marginRight: 6 }} />
              Imprimir
            </Button>
            <Button onClick={() => setViewQuote(null)}>Cerrar</Button>
          </div>
        </Modal>
      )}

      {rejectId && (
        <Modal title="Rechazar cotización" onClose={() => setRejectId(null)}>
          <Field label="Motivo de rechazo">
            <input value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Ej. Precio no aceptado" />
          </Field>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
            <Button variant="secondary" onClick={() => setRejectId(null)}>Cancelar</Button>
            <Button variant="danger" onClick={() => run(async () => {
              if (!rejectReason.trim()) throw new Error('El motivo es obligatorio');
              await updateStatus.mutateAsync({ quoteId: rejectId, status: 'Rechazada', role, rejectReason: rejectReason.trim() });
              setRejectId(null);
              setRejectReason('');
            }, 'Cotización rechazada.')}>Confirmar rechazo</Button>
          </div>
        </Modal>
      )}
    </PageSection>
  );
}

function QuoteBuilder({ initialClientId, role, onClose, onDone, onError }: {
  initialClientId?: string;
  role: 'Administrador' | 'Vendedor' | 'Almacén';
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
  const clientList = clients.data ?? [];
  const client: Client | undefined = clientList.find((c) => c.id === clientId);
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

      <ProductPicker options={pickerOptions} selectedSkuIds={selectedSkuIds} onAdd={addSku} />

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

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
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

function QuotePrint({ quote, demoNotice, showMargins }: { quote: Quote; demoNotice: string; showMargins: boolean }) {
  return (
    <div className={styles.printContent} data-print="true">
      <div className={styles.quoteHeader}>
        <div className={styles.logoSection}>
          <img 
            src={`${window.location.origin}/logo_amaristo_circular.png`} 
            alt="Amaristo Logo" 
            className={styles.logo}
            crossOrigin="anonymous"
          />
          <div className={styles.companyInfo}>
            <h1>Comercial Amaristo</h1>
            <p>Distribuidora de Bebidas y Licores</p>
          </div>
        </div>
        <div className={styles.quoteMeta}>
          <div className={styles.quoteNumber}>COTIZACIÓN {quote.number}</div>
          <div className={styles.quoteDates}>
            <div>Fecha de emisión: {formatDate(quote.issuedAt)}</div>
            <div>Válida hasta: {formatDate(quote.validUntil)}</div>
          </div>
        </div>
      </div>

      <div className={styles.clientInfo}>
        <p><strong>Cliente:</strong> {quote.clientName}</p>
        <p><strong>Categoría:</strong> {quote.clientLoyaltyLevel}</p>
        <p><strong>Atendido por:</strong> {quote.seller}</p>
      </div>

      <TableWrap>
        <table>
          <thead>
            <tr>
              <th>SKU</th>
              <th>Producto</th>
              <th className={shared.num}>Cantidad</th>
              <th className={shared.num}>Precio Unit.</th>
              <th className={shared.num}>Total</th>
              {showMargins && <th className={shared.num}>Margen</th>}
            </tr>
          </thead>
          <tbody>
            {quote.lines.map((l: QuoteLine) => (
              <tr key={l.id}>
                <td className={shared.num}>{l.code}</td>
                <td>
                  <strong>{l.productName}</strong>
                  <br />
                  <span style={{ fontSize: '0.85rem', color: '#666' }}>{l.presentation}</span>
                </td>
                <td className={shared.num}>{l.quantity}</td>
                <td className={shared.num}>{formatSoles(Math.round(l.lineTotalCents / l.quantity))}</td>
                <td className={shared.num}>{formatSoles(l.lineTotalCents)}</td>
                {showMargins && <td className={shared.num}>{(l.marginRate * 100).toFixed(2)}%</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>

      <div style={{ maxWidth: 400, marginLeft: 'auto', marginTop: 24 }}>
        <div className={shared.totalLine}>
          <span>Base imponible</span>
          <strong>{formatSoles(quote.totals.baseCents)}</strong>
        </div>
        <div className={shared.totalLine}>
          <span>IGV (18%)</span>
          <strong>{formatSoles(quote.totals.igvCents)}</strong>
        </div>
        <div className={`${shared.totalLine} ${shared.totalHighlight}`}>
          <span style={{ fontSize: '1.1rem' }}>TOTAL</span>
          <strong style={{ fontSize: '1.3rem' }}>{formatSoles(quote.totals.totalCents)}</strong>
        </div>
      </div>

      <div className={styles.quoteFooter}>
        <p>Gracias por su preferencia</p>
        <p style={{ marginTop: 8 }}>Para consultas: contacto@amaristo.com | Tel: (01) 234-5678</p>
      </div>
    </div>
  );
}


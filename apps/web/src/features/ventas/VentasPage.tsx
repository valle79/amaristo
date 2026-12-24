import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Send, Ban } from 'lucide-react';
import type { PaymentMethod, Sale } from '@amaristo/domain';
import { useApp } from '@/app/providers/AppProvider';
import { useCancelSale, useClients, useCommunications, usePermissions, useSales, useShareWhatsApp } from '@/data/hooks';
import { PageSection } from '@/ui/PageSection';
import { Badge, Button, EmptyState, ErrorBanner, Field, Modal, Panel, SuccessBanner, TableWrap, formatDate, formatSoles } from '@/ui/Kit';
import { WhatsAppActivity } from '@/ui/WhatsAppActivity';
import { Pagination, usePagination } from '@/ui/Pagination';
import shared from '@/ui/Kit.module.css';

const PAYMENT_METHODS: PaymentMethod[] = ['Efectivo', 'Transferencia', 'Yape/Plin', 'Tarjeta'];

export function VentasPage() {
  const { role, demoNotice } = useApp();
  const perms = usePermissions(role);
  const sales = useSales();
  const clients = useClients();
  const logs = useCommunications();
  const cancel = useCancelSale();
  const share = useShareWhatsApp();
  const navigate = useNavigate();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [method, setMethod] = useState('Todos');
  const [selected, setSelected] = useState<Sale | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const list = (sales.data ?? []).filter((s) => {
    const date = s.soldAt.slice(0, 10);
    return (!from || date >= from) && (!to || date <= to) && (method === 'Todos' || s.paymentMethod === method);
  }).sort((a, b) => b.soldAt.localeCompare(a.soldAt));
  const pagination = usePagination(list);

  const selectedLive = selected ? (sales.data ?? []).find((s) => s.id === selected.id) ?? selected : null;

  const shareSaleOneClick = async (s: Sale): Promise<boolean> => {
    const client = (clients.data ?? []).find((c) => c.id === s.clientId);
    if (!client) {
      setFeedback({ type: 'err', text: `Cliente no encontrado para ${s.number}.` });
      return false;
    }
    setFeedback(null);
    try {
      const { mode, log } = await share.shareSale(s, client, role);
      setFeedback({ type: 'ok', text: mode === 'cloud'
        ? `Venta ${s.number} y comprobante enviados por WhatsApp a ${log.recipient}.`
        : `WhatsApp abierto con el resumen de ${s.number} listo para enviar a ${log.recipient}.` });
      return true;
    } catch (e) {
      setFeedback({ type: 'err', text: e instanceof Error ? e.message : 'No se pudo enviar por WhatsApp' });
      return false;
    }
  };

  return (
    <PageSection
      title="Ventas"
      subtitle="Comprobantes del prototipo, descuento automático de stock por FEFO y reversa al anular."
      actions={perms.manageClientsAndQuote && <Button onClick={() => navigate('/cotizador')}>Ir al cotizador</Button>}
    >
      {feedback?.type === 'ok' && <SuccessBanner message={feedback.text} />}
      {feedback?.type === 'err' && <ErrorBanner message={feedback.text} />}

      <Panel title={`Registro de ventas (${list.length})`}>
        <div className={shared.toolbar}>
          <Field label="Desde"><input type="date" value={from} onChange={(e) => { setFrom(e.target.value); pagination.setPage(1); }} /></Field>
          <Field label="Hasta"><input type="date" value={to} onChange={(e) => { setTo(e.target.value); pagination.setPage(1); }} /></Field>
          <Field label="Medio de pago">
            <select value={method} onChange={(e) => { setMethod(e.target.value); pagination.setPage(1); }}>
              <option value="Todos">Todos</option>
              {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </Field>
        </div>
        <TableWrap style={{ maxHeight: 580 }}>
          <table>
            <thead>
              <tr>
                <th>Número</th><th>Cliente</th><th>Fecha</th><th>Medio de pago</th><th>Vendedor</th>
                <th className={shared.num}>Base</th><th className={shared.num}>IGV</th><th className={shared.num}>Total</th>
                <th>Estado</th><th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {pagination.pageItems.map((s) => (
                <tr key={s.id}>
                  <td className={shared.num}>{s.number}</td>
                  <td>{s.clientName}</td>
                  <td>{formatDate(s.soldAt)}</td>
                  <td>{s.paymentMethod}</td>
                  <td>{s.seller}</td>
                  <td className={shared.num}>{formatSoles(s.baseCents)}</td>
                  <td className={shared.num}>{formatSoles(s.igvCents)}</td>
                  <td className={shared.num}>{formatSoles(s.totalCents)}</td>
                  <td><Badge tone={s.status === 'Confirmada' ? 'green' : 'red'}>{s.status}</Badge></td>
                  <td>
                    <div className={shared.rowActions}>
                      <Button size="sm" variant="secondary" onClick={() => setSelected(s)} title="Ver detalles">
                        <Eye size={16} />
                      </Button>
                      {perms.manageClientsAndQuote && s.status === 'Confirmada' && (
                        <Button size="sm" disabled={share.isPending} onClick={() => void shareSaleOneClick(s)} title="Enviar por WhatsApp">
                          <Send size={16} />
                        </Button>
                      )}
                      {perms.changeSettings && s.status === 'Confirmada' && (
                        <Button size="sm" variant="danger" onClick={() => setCancelId(s.id)} title="Anular venta">
                          <Ban size={16} />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {list.length === 0 && <tr><td colSpan={10}><EmptyState>Sin ventas para los filtros aplicados.</EmptyState></td></tr>}
            </tbody>
          </table>
        </TableWrap>
        <Pagination state={pagination} />
      </Panel>

      {selectedLive && (
        <Modal title={`Venta ${selectedLive.number}`} onClose={() => setSelected(null)} wide>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid var(--oro)', paddingBottom: 12, marginBottom: 12 }}>
            <div><strong style={{ fontFamily: 'var(--font-title)', fontSize: '1.3rem' }}>Comercial Amaristo</strong><br /><span style={{ fontSize: '0.8rem' }}>{demoNotice}</span></div>
            <div style={{ textAlign: 'right' }}><strong>{selectedLive.number}</strong><br /><span>{formatDate(selectedLive.soldAt)} · {selectedLive.paymentMethod}</span></div>
          </div>
          <p><strong>Cliente:</strong> {selectedLive.clientName} · <strong>Vendedor:</strong> {selectedLive.seller} · <strong>Estado:</strong> {selectedLive.status}</p>
          <TableWrap>
            <table>
              <thead><tr><th>SKU</th><th>Producto</th><th className={shared.num}>Cant.</th><th className={shared.num}>P. unit.</th><th className={shared.num}>Total</th></tr></thead>
              <tbody>
                {selectedLive.lines.map((l) => (
                  <tr key={l.id}>
                    <td className={shared.num}>{l.code}</td>
                    <td>{l.productName} · {l.presentation}</td>
                    <td className={shared.num}>{l.quantity}</td>
                    <td className={shared.num}>{formatSoles(l.unitPriceCents)}</td>
                    <td className={shared.num}>{formatSoles(l.lineTotalCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <div style={{ maxWidth: 340, marginLeft: 'auto', marginTop: 12 }}>
            <div className={shared.totalLine}><span>Base imponible</span><strong>{formatSoles(selectedLive.baseCents)}</strong></div>
            <div className={shared.totalLine}><span>IGV</span><strong>{formatSoles(selectedLive.igvCents)}</strong></div>
            <div className={`${shared.totalLine} ${shared.totalHighlight}`}><span>Total</span><strong>{formatSoles(selectedLive.totalCents)}</strong></div>
            {perms.viewMargins && <div className={shared.totalLine}><span>Margen</span><strong>{(selectedLive.marginRate * 100).toFixed(2)} %</strong></div>}
          </div>
          {perms.manageClientsAndQuote && selectedLive.status === 'Confirmada' && (
            <div style={{ marginTop: 14 }}>
              <Button size="sm" disabled={share.isPending} onClick={() => void shareSaleOneClick(selectedLive).then((ok) => { if (ok) setSelected(null); })}>
                <Send size={16} style={{ marginRight: 6 }} />
                Enviar venta por WhatsApp
              </Button>
            </div>
          )}
          <div style={{ marginTop: 18 }}>
            <Panel title="Actividad de WhatsApp">
              <WhatsAppActivity logs={(logs.data ?? []).filter((l) => l.saleId === selectedLive.id)} compact />
            </Panel>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
            <Button variant="secondary" onClick={() => window.print()}>Imprimir</Button>
            <Button onClick={() => setSelected(null)}>Cerrar</Button>
          </div>
        </Modal>
      )}

      {cancelId && (
        <Modal title="Anular venta" onClose={() => setCancelId(null)}>
          <p>Se generará un movimiento de reversa y el stock volverá al kardex. Esta acción no se puede deshacer.</p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
            <Button variant="secondary" onClick={() => setCancelId(null)}>Cancelar</Button>
            <Button variant="danger" disabled={cancel.isPending} onClick={async () => {
              setFeedback(null);
              try {
                await cancel.mutateAsync({ saleId: cancelId, user: role, role });
                setCancelId(null);
                setFeedback({ type: 'ok', text: 'Venta anulada y stock devuelto.' });
              } catch (e) {
                setFeedback({ type: 'err', text: e instanceof Error ? e.message : 'No se pudo anular la venta' });
              }
            }}>Confirmar anulación</Button>
          </div>
        </Modal>
      )}
    </PageSection>
  );
}

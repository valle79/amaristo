import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Send, Ban } from 'lucide-react';
import type { SaleResponse } from '@/types/api';
import { useApp } from '@/app/providers/AppProvider';
import { useCancelSale, useCommunications, usePermissions, useRegisterCommunication, useSales } from '@/data/hooks';
import { useToast } from '@/contexts/ToastContext';
import { executeHandoff } from '@/services/communications/handoff';
import { toErrorMessage } from '@/services/api/api-error';
import { PageSection } from '@/ui/PageSection';
import { Badge, Button, EmptyState, ErrorBanner, Field, Modal, Panel, TableWrap, formatDate } from '@/ui/Kit';
import { WhatsAppActivity } from '@/ui/WhatsAppActivity';
import { Pagination, useServerPagination } from '@/ui/Pagination';
import { formatPercent, formatSolesOptional } from '@/utils/format';
import shared from '@/ui/Kit.module.css';

export function VentasPage() {
  const { role } = useApp();
  const perms = usePermissions(role);
  const toast = useToast();
  const navigate = useNavigate();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<SaleResponse | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);

  const fromIso = from ? new Date(`${from}T00:00:00`).toISOString() : undefined;
  const toIso = to ? new Date(`${to}T23:59:59`).toISOString() : undefined;

  const salesQ = useSales({ page, size, sort: 'soldAt,desc', from: fromIso, to: toIso, status: status || undefined });
  const pagination = useServerPagination(salesQ.data, page, setPage, setSize);
  const activityQ = useCommunications(selected ? { saleId: selected.id, size: 100 } : undefined);
  const cancel = useCancelSale();
  const send = useRegisterCommunication();

  const shareSale = async (sale: SaleResponse) => {
    try {
      const response = await send.mutateAsync({
        clientId: sale.clientId,
        saleId: sale.id,
        channel: 'WhatsApp',
        recipient: '',
      });
      await executeHandoff(response);
      toast.success('Comunicación registrada', response.handoff.instructions);
      return true;
    } catch (error) {
      toast.error('No se pudo registrar la comunicación', toErrorMessage(error));
      return false;
    }
  };

  const handleCancel = async () => {
    if (!cancelId) return;
    try {
      await cancel.mutateAsync(cancelId);
      toast.success('Venta anulada', 'El stock fue restaurado en el kardex.');
      setCancelId(null);
      setSelected(null);
    } catch (error) {
      toast.error('No se pudo anular la venta', toErrorMessage(error));
    }
  };

  const updateFilter = (setter: (value: string) => void, value: string) => {
    setter(value);
    setPage(0);
  };

  return (
    <PageSection
      title="Ventas"
      subtitle="Comprobantes y anulaciones gestionadas por el servidor con descuento FEFO y reversa de inventario."
      actions={perms.manageClientsAndQuote && <Button onClick={() => navigate('/cotizador')}>Ir al cotizador</Button>}
    >
      {salesQ.isError && <ErrorBanner message={toErrorMessage(salesQ.error)} />}

      <Panel title={`Registro de ventas (${pagination.totalItems})`}>
        <div className={shared.toolbar}>
          <Field label="Desde"><input type="date" value={from} onChange={(e) => updateFilter(setFrom, e.target.value)} /></Field>
          <Field label="Hasta"><input type="date" value={to} onChange={(e) => updateFilter(setTo, e.target.value)} /></Field>
          <Field label="Estado">
            <select value={status} onChange={(e) => updateFilter(setStatus, e.target.value)}>
              <option value="">Todos</option>
              <option value="Confirmada">Confirmada</option>
              <option value="Anulada">Anulada</option>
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
                  <td className={shared.num}>{formatSolesOptional(s.baseCents)}</td>
                  <td className={shared.num}>{formatSolesOptional(s.igvCents)}</td>
                  <td className={shared.num}>{formatSolesOptional(s.totalCents)}</td>
                  <td><Badge tone={s.status === 'Confirmada' ? 'green' : 'red'}>{s.status}</Badge></td>
                  <td>
                    <div className={shared.rowActions}>
                      <Button size="sm" variant="secondary" onClick={() => setSelected(s)} title="Ver detalles">
                        <Eye size={16} />
                      </Button>
                      {perms.viewCommunications && s.status === 'Confirmada' && (
                        <Button size="sm" disabled={send.isPending} onClick={() => void shareSale(s)} title="Compartir por WhatsApp">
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
              {!salesQ.isLoading && pagination.pageItems.length === 0 && (
                <tr><td colSpan={10}><EmptyState>Sin ventas para los filtros aplicados.</EmptyState></td></tr>
              )}
            </tbody>
          </table>
        </TableWrap>
        <Pagination state={pagination} />
      </Panel>

      {selected && (
        <Modal title={`Venta ${selected.number}`} onClose={() => setSelected(null)} wide>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid var(--oro)', paddingBottom: 12, marginBottom: 12 }}>
            <div><strong style={{ fontFamily: 'var(--font-title)', fontSize: '1.3rem' }}>Comercial Amaristo</strong><br /><span style={{ fontSize: '0.8rem' }}>Comprobante de venta</span></div>
            <div style={{ textAlign: 'right' }}><strong>{selected.number}</strong><br /><span>{formatDate(selected.soldAt)} · {selected.paymentMethod}</span></div>
          </div>
          <p><strong>Cliente:</strong> {selected.clientName} · <strong>Vendedor:</strong> {selected.seller} · <strong>Estado:</strong> {selected.status}</p>
          <TableWrap>
            <table>
              <thead><tr><th>SKU</th><th>Producto</th><th className={shared.num}>Cant.</th><th className={shared.num}>P. unit.</th><th className={shared.num}>Total</th></tr></thead>
              <tbody>
                {selected.lines.map((l) => (
                  <tr key={l.id}>
                    <td className={shared.num}>{l.code}</td>
                    <td>{l.productName} · {l.presentation}</td>
                    <td className={shared.num}>{l.quantity}</td>
                    <td className={shared.num}>{formatSolesOptional(l.unitPriceCents)}</td>
                    <td className={shared.num}>{formatSolesOptional(l.lineTotalCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <div style={{ maxWidth: 340, marginLeft: 'auto', marginTop: 12 }}>
            <div className={shared.totalLine}><span>Base imponible</span><strong>{formatSolesOptional(selected.baseCents)}</strong></div>
            <div className={shared.totalLine}><span>IGV</span><strong>{formatSolesOptional(selected.igvCents)}</strong></div>
            <div className={`${shared.totalLine} ${shared.totalHighlight}`}><span>Total</span><strong>{formatSolesOptional(selected.totalCents)}</strong></div>
            {perms.viewMargins && <div className={shared.totalLine}><span>Margen</span><strong>{formatPercent(selected.marginRate, 2)}</strong></div>}
          </div>
          {perms.viewCommunications && selected.status === 'Confirmada' && (
            <div style={{ marginTop: 14 }}>
              <Button size="sm" disabled={send.isPending} onClick={() => void shareSale(selected)}>
                <Send size={16} style={{ marginRight: 6 }} />
                Compartir por WhatsApp
              </Button>
            </div>
          )}
          <div style={{ marginTop: 18 }}>
            <Panel title="Actividad de WhatsApp">
              <WhatsAppActivity logs={activityQ.data?.content ?? []} compact />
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
          <p>Se generará un documento de reversa y el stock volverá al kardex. Esta acción no se puede deshacer.</p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
            <Button variant="secondary" onClick={() => setCancelId(null)}>Cancelar</Button>
            <Button variant="danger" disabled={cancel.isPending} onClick={() => void handleCancel()}>Confirmar anulación</Button>
          </div>
        </Modal>
      )}
    </PageSection>
  );
}

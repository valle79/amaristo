import { useMemo, useState } from 'react';
import {
  CHANNEL_LABELS,
  canAccessModule,
  type CommunicationChannel,
  type CommunicationStatus,
} from '@amaristo/domain';
import { useApp } from '../../app/providers/AppProvider';
import { useClients, useCommunications } from '../../data/hooks';
import { Badge, EmptyState, Metric, Panel, TableWrap, formatDate } from '../../ui/Kit';
import { Pagination, usePagination } from '../../ui/Pagination';
import { CommunicationComposer } from './CommunicationComposer';
import styles from './ComunicacionesPage.module.css';

export function ComunicacionesPage() {
  const { role } = useApp();
  const { data: clients = [] } = useClients();
  const { data: logs = [] } = useCommunications();
  const [clientId, setClientId] = useState('');
  const [channelFilter, setChannelFilter] = useState<CommunicationChannel | 'Todos'>('Todos');
  const [statusFilter, setStatusFilter] = useState<CommunicationStatus | 'Todos'>('Todos');

  const selectedClient = clients.find((c) => c.id === clientId) ?? clients[0];
  const filtered = useMemo(() => logs.filter((l) =>
    (channelFilter === 'Todos' || l.channel === channelFilter) &&
    (statusFilter === 'Todos' || l.status === statusFilter),
  ), [logs, channelFilter, statusFilter]);
  const pagination = usePagination(filtered);
  const pending = logs.filter((l) => l.status === 'Pendiente de integración').length;
  const social = logs.filter((l) => l.channel === 'Instagram' || l.channel === 'Facebook' || l.channel === 'TikTok').length;

  if (!canAccessModule(role, 'communications')) {
    return <EmptyState>Tu rol no tiene acceso al módulo de comunicaciones.</EmptyState>;
  }

  return (
    <div className={styles.page}>
      <div className={styles.metrics}>
        <Metric label="Comunicaciones registradas" value={String(logs.length)} detail="Traza de mensajes y enlaces" />
        <Metric label="Pendientes de API" value={String(pending)} detail="Redes sociales sin credenciales" tone="gold" />
        <Metric label="Redes sociales" value={String(social)} detail="Instagram · Facebook · TikTok" />
        <Metric label="Clientes con consentimiento" value={String(clients.filter((c) => c.contactConsent).length)} detail={`De ${clients.length} clientes`} />
      </div>

      <div className={styles.layout}>
        <Panel title="Preparar comunicación" subtitle="Consentimiento, plantillas y entrega manual verificable">
          <div className={styles.clientPicker}>
            <label htmlFor="com-cliente">Cliente</label>
            <select
              id="com-cliente"
              value={selectedClient?.id ?? ''}
              onChange={(e) => setClientId(e.target.value)}
            >
              {clients.map((c) => <option key={c.id} value={c.id}>{c.tradeName} · {c.phone}</option>)}
            </select>
          </div>
          {selectedClient ? (
            <CommunicationComposer client={selectedClient} role={role} user={role} />
          ) : (
            <EmptyState>No hay clientes registrados.</EmptyState>
          )}
        </Panel>

        <Panel
          title="Bitácora de envíos"
          subtitle="Los mensajes de redes quedan pendientes hasta conectar sus APIs oficiales"
          actions={
            <div className={styles.filters}>
              <select value={channelFilter} onChange={(e) => { setChannelFilter(e.target.value as CommunicationChannel | 'Todos'); pagination.setPage(1); }} aria-label="Filtrar por canal">
                <option value="Todos">Todos los canales</option>
                {(Object.keys(CHANNEL_LABELS) as CommunicationChannel[]).map((c) => <option key={c} value={c}>{CHANNEL_LABELS[c]}</option>)}
              </select>
              <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as CommunicationStatus | 'Todos'); pagination.setPage(1); }} aria-label="Filtrar por estado">
                <option value="Todos">Todos los estados</option>
                <option value="Enviado (manual)">Enviado (manual)</option>
                <option value="Pendiente de integración">Pendiente de integración</option>
                <option value="Entregado">Entregado</option>
                <option value="Error">Error</option>
              </select>
            </div>
          }
        >
          <TableWrap>
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Cliente</th>
                  <th>Canal</th>
                  <th>Estado</th>
                  <th>Mensaje</th>
                </tr>
              </thead>
              <tbody>
                {pagination.pageItems.map((log) => (
                  <tr key={log.id}>
                    <td>{formatDate(log.date)}</td>
                    <td>{log.clientName}</td>
                    <td>{CHANNEL_LABELS[log.channel]}</td>
                    <td>
                      <Badge tone={log.status === 'Enviado (manual)' || log.status === 'Entregado' ? 'green' : log.status === 'Error' ? 'red' : 'gold'}>
                        {log.status}
                      </Badge>
                    </td>
                    <td className={styles.messageCell} title={log.message}>{log.message}</td>
                  </tr>
                ))}
                {filtered.length === 0 && <tr><td colSpan={5}>Sin registros para los filtros seleccionados.</td></tr>}
              </tbody>
            </table>
          </TableWrap>
          <Pagination state={pagination} />
        </Panel>
      </div>
    </div>
  );
}

import { Badge, Button, EmptyState, TableWrap, formatDate } from './Kit';
import { Pagination, usePagination } from './Pagination';
import type { CommunicationLog, CommunicationStatus } from '@amaristo/domain';

function tone(status: CommunicationStatus): 'neutral' | 'gold' | 'green' | 'red' {
  if (status === 'Entregado' || status === 'Leído' || status === 'Enviado al proveedor' || status === 'Enviado (manual)') return 'green';
  if (status === 'Fallido' || status === 'Error') return 'red';
  return 'gold';
}

export function WhatsAppActivity({ logs, onRetry, compact = false }: {
  logs: CommunicationLog[];
  onRetry?: (logId: string) => void;
  compact?: boolean;
}) {
  const sorted = logs.filter((l) => l.channel === 'WhatsApp').sort((a, b) => b.date.localeCompare(a.date));
  const pagination = usePagination(sorted, compact ? 10 : undefined);
  if (sorted.length === 0) return <EmptyState>Sin envíos por WhatsApp registrados.</EmptyState>;
  return (
    <>
      <TableWrap style={compact ? { maxHeight: 200 } : undefined}>
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Destinatario</th>
              <th>Estado</th>
              {!compact && <th>Mensaje / detalle</th>}
              {onRetry && <th>Acción</th>}
            </tr>
          </thead>
          <tbody>
            {pagination.pageItems.map((l) => (
              <tr key={l.id}>
                <td>{formatDate(l.date)}</td>
                <td>{l.recipient || 'Administrador'}</td>
                <td>
                  <Badge tone={tone(l.status)}>{l.status}</Badge>
                  {l.error && <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', maxWidth: 260 }}>{l.error}</div>}
                </td>
                {!compact && <td style={{ maxWidth: 360, whiteSpace: 'pre-wrap', fontSize: '0.78rem' }}>{l.message}</td>}
                {onRetry && (
                  <td>
                    {l.status === 'Fallido' && l.kind === 'stock_alert'
                      ? <Button type="button" size="sm" variant="secondary" onClick={() => onRetry(l.id)}>Reintentar</Button>
                      : ''}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
      <Pagination state={pagination} compact={compact} />
    </>
  );
}

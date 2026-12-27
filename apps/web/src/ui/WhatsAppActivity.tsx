import { Badge, Button, EmptyState, TableWrap, formatDate } from './Kit';
import { Pagination, usePagination } from './Pagination';
import type { CommunicationLogResponse } from '@/types/api';

function tone(status: CommunicationLogResponse['status']): 'neutral' | 'gold' | 'green' | 'red' {
  if (status === 'Entregado' || status === 'Leído' || status === 'Enviado al proveedor' || status === 'Enviado (manual)') return 'green';
  if (status === 'Fallido' || status === 'Error') return 'red';
  return 'gold';
}

function canRetry(status: CommunicationLogResponse['status']): boolean {
  return status === 'Fallido' || status === 'Error';
}

export function WhatsAppActivity({ logs, compact = false, onRetry }: {
  logs: CommunicationLogResponse[];
  compact?: boolean;
  onRetry?: (logId: string) => void;
}) {
  const sorted = logs.filter((l) => l.channel === 'WhatsApp');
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
              {onRetry && <th></th>}
            </tr>
          </thead>
          <tbody>
            {pagination.pageItems.map((l) => (
              <tr key={l.id}>
                <td>{formatDate(l.date)}</td>
                <td>{l.recipient || 'Administrador'}</td>
                <td>
                  <Badge tone={tone(l.status)}>{l.status}</Badge>
                  {l.error && <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', maxWidth: 260 }}>{l.error}</div>}
                </td>
                {!compact && <td style={{ maxWidth: 360, whiteSpace: 'pre-wrap', fontSize: '0.78rem' }}>{l.message}</td>}
                {onRetry && (
                  <td>
                    {canRetry(l.status) && (
                      <Button type="button" size="sm" variant="secondary" onClick={() => onRetry(l.id)}>Reintentar</Button>
                    )}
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

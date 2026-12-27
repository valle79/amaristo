export type TaskPriority = 'CRITICA' | 'URGENTE' | 'IMPORTANTE' | 'INFORMATIVA';
export type TaskStatus = 'pending' | 'completed' | 'snoozed';
export type TaskModule = 'inventario' | 'clientes' | 'cotizaciones' | 'ventas' | 'compras';

export interface TaskAction {
  label: string;
  route: string;
  query?: Record<string, string>;
}

export interface OperationalTask {
  id: string;
  fingerprint: string;
  module: TaskModule;
  type: string;
  priority: TaskPriority;
  status: TaskStatus;
  title: string;
  description: string;
  recommendedAction: string;
  entityType: string;
  entityId: string;
  entityLabel?: string;
  route: string;
  actionLabel?: string;
  responsibleRole?: string;
  dueAt?: string;
  createdAt: string;
  updatedAt: string;
  detectedAt: string;
  completedAt?: string;
  completedBy?: string;
  snoozedUntil?: string;
  snoozedBy?: string;
  notes?: string;
  metadata?: Record<string, string | number | boolean | undefined>;
}

export interface TaskCompletion {
  taskId: string;
  completedAt: string;
  completedBy: string;
  note?: string;
}

export interface TaskSnooze {
  taskId: string;
  snoozedUntil: string;
  snoozedBy: string;
  note?: string;
}

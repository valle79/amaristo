import type { TaskModule, TaskPriority } from '../entities/task';
import type { Config } from './config';

export interface NotificationPreferences {
  showOnLogin: boolean;
  reminderHours: number;
  maxTasks: number;
  quoteFollowUpDays: number;
  clientFollowUpDays: number;
  expirySoonDaysOverride?: number;
  modules: Record<TaskModule, boolean>;
  quietStartHour?: number;
  quietEndHour?: number;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  showOnLogin: true,
  reminderHours: 24,
  maxTasks: 60,
  quoteFollowUpDays: 3,
  clientFollowUpDays: 15,
  modules: {
    inventario: true,
    clientes: true,
    cotizaciones: true,
    ventas: true,
    compras: true,
  },
};

export interface TaskRuleConfig {
  quoteFollowUpDays: number;
  clientFollowUpDays: number;
  expirySoonDays: number;
  noRotationDays: number;
}

export function taskRuleConfig(config: Config, prefs?: Partial<NotificationPreferences>): TaskRuleConfig {
  return {
    quoteFollowUpDays: prefs?.quoteFollowUpDays ?? DEFAULT_NOTIFICATION_PREFERENCES.quoteFollowUpDays,
    clientFollowUpDays: prefs?.clientFollowUpDays ?? DEFAULT_NOTIFICATION_PREFERENCES.clientFollowUpDays,
    expirySoonDays: prefs?.expirySoonDaysOverride ?? config.expirySoonDays,
    noRotationDays: config.noRotationDays,
  };
}

export function priorityWeight(priority: TaskPriority): number {
  switch (priority) {
    case 'CRITICA': return 4;
    case 'URGENTE': return 3;
    case 'IMPORTANTE': return 2;
    case 'INFORMATIVA': return 1;
  }
}

export function sortTasks<T extends { priority: TaskPriority; dueAt?: string; detectedAt: string }>(tasks: T[]): T[] {
  return [...tasks].sort((a, b) => {
    const pw = priorityWeight(b.priority) - priorityWeight(a.priority);
    if (pw !== 0) return pw;
    const ad = a.dueAt ?? '9999-12-31T23:59:59.999Z';
    const bd = b.dueAt ?? '9999-12-31T23:59:59.999Z';
    if (ad !== bd) return ad.localeCompare(bd);
    return b.detectedAt.localeCompare(a.detectedAt);
  });
}

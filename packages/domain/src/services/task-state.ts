import type { TaskSnooze, TaskStatus } from '../entities/task';
import type { NotificationPreferences } from '../rules/tasks';
import { DEFAULT_NOTIFICATION_PREFERENCES } from '../rules/tasks';

export interface TaskUserState {
  fingerprint: string;
  status: TaskStatus;
  completedAt?: string;
  completedBy?: string;
  snoozedUntil?: string;
  snoozedBy?: string;
  note?: string;
  updatedAt: string;
}

export interface TaskStateStore {
  dismissedWelcomeAt?: string;
  lastSeenAt?: string;
  preferences: NotificationPreferences;
  states: Record<string, TaskUserState>;
}

export function defaultTaskStateStore(): TaskStateStore {
  return { preferences: { ...DEFAULT_NOTIFICATION_PREFERENCES }, states: {} };
}

export function applyTaskState<T extends { fingerprint: string; status: TaskStatus; completedAt?: string; completedBy?: string; snoozedUntil?: string; snoozedBy?: string; notes?: string }>(
  tasks: T[],
  store: TaskStateStore,
  now: string,
): T[] {
  return tasks.map((t) => {
    const st = store.states[t.fingerprint];
    if (!st) return t;
    if (st.status === 'completed') {
      return { ...t, status: 'completed', completedAt: st.completedAt, completedBy: st.completedBy, notes: st.note ?? t.notes };
    }
    if (st.status === 'snoozed') {
      if (st.snoozedUntil && st.snoozedUntil > now) {
        return { ...t, status: 'snoozed', snoozedUntil: st.snoozedUntil, snoozedBy: st.snoozedBy, notes: st.note ?? t.notes };
      }
      // snooze expired -> return to pending
      return { ...t, status: 'pending', snoozedUntil: undefined, snoozedBy: undefined };
    }
    return t;
  });
}

export function upsertTaskState(store: TaskStateStore, fingerprint: string, patch: Partial<TaskUserState>, now: string): TaskStateStore {
  const prev = store.states[fingerprint];
  return {
    ...store,
    states: {
      ...store.states,
      [fingerprint]: {
        fingerprint,
        status: patch.status ?? prev?.status ?? 'pending',
        completedAt: patch.completedAt ?? prev?.completedAt,
        completedBy: patch.completedBy ?? prev?.completedBy,
        snoozedUntil: patch.snoozedUntil ?? prev?.snoozedUntil,
        snoozedBy: patch.snoozedBy ?? prev?.snoozedBy,
        note: patch.note ?? prev?.note,
        updatedAt: now,
      },
    },
  };
}


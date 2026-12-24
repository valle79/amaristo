import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Role } from '@amaristo/domain';

interface AppContextValue {
  role: Role;
  setRole: (role: Role) => void;
  demoNotice: string;
}

const AppContext = createContext<AppContextValue | null>(null);
const ROLE_KEY = 'amaristo-role';

function readRole(): Role {
  const stored = localStorage.getItem(ROLE_KEY);
  if (stored === 'Administrador' || stored === 'Vendedor' || stored === 'Almacén') return stored;
  return 'Administrador';
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<Role>(readRole);
  const setRole = (next: Role) => {
    localStorage.setItem(ROLE_KEY, next);
    setRoleState(next);
  };
  const value = useMemo(
    () => ({ role, setRole, demoNotice: 'Prototipo · datos de demostración' }),
    [role],
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}

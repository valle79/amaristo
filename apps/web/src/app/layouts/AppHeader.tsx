import { useLocation } from 'react-router-dom';
import { Menu } from 'lucide-react';
import type { Role } from '@amaristo/domain';
import { getRouteMeta } from '../navigation/navigation';
import styles from './AppHeader.module.css';

const ROLES: Role[] = ['Administrador', 'Vendedor', 'Almacén'];

interface AppHeaderProps {
  role: Role;
  setRole: (role: Role) => void;
  demoNotice: string;
  onOpenMobile: () => void;
}

export function AppHeader({ role, setRole, demoNotice, onOpenMobile }: AppHeaderProps) {
  const { pathname } = useLocation();
  const meta = getRouteMeta(pathname);

  return (
    <header className={styles.header}>
      <div className={styles.left}>
        <button
          type="button"
          className={styles.menuButton}
          onClick={onOpenMobile}
          aria-label="Abrir menú de navegación"
        >
          <Menu size={20} aria-hidden="true" />
        </button>
        <div className={styles.titleBlock}>
          <nav className={styles.breadcrumb} aria-label="Ruta de navegación">
            <span>Comercial Amaristo</span>
            <span className={styles.sep} aria-hidden="true">/</span>
            <span>{meta.crumb}</span>
            <span className={styles.sep} aria-hidden="true">/</span>
            <strong>{meta.title}</strong>
          </nav>
          <p className={styles.pageTitle}>{meta.title}</p>
        </div>
      </div>
      <div className={styles.right}>
        <span className={styles.demoBadge} aria-label="Aviso de prototipo">{demoNotice}</span>
        <label className={styles.roleLabel}>
          <span>Rol (simulado)</span>
          <select
            className={styles.roleSelect}
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            aria-label="Seleccionar rol simulado"
          >
            {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
      </div>
    </header>
  );
}

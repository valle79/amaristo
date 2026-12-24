import { NavLink, useLocation } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Role } from '@amaristo/domain';
import { getNavigationForRole } from '../navigation/navigation';
import styles from './Sidebar.module.css';

interface SidebarProps {
  role: Role;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
}

export function Sidebar({ role, collapsed, mobileOpen, onToggleCollapse, onCloseMobile }: SidebarProps) {
  const sections = getNavigationForRole(role);
  const location = useLocation();

  return (
    <>
      {mobileOpen && <div className={styles.overlay} onClick={onCloseMobile} aria-hidden="true" />}
      <aside
        className={`${styles.sidebar} ${collapsed ? styles.collapsed : ''} ${mobileOpen ? styles.mobileOpen : ''}`}
        aria-label="Navegación principal"
      >
        <div className={styles.brand}>
          <div className={styles.logoFrame}>
            <img src="/logo_amaristo_circular.png" alt="Logo de Comercial Amaristo" className={styles.logo} />
          </div>
          <div className={styles.brandText}>
            <span className={styles.kicker}>Comercial</span>
            <strong className={styles.brandName}>Amaristo</strong>
            <span className={styles.brandSub}>Libro de la bodega</span>
          </div>
        </div>

        <div className={styles.rule} aria-hidden="true" />

        <nav className={styles.nav}>
          {sections.map((section) => (
            <div key={section.title} className={styles.group}>
              <p className={styles.groupTitle}>{section.title}</p>
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    title={collapsed ? item.label : undefined}
                    aria-label={item.label}
                    aria-current={location.pathname === item.to ? 'page' : undefined}
                    onClick={onCloseMobile}
                    className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`}
                  >
                    <span className={styles.activeBar} aria-hidden="true" />
                    <Icon size={18} strokeWidth={1.75} aria-hidden="true" className={styles.icon} />
                    <span className={styles.label}>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className={styles.bottom}>
          <div className={styles.userInfo}>
            <span className={styles.userDot} aria-hidden="true">{role.charAt(0)}</span>
            <div className={styles.userText}>
              <span className={styles.userRole}>{role}</span>
              <span className={styles.userHint}>Rol simulado · acceso local</span>
            </div>
          </div>
          <button
            type="button"
            className={styles.collapseButton}
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expandir navegación' : 'Contraer navegación'}
            title={collapsed ? 'Expandir navegación' : 'Contraer navegación'}
          >
            {collapsed ? <ChevronRight size={16} aria-hidden="true" /> : <ChevronLeft size={16} aria-hidden="true" />}
            {!collapsed && <span>Contraer menú</span>}
          </button>
        </div>
      </aside>
    </>
  );
}

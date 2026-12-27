import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, LogOut, LogOut as LogOutAllIcon, Menu, X, AlertTriangle, ChevronDown } from 'lucide-react';
import { getRouteMeta } from '../navigation/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useRiskClients, useStockAlerts } from '@/data/hooks';
import { Badge, Button, Modal } from '@/ui/Kit';
import styles from './AppHeader.module.css';

interface AppHeaderProps {
  onOpenMobile: () => void;
}

interface Notice {
  key: string;
  tone: 'red' | 'gold' | 'plum' | 'neutral';
  label: string;
  title: string;
  description: string;
  route: string;
}

export function AppHeader({ onOpenMobile }: AppHeaderProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, permissions, logout, logoutAll } = useAuth();
  const toast = useToast();
  const meta = getRouteMeta(pathname);
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false);
  const [dismissed, setDismissed] = useState<string[]>([]);

  const alertsQ = useStockAlerts(permissions.manageInventory);
  const riskQ = useRiskClients(permissions.manageClientsAndQuote);

  const notices = useMemo<Notice[]>(() => {
    const items: Notice[] = [];
    if (permissions.manageInventory) {
      for (const alert of alertsQ.data?.alerts ?? []) {
        items.push({
          key: `alert-${alert.skuId}-${alert.type}`,
          tone: alert.type === 'Agotado' || alert.type === 'Por vencer' ? 'red' : 'gold',
          label: 'Inventario',
          title: `${alert.type} · ${alert.code}`,
          description: alert.detail,
          route: `/inventario?tab=alertas`,
        });
      }
    }
    if (permissions.manageClientsAndQuote) {
      for (const client of riskQ.data ?? []) {
        items.push({
          key: `client-${client.id}`,
          tone: 'plum',
          label: 'Clientes',
          title: `En riesgo · ${client.tradeName}`,
          description: client.suggestedAction ?? 'Revisar actividad reciente del cliente.',
          route: `/clientes?stage=${encodeURIComponent('En riesgo')}`,
        });
      }
    }
    return items.filter((item) => !dismissed.includes(item.key));
  }, [alertsQ.data, riskQ.data, permissions.manageInventory, permissions.manageClientsAndQuote, dismissed]);

  const initials = (user?.fullName ?? 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  const handleLogoutAll = async () => {
    setConfirmLogoutAll(false);
    setMenuOpen(false);
    try {
      await logoutAll();
      toast.success('Sesiones cerradas', 'Se cerraron todas las sesiones del usuario.');
      navigate('/login', { replace: true });
    } catch (error) {
      toast.error('No se pudieron cerrar todas las sesiones', error instanceof Error ? error.message : undefined);
    }
  };

  return (
    <header className={styles.header}>
      <div className={styles.left}>
        <button type="button" className={styles.menuButton} onClick={onOpenMobile} aria-label="Abrir menú de navegación">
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
        <button
          type="button"
          className={styles.bellButton}
          onClick={() => { setOpen((value) => !value); setMenuOpen(false); }}
          aria-label={`Notificaciones: ${notices.length} pendientes`}
          aria-expanded={open}
        >
          <Bell size={18} aria-hidden="true" />
          {notices.length > 0 && <span className={styles.bellCount}>{notices.length > 99 ? '99+' : notices.length}</span>}
        </button>

        <div className={styles.userMenu}>
          <button type="button" className={styles.userButton} onClick={() => { setMenuOpen((value) => !value); setOpen(false); }} aria-expanded={menuOpen}>
            <span className={styles.avatar} aria-hidden="true">{initials}</span>
            <span className={styles.userMeta}>
              <span className={styles.userName}>{user?.fullName}</span>
              <span className={styles.userRole}>{user?.role}</span>
            </span>
            <ChevronDown size={14} />
          </button>
          {menuOpen && (
            <div className={styles.userDropdown} role="menu">
              <div className={styles.userDropdownHeader}>
                <strong>{user?.fullName}</strong>
                <span>{user?.email}</span>
                <span>{user?.role}</span>
              </div>
              <button type="button" className={styles.dropdownItem} onClick={handleLogout}>
                <LogOut size={15} /> Cerrar sesión
              </button>
              <button type="button" className={`${styles.dropdownItem} ${styles.danger}`} onClick={() => setConfirmLogoutAll(true)}>
                <LogOutAllIcon size={15} /> Cerrar todas las sesiones
              </button>
            </div>
          )}
        </div>
      </div>

      {open && (
        <div className={styles.notifPanel} role="dialog" aria-label="Centro de notificaciones">
          <div className={styles.notifHeader}>
            <div>
              <strong className={styles.notifTitle}>Alertas del sistema</strong>
              <p className={styles.notifSub}>{notices.length} avisos activos</p>
            </div>
            <button type="button" className={styles.iconBtn} onClick={() => setOpen(false)} aria-label="Cerrar"><X size={16} /></button>
          </div>
          <div className={styles.notifList}>
            {notices.length === 0 && <p className={styles.empty}>No hay alertas activas en este momento.</p>}
            {notices.slice(0, 30).map((notice) => (
              <div key={notice.key} className={styles.notifItem}>
                <div className={styles.notifItemTop}>
                  <Badge tone={notice.tone}>{notice.label}</Badge>
                  <span className={styles.notifModule}>Dato del servidor</span>
                </div>
                <p className={styles.notifItemTitle}>{notice.title}</p>
                <p className={styles.notifItemDesc}>{notice.description}</p>
                <div className={styles.notifActions}>
                  <button
                    type="button"
                    className={styles.dropdownItem}
                    style={{ width: 'auto', border: '1px solid var(--border-strong)', padding: '6px 10px' }}
                    onClick={() => { setOpen(false); navigate(notice.route); }}
                  >
                    Ver detalle →
                  </button>
                  <button
                    type="button"
                    className={styles.dropdownItem}
                    style={{ width: 'auto', padding: '6px 10px' }}
                    onClick={() => setDismissed((current) => [...current, notice.key])}
                  >
                    <AlertTriangle size={13} /> Descartar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {confirmLogoutAll && (
        <Modal
          title="Cerrar todas las sesiones"
          description="Se revocarán los tokens de todos los dispositivos asociados a su cuenta. Deberá iniciar sesión nuevamente."
          onClose={() => setConfirmLogoutAll(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirmLogoutAll(false)}>Cancelar</Button>
              <Button variant="danger" onClick={() => void handleLogoutAll()}>Confirmar</Button>
            </>
          }
        >
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>¿Desea continuar?</p>
        </Modal>
      )}
    </header>
  );
}

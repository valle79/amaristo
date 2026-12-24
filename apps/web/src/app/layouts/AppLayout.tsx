import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useApp } from '../providers/AppProvider';
import { Sidebar } from './Sidebar';
import { AppHeader } from './AppHeader';
import styles from './AppLayout.module.css';

const COLLAPSE_KEY = 'amaristo-sidebar-collapsed';

function readCollapsed(): boolean {
  return localStorage.getItem(COLLAPSE_KEY) === 'true';
}

export function AppLayout() {
  const { role, setRole, demoNotice } = useApp();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState<boolean>(readCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(COLLAPSE_KEY, String(next));
      return next;
    });
  };

  return (
    <div className={`${styles.shell} ${collapsed ? styles.shellCollapsed : ''}`}>
      <Sidebar
        role={role}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onToggleCollapse={toggleCollapse}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className={styles.content}>
        <AppHeader
          role={role}
          setRole={setRole}
          demoNotice={demoNotice}
          onOpenMobile={() => setMobileOpen(true)}
        />
        <main className={styles.main}>
          <Outlet />
        </main>
        <footer className={styles.footer}>
          <span>Comercial Amaristo</span>
          <span className={styles.footerDot} aria-hidden="true">·</span>
          <span>{demoNotice}</span>
        </footer>
      </div>
    </div>
  );
}

import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { centsToSoles, formatDate as formatIsoDate } from '@amaristo/domain';
import styles from './Kit.module.css';

export function formatSoles(cents: number): string {
  return `S/ ${centsToSoles(cents).toFixed(2)}`;
}

export function formatDate(iso?: string): string {
  if (!iso) return '—';
  return formatIsoDate(iso);
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md' }) {
  return <button {...props} className={`${styles.btn} ${styles[`btn_${variant}`]} ${styles[`btn_${size}`]} ${className}`} />;
}

export function Panel({ title, subtitle, actions, children, className = '' }: {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`${styles.panel} ${className}`}>
      {(title || actions) && (
        <div className={styles.panelHeader}>
          <div>
            {title && <h3 className={styles.panelTitle}>{title}</h3>}
            {subtitle && <p className={styles.panelSubtitle}>{subtitle}</p>}
          </div>
          {actions && <div className={styles.panelActions}>{actions}</div>}
        </div>
      )}
      <div className={styles.panelBody}>{children}</div>
    </section>
  );
}

export function Badge({ tone = 'neutral', children }: { tone?: 'neutral' | 'gold' | 'green' | 'red' | 'plum'; children: ReactNode }) {
  return <span className={`${styles.badge} ${styles[`badge_${tone}`]}`}>{children}</span>;
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className={styles.field}>
      <span className={styles.fieldLabel}>{label}</span>
      {children}
      {error ? <span className={styles.fieldError}>{error}</span> : hint ? <span className={styles.fieldHint}>{hint}</span> : null}
    </label>
  );
}

export function Modal({ title, onClose, children, wide = false }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={styles.overlay} role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`${styles.modal} ${wide ? styles.modalWide : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className={styles.modalHeader}>
          <h2 className={styles.modalTitle}>{title}</h2>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Cerrar">Cerrar</Button>
        </div>
        <div className={styles.modalBody}>{children}</div>
      </div>
    </div>
  );
}

export function Metric({ label, value, detail, tone }: { label: string; value: string; detail?: string; tone?: 'default' | 'gold' | 'alert' }) {
  return (
    <div className={`${styles.metric} ${tone === 'gold' ? styles.metricGold : tone === 'alert' ? styles.metricAlert : ''}`}>
      <span className={styles.metricLabel}>{label}</span>
      <strong className={styles.metricValue}>{value}</strong>
      {detail && <span className={styles.metricDetail}>{detail}</span>}
    </div>
  );
}

export function TableWrap({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div className={styles.tableWrap} style={style}>{children}</div>;
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className={styles.empty}>{children}</p>;
}

export function ErrorBanner({ message }: { message?: string }) {
  if (!message) return null;
  return <p className={styles.errorBanner} role="alert">{message}</p>;
}

export function SuccessBanner({ message }: { message?: string }) {
  if (!message) return null;
  return <p className={styles.successBanner} role="status">{message}</p>;
}

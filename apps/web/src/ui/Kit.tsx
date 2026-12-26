import { useEffect, useRef, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { centsToSoles, formatDate as formatIsoDate } from '@amaristo/domain';
import styles from './Kit.module.css';

const modalCloseHandlers: Array<() => void> = [];
let openModalCount = 0;
let escListenerInstalled = false;

function handleModalEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || modalCloseHandlers.length === 0) return;
  modalCloseHandlers[modalCloseHandlers.length - 1]();
}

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

export function Field({ label, hint, error, required, className = '', children }: {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`${styles.field} ${error ? styles.fieldInvalid : ''} ${className}`}>
      <span className={styles.fieldLabel}>
        {label}
        {required && <span className={styles.fieldRequired} aria-hidden="true"> *</span>}
      </span>
      {children}
      {error ? <span className={styles.fieldError}>{error}</span> : hint ? <span className={styles.fieldHint}>{hint}</span> : null}
    </label>
  );
}

export function Modal({ title, description, onClose, onRequestClose, children, footer, wide = false, className = '' }: {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  onRequestClose?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  const requestClose = onRequestClose ?? onClose;
  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;

  useEffect(() => {
    const close = () => requestCloseRef.current();
    modalCloseHandlers.push(close);
    if (!escListenerInstalled) {
      window.addEventListener('keydown', handleModalEscape);
      escListenerInstalled = true;
    }
    const previousOverflow = typeof document !== 'undefined' ? document.body.style.overflow : '';
    if (typeof document !== 'undefined') document.body.style.overflow = 'hidden';
    openModalCount += 1;
    return () => {
      const index = modalCloseHandlers.indexOf(close);
      if (index >= 0) modalCloseHandlers.splice(index, 1);
      openModalCount -= 1;
      if (openModalCount === 0) {
        if (typeof document !== 'undefined') document.body.style.overflow = previousOverflow;
        window.removeEventListener('keydown', handleModalEscape);
        escListenerInstalled = false;
      }
    };
  }, []);

  return (
    <div className={styles.overlay} role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) requestClose(); }}>
      <div className={`${styles.modal} ${wide ? styles.modalWide : ''} ${className}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className={styles.modalHeader}>
          <div className={styles.modalHeading}>
            <h2 className={styles.modalTitle}>{title}</h2>
            {description && <p className={styles.modalDescription}>{description}</p>}
          </div>
          <Button variant="ghost" size="sm" onClick={requestClose} aria-label="Cerrar">Cerrar</Button>
        </div>
        <div className={styles.modalBody}>{children}</div>
        {footer && <div className={styles.modalFooter}>{footer}</div>}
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

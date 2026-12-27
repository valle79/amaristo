import { useState } from 'react';
import type { FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, LogIn } from 'lucide-react';
import { homeRouteForRole, useAuth } from '@/contexts/AuthContext';
import { ApiClientError, toErrorMessage } from '@/services/api/api-error';
import { Button } from '@/ui/Kit';
import styles from './LoginPage.module.css';

export function LoginPage() {
  const { login, isAuthenticated, isLoading, role } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  if (!isLoading && isAuthenticated && role) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from || homeRouteForRole(role)} replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      const user = await login({ email: email.trim(), password });
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from || homeRouteForRole(user.role), { replace: true });
    } catch (caught) {
      if (caught instanceof ApiClientError) {
        setError(caught.status === 401 ? 'Correo o contraseña incorrectos.' : caught.message || caught.friendlyMessage);
        setFieldErrors(caught.fieldErrors);
      } else {
        setError(toErrorMessage(caught));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.brandPanel}>
        <img
          src="/Elegancia_licores_amaristo.png"
          alt="Comercial Amaristo, distribuidor de licores al por mayor"
          className={styles.heroImage}
        />
      </div>

      <div className={styles.formPanel}>
        <form className={styles.card} onSubmit={handleSubmit} noValidate>
          <div className={styles.iconWrap}><LogIn size={24} /></div>
          <h3>Iniciar sesión</h3>
          <p className={styles.subtitle}>Ingrese sus credenciales para continuar.</p>

          {error && <div className={styles.errorBanner} role="alert">{error}</div>}

          <label className={styles.field}>
            <span>Correo electrónico</span>
            <div className={styles.inputWrap}>
              <Mail size={16} className={styles.inputIcon} />
              <input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="usuario@amaristo.pe"
                required
                disabled={submitting}
              />
            </div>
            {fieldErrors.email && <small className={styles.fieldError}>{fieldErrors.email}</small>}
          </label>

          <label className={styles.field}>
            <span>Contraseña</span>
            <div className={styles.inputWrap}>
              <Lock size={16} className={styles.inputIcon} />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••••••"
                required
                disabled={submitting}
              />
              <button
                type="button"
                className={styles.revealButton}
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {fieldErrors.password && <small className={styles.fieldError}>{fieldErrors.password}</small>}
          </label>

          <Button type="submit" className={styles.submit} disabled={submitting}>
            {submitting ? 'Ingresando…' : 'Ingresar'}
          </Button>
          <p className={styles.hint}>¿Problemas para ingresar? Contacte al administrador del sistema.</p>
        </form>
      </div>
    </div>
  );
}

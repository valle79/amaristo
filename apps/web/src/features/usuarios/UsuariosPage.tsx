import { useState } from 'react';
import type { FormEvent } from 'react';
import { UserPlus, UserX, UserCheck } from 'lucide-react';
import { PageSection } from '@/ui/PageSection';
import { Badge, Button, ErrorBanner, Field, Modal, TableWrap } from '@/ui/Kit';
import { useToast } from '@/contexts/ToastContext';
import { useCreateUser, useUpdateUserRole, useUpdateUserStatus, useUsers } from '@/data/hooks';
import type { Role, User } from '@/types/api';
import { toErrorMessage } from '@/services/api/api-error';
import { formatDate } from '@/ui/Kit';
import shared from '@/ui/Kit.module.css';

const ROLES: Role[] = ['Administrador', 'Vendedor', 'Almacén'];

export function UsuariosPage() {
  const usersQ = useUsers();
  const createUser = useCreateUser();
  const updateRole = useUpdateUserRole();
  const updateStatus = useUpdateUserStatus();
  const toast = useToast();
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', password: '', role: 'Vendedor' as Role });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmStatus, setConfirmStatus] = useState<User | null>(null);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});
    try {
      const created = await createUser.mutateAsync(form);
      toast.success('Usuario creado', `${created.fullName} ahora tiene acceso al sistema.`);
      setShowCreate(false);
      setForm({ fullName: '', email: '', password: '', role: 'Vendedor' });
    } catch (error) {
      setFormError(toErrorMessage(error));
      if (error && typeof error === 'object' && 'fieldErrors' in error) {
        setFieldErrors((error as { fieldErrors?: Record<string, string> }).fieldErrors ?? {});
      }
    }
  };

  const handleRole = async (user: User, role: Role) => {
    if (role === user.role) return;
    try {
      await updateRole.mutateAsync({ id: user.id, role });
      toast.success('Rol actualizado', `${user.fullName} ahora es ${role}.`);
    } catch (error) {
      toast.error('No se pudo cambiar el rol', toErrorMessage(error));
    }
  };

  const handleStatus = async (user: User) => {
    try {
      await updateStatus.mutateAsync({ id: user.id, enabled: !user.enabled });
      toast.success(user.enabled ? 'Usuario deshabilitado' : 'Usuario habilitado', user.fullName);
      setConfirmStatus(null);
    } catch (error) {
      toast.error('No se pudo cambiar el estado', toErrorMessage(error));
    }
  };

  return (
    <PageSection
      title="Usuarios"
      subtitle="Administración de cuentas, roles y acceso al CRM."
      actions={<Button onClick={() => { setFormError(null); setFieldErrors({}); setShowCreate(true); }}><UserPlus size={16} /> Nuevo usuario</Button>}
    >
      {usersQ.isError && <ErrorBanner message={toErrorMessage(usersQ.error)} />}
      {usersQ.isLoading && <p className={shared.empty}>Cargando usuarios…</p>}

      {usersQ.data && (
        <div className={shared.panel}>
          <TableWrap>
            <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Correo</th>
                  <th>Rol</th>
                  <th>Estado</th>
                  <th>Creado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {usersQ.data.map((user) => (
                  <tr key={user.id}>
                    <td><strong>{user.fullName}</strong></td>
                    <td>{user.email}</td>
                    <td>
                      <select
                        value={user.role}
                        aria-label={`Rol de ${user.fullName}`}
                        disabled={updateRole.isPending}
                        onChange={(event) => void handleRole(user, event.target.value as Role)}
                      >
                        {ROLES.map((role) => <option key={role} value={role}>{role}</option>)}
                      </select>
                    </td>
                    <td><Badge tone={user.enabled ? 'green' : 'red'}>{user.enabled ? 'Habilitado' : 'Deshabilitado'}</Badge></td>
                    <td>{formatDate(user.createdAt)}</td>
                    <td>
                      <Button size="sm" variant="secondary" onClick={() => setConfirmStatus(user)} disabled={updateStatus.isPending}>
                        {user.enabled ? <><UserX size={14} /> Deshabilitar</> : <><UserCheck size={14} /> Habilitar</>}
                      </Button>
                    </td>
                  </tr>
                ))}
                {usersQ.data.length === 0 && <tr><td colSpan={6}>No hay usuarios registrados.</td></tr>}
              </tbody>
            </table>
          </TableWrap>
        </div>
      )}

      {showCreate && (
        <Modal title="Nuevo usuario" description="El usuario podrá iniciar sesión con las credenciales indicadas." onClose={() => setShowCreate(false)}>
          <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {formError && <ErrorBanner message={formError} />}
            <Field label="Nombre completo" required error={fieldErrors.fullName}>
              <input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required disabled={createUser.isPending} />
            </Field>
            <Field label="Correo electrónico" required error={fieldErrors.email}>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required disabled={createUser.isPending} />
            </Field>
            <Field label="Contraseña" required hint="Mínimo 10 caracteres, al menos una letra y un dígito." error={fieldErrors.password}>
              <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={10} disabled={createUser.isPending} />
            </Field>
            <Field label="Rol" required error={fieldErrors.role}>
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })} disabled={createUser.isPending}>
                {ROLES.map((role) => <option key={role} value={role}>{role}</option>)}
              </select>
            </Field>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <Button type="button" variant="secondary" onClick={() => setShowCreate(false)} disabled={createUser.isPending}>Cancelar</Button>
              <Button type="submit" disabled={createUser.isPending}>{createUser.isPending ? 'Creando…' : 'Crear usuario'}</Button>
            </div>
          </form>
        </Modal>
      )}

      {confirmStatus && (
        <Modal
          title={confirmStatus.enabled ? 'Deshabilitar usuario' : 'Habilitar usuario'}
          description={`${confirmStatus.fullName} (${confirmStatus.email})`}
          onClose={() => setConfirmStatus(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirmStatus(null)}>Cancelar</Button>
              <Button variant={confirmStatus.enabled ? 'danger' : 'primary'} onClick={() => void handleStatus(confirmStatus)}>Confirmar</Button>
            </>
          }
        >
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            {confirmStatus.enabled
              ? 'El usuario no podrá iniciar sesión ni usar sus tokens activos.'
              : 'El usuario podrá volver a acceder con sus credenciales.'}
          </p>
        </Modal>
      )}
    </PageSection>
  );
}

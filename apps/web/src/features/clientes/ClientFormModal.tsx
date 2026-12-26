import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, BriefcaseBusiness, Building2, Loader2, UserRound } from 'lucide-react';
import { clientSchema, type Client, type ClientFormInput } from '@amaristo/domain';
import { Button, ErrorBanner, Field, Modal } from '@/ui/Kit';
import styles from './ClientFormModal.module.css';

const CLIENT_TYPES = ['Bodega', 'Minimarket', 'Licorería', 'Bar', 'Restaurante', 'Discoteca', 'Eventos'] as const;
const SELLERS = ['Williams', 'Rosa', 'Carlos'] as const;

const REQUIRED_MESSAGES: Partial<Record<keyof ClientFormInput, string>> = {
  reasonName: 'Ingresa la razón social.',
  tradeName: 'Ingresa el nombre comercial.',
  contactName: 'Ingresa la persona de contacto.',
  phone: 'Ingresa un teléfono de 9 dígitos que inicie con 9.',
  district: 'Ingresa el distrito.',
  seller: 'Selecciona un vendedor asignado.',
};

function formatPhone(value: string): string {
  return value.replace(/(\d{3})(?=\d)/g, '$1 ');
}

function defaultValuesFor(editing: Client | null): ClientFormInput {
  if (editing) {
    return {
      reasonName: editing.reasonName,
      tradeName: editing.tradeName,
      documentType: editing.documentType,
      documentNumber: editing.documentNumber,
      type: editing.type,
      contactName: editing.contactName,
      phone: editing.phone,
      district: editing.district,
      seller: editing.seller,
      contactConsent: editing.contactConsent,
    };
  }
  return {
    reasonName: '',
    tradeName: '',
    documentType: 'RUC',
    documentNumber: '',
    type: 'Bodega',
    contactName: '',
    phone: '',
    district: 'Lima',
    seller: 'Williams',
    contactConsent: false,
  };
}

export function ClientFormModal({
  editing,
  clients,
  isSaving,
  submitError,
  onClose,
  onSubmit,
}: {
  editing: Client | null;
  clients: Client[];
  isSaving: boolean;
  submitError: string;
  onClose: () => void;
  onSubmit: (values: ClientFormInput) => Promise<void>;
}) {
  const defaultValues = useMemo(() => defaultValuesFor(editing), [editing]);
  const form = useForm<ClientFormInput>({
    resolver: zodResolver(clientSchema),
    defaultValues,
    mode: 'onChange',
    reValidateMode: 'onChange',
  });
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const { errors, dirtyFields, touchedFields, isSubmitted, isDirty } = form.formState;

  const documentType = form.watch('documentType');
  const documentNumber = form.watch('documentNumber');
  const expectedDigits = documentType === 'DNI' ? 8 : 11;

  const duplicate = useMemo(
    () => clients.find((c) =>
      c.id !== editing?.id &&
      c.documentType === documentType &&
      c.documentNumber === documentNumber &&
      documentNumber.length > 0,
    ),
    [clients, editing?.id, documentType, documentNumber],
  );

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const visibleError = (name: keyof ClientFormInput, custom?: string): string | undefined => {
    if (!dirtyFields[name] && !touchedFields[name] && !isSubmitted) return undefined;
    if (name === 'documentNumber') return custom;
    const message = errors[name]?.message as string | undefined;
    if (!message) return undefined;
    if (message.includes('at least 1 character')) return REQUIRED_MESSAGES[name];
    return message;
  };

  const documentError = (() => {
    const digits = documentNumber.replace(/\D/g, '');
    if (duplicate) return `Ya existe un cliente con este ${documentType}: ${duplicate.tradeName}.`;
    if (digits.length === 0) return 'Ingresa el número de documento.';
    if (digits.length < expectedDigits) {
      return documentType === 'DNI'
        ? `DNI incompleto: ${digits.length} de 8 dígitos.`
        : `RUC incompleto: ${digits.length} de 11 dígitos.`;
    }
    if (errors.documentNumber) {
      return documentType === 'DNI'
        ? 'El DNI debe tener exactamente 8 dígitos.'
        : 'El RUC debe tener exactamente 11 dígitos.';
    }
    return undefined;
  })();

  const requestClose = () => {
    if (isSaving) return;
    if (showDiscardConfirm) {
      setShowDiscardConfirm(false);
      return;
    }
    if (isDirty) {
      setShowDiscardConfirm(true);
      return;
    }
    onClose();
  };

  const handleSubmit = form.handleSubmit(async (values) => {
    const expected = values.documentType === 'DNI' ? 8 : 11;
    if (values.documentNumber.length !== expected) {
      form.setError('documentNumber', {
        type: 'manual',
        message: values.documentType === 'DNI'
          ? 'El DNI debe tener exactamente 8 dígitos.'
          : 'El RUC debe tener exactamente 11 dígitos.',
      });
      return;
    }
    const isDuplicate = clients.some((c) =>
      c.id !== editing?.id &&
      c.documentType === values.documentType &&
      c.documentNumber === values.documentNumber,
    );
    if (isDuplicate) {
      form.setError('documentNumber', {
        type: 'manual',
        message: `Ya existe un cliente registrado con este ${values.documentType}.`,
      });
      return;
    }
    await onSubmit(values);
  });

  return (
    <>
      <Modal
        title={editing ? 'Editar cliente' : 'Nuevo cliente'}
        description={editing
          ? 'Actualiza la ficha comercial y los datos de contacto del cliente.'
          : 'Registra una nueva ficha comercial para comenzar su seguimiento.'}
        onClose={onClose}
        onRequestClose={requestClose}
        className={styles.formModal}
        footer={(
          <div className={styles.footerActions}>
            <span className={styles.requiredNote}>* Campos obligatorios</span>
            <div className={styles.footerButtons}>
              <Button type="button" variant="secondary" onClick={requestClose} disabled={isSaving}>
                Cancelar
              </Button>
              <Button type="submit" form="client-form" disabled={isSaving}>
                {isSaving ? (
                  <>
                    <Loader2 size={15} className={styles.spinner} aria-hidden="true" />
                    Guardando...
                  </>
                ) : 'Guardar cliente'}
              </Button>
            </div>
          </div>
        )}
      >
        <form id="client-form" onSubmit={handleSubmit} noValidate className={styles.form}>
          <ErrorBanner message={submitError} />

          <section className={styles.section}>
            <div className={styles.sectionHeader}>
              <span className={styles.sectionIcon} aria-hidden="true"><Building2 size={18} strokeWidth={1.8} /></span>
              <div className={styles.sectionTitles}>
                <h3 className={styles.sectionTitle}>Información del cliente</h3>
                <p className={styles.sectionSubtitle}>Identificación fiscal y denominación comercial</p>
              </div>
              <span className={styles.sectionStep} aria-hidden="true">01</span>
            </div>
            <div className={styles.grid}>
              <Field label="Razón social" required error={visibleError('reasonName')}>
                <input
                  {...form.register('reasonName')}
                  placeholder="Ej. Distribuidora San Martín S.A.C."
                  autoComplete="organization"
                  disabled={isSaving}
                  className={styles.input}
                />
              </Field>
              <Field label="Nombre comercial" required error={visibleError('tradeName')}>
                <input
                  {...form.register('tradeName')}
                  placeholder="Ej. Bodega San Martín"
                  disabled={isSaving}
                  className={styles.input}
                />
              </Field>
              <Field label="Tipo de documento" required>
                <Controller
                  control={form.control}
                  name="documentType"
                  render={({ field }) => (
                    <select
                      {...field}
                      disabled={isSaving}
                      className={styles.input}
                      onChange={(e) => {
                        field.onChange(e.target.value as 'DNI' | 'RUC');
                        form.setValue('documentNumber', '', { shouldDirty: true });
                        form.clearErrors('documentNumber');
                      }}
                    >
                      <option value="RUC">RUC</option>
                      <option value="DNI">DNI</option>
                    </select>
                  )}
                />
              </Field>
              <Field
                label="Número de documento"
                required
                hint={documentType === 'DNI' ? '8 dígitos numéricos' : '11 dígitos numéricos'}
                error={visibleError('documentNumber', documentError)}
              >
                <Controller
                  control={form.control}
                  name="documentNumber"
                  render={({ field }) => (
                    <input
                      {...field}
                      value={field.value}
                      onChange={(e) => field.onChange(e.target.value.replace(/\D/g, '').slice(0, expectedDigits))}
                      inputMode="numeric"
                      maxLength={expectedDigits}
                      placeholder={documentType === 'DNI' ? 'Ej. 12345678' : 'Ej. 20123456789'}
                      disabled={isSaving}
                      className={styles.input}
                    />
                  )}
                />
              </Field>
            </div>
          </section>

          <section className={styles.section}>
            <div className={styles.sectionHeader}>
              <span className={styles.sectionIcon} aria-hidden="true"><UserRound size={18} strokeWidth={1.8} /></span>
              <div className={styles.sectionTitles}>
                <h3 className={styles.sectionTitle}>Información de contacto</h3>
                <p className={styles.sectionSubtitle}>Datos para coordinar visitas y seguimientos</p>
              </div>
              <span className={styles.sectionStep} aria-hidden="true">02</span>
            </div>
            <div className={styles.grid}>
              <Field label="Persona de contacto" required error={visibleError('contactName')}>
                <input
                  {...form.register('contactName')}
                  placeholder="Ej. María Torres"
                  autoComplete="name"
                  disabled={isSaving}
                  className={styles.input}
                />
              </Field>
              <Field
                label="Teléfono"
                required
                hint="9 dígitos, inicia con 9"
                error={visibleError('phone')}
              >
                <Controller
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <input
                      {...field}
                      value={formatPhone(field.value)}
                      onChange={(e) => field.onChange(e.target.value.replace(/\D/g, '').slice(0, 9))}
                      inputMode="tel"
                      autoComplete="tel"
                      maxLength={11}
                      placeholder="999 888 777"
                      disabled={isSaving}
                      className={styles.input}
                    />
                  )}
                />
              </Field>
              <Field label="Distrito" required error={visibleError('district')}>
                <input
                  {...form.register('district')}
                  placeholder="Ej. San Isidro"
                  disabled={isSaving}
                  className={styles.input}
                />
              </Field>
            </div>
          </section>

          <section className={styles.section}>
            <div className={styles.sectionHeader}>
              <span className={styles.sectionIcon} aria-hidden="true"><BriefcaseBusiness size={18} strokeWidth={1.8} /></span>
              <div className={styles.sectionTitles}>
                <h3 className={styles.sectionTitle}>Clasificación comercial</h3>
                <p className={styles.sectionSubtitle}>Tipo de negocio, responsable y autorización de contacto</p>
              </div>
              <span className={styles.sectionStep} aria-hidden="true">03</span>
            </div>
            <div className={styles.grid}>
              <Field label="Tipo de negocio" required>
                <select {...form.register('type')} disabled={isSaving} className={styles.input}>
                  {CLIENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </Field>
              <Field label="Vendedor asignado" required error={visibleError('seller')}>
                <select {...form.register('seller')} disabled={isSaving} className={styles.input}>
                  {SELLERS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <div className={styles.consentSpan}>
                <label className={styles.consent}>
                  <input type="checkbox" {...form.register('contactConsent')} disabled={isSaving} />
                  <span className={styles.consentText}>
                    <strong>Autorizo contacto comercial</strong>
                    <small>El cliente acepta recibir comunicaciones de seguimiento y ofertas.</small>
                  </span>
                </label>
              </div>
            </div>
          </section>
        </form>
      </Modal>

      {showDiscardConfirm && (
        <div className={styles.confirmOverlay} role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowDiscardConfirm(false); }}>
          <div className={styles.confirmDialog} role="alertdialog" aria-modal="true" aria-labelledby="discard-title" aria-describedby="discard-desc">
            <span className={styles.confirmIcon} aria-hidden="true"><AlertTriangle size={18} strokeWidth={1.8} /></span>
            <h3 id="discard-title">¿Descartar los cambios?</h3>
            <p id="discard-desc">Tienes cambios sin guardar en este cliente. Si cierras el formulario, se perderán.</p>
            <div className={styles.confirmActions}>
              <Button variant="secondary" onClick={() => setShowDiscardConfirm(false)}>Seguir editando</Button>
              <Button variant="danger" onClick={onClose}>Descartar cambios</Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

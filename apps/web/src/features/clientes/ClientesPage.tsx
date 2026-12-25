import { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import {
  clientSchema,
  suggestedActionForStage,
  type Client,
  type ClientFormInput,
  type ClientStage,
  type InteractionType,
  type LoyaltyLevelName,
} from '@amaristo/domain';
import { useApp } from '@/app/providers/AppProvider';
import {
  useAddInteraction,
  useClients,
  useInteractions,
  usePermissions,
  useSaveClient,
  useCommunications,

} from '@/data/hooks';
import { PageSection } from '@/ui/PageSection';
import { Badge, Button, EmptyState, ErrorBanner, Field, Modal, Panel, SuccessBanner, TableWrap, formatDate } from '@/ui/Kit';
import { WhatsAppActivity } from '@/ui/WhatsAppActivity';
import { Pagination, usePagination } from '@/ui/Pagination';
import { useUpdateClientChannels } from '@/data/hooks';
import { CHANNEL_LABELS, COMMUNICATION_CHANNELS, type ChannelPreference, type CommunicationChannel } from '@amaristo/domain';
import shared from '@/ui/Kit.module.css';
import { QuoteBuilder } from '@/features/cotizador/QuoteBuilder';

const STAGES: ClientStage[] = ['Prospecto', 'Cotizado', 'Nuevo', 'Recurrente', 'En riesgo', 'Inactivo'];
const LEVELS: LoyaltyLevelName[] = ['Corona Bronce', 'Corona Plata', 'Corona Oro', 'Corona Real'];
const CLIENT_TYPES = ['Bodega', 'Minimarket', 'Licorería', 'Bar', 'Restaurante', 'Discoteca', 'Eventos'] as const;
const INTERACTION_TYPES: InteractionType[] = ['Llamada', 'Visita', 'Mensaje', 'Nota'];

const emptyForm: ClientFormInput = {
  reasonName: '',
  tradeName: '',
  documentType: 'RUC',
  documentNumber: '',
  type: 'Bodega',
  contactName: '',
  phone: '',
  district: 'Lima',
  seller: 'Williams',
  contactConsent: true,
};


function stageTone(stage: ClientStage): 'neutral' | 'gold' | 'green' | 'red' | 'plum' {
  if (stage === 'Inactivo' || stage === 'En riesgo') return 'red';
  if (stage === 'Recurrente') return 'green';
  if (stage === 'Cotizado' || stage === 'Nuevo') return 'gold';
  return 'neutral';
}

export function ClientesPage() {
  const { role } = useApp();
  const perms = usePermissions(role);
  const clients = useClients();
  const saveClient = useSaveClient();
  const addInteraction = useAddInteraction();
  const communications = useCommunications();
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('Todos');
  const [levelFilter, setLevelFilter] = useState<string>('Todos');
  const [editing, setEditing] = useState<Client | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [quoteClientId, setQuoteClientId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const form = useForm<ClientFormInput>({ resolver: zodResolver(clientSchema), defaultValues: emptyForm });

  const list = (clients.data ?? []).filter((c) => {
    const text = `${c.reasonName} ${c.tradeName} ${c.documentNumber} ${c.contactName} ${c.district}`.toLowerCase();
    return (
      text.includes(search.toLowerCase()) &&
      (stageFilter === 'Todos' || c.stage === stageFilter) &&
      (levelFilter === 'Todos' || c.loyaltyLevel === levelFilter)
    );
  });

  const pagination = usePagination(list);
  const selected = clients.data?.find((c) => c.id === selectedId) ?? null;
  const interactions = useInteractions(selectedId ?? undefined);
  const sortedInteractions = useMemo(
    () => (interactions.data ?? []).slice().sort((a, b) => b.date.localeCompare(a.date)),
    [interactions.data],
  );
  const interactionsPagination = usePagination(sortedInteractions, 10);

  const openNew = () => {
    form.reset(emptyForm);
    setEditing(null);
    setShowForm(true);
  };

  const openEdit = (client: Client) => {
    form.reset({
      reasonName: client.reasonName,
      tradeName: client.tradeName,
      documentType: client.documentType,
      documentNumber: client.documentNumber,
      type: client.type,
      contactName: client.contactName,
      phone: client.phone,
      district: client.district,
      seller: client.seller,
      contactConsent: client.contactConsent,
    });
    setEditing(client);
    setShowForm(true);
  };

  const submit = form.handleSubmit(async (values) => {
    setFeedback(null);
    try {
      await saveClient.mutateAsync({ input: { ...values, id: editing?.id }, role });
      setShowForm(false);
      setFeedback({ type: 'ok', text: editing ? 'Cliente actualizado.' : 'Cliente registrado.' });
    } catch (e) {
      setFeedback({ type: 'err', text: e instanceof Error ? e.message : 'No se pudo guardar el cliente.' });
    }
  });

  return (
    <PageSection
      title="Clientes"
      subtitle="Ficha comercial, etapa por recurrencia, nivel de fidelidad y seguimiento."
      actions={perms.manageClientsAndQuote && <Button onClick={openNew}>+ Nuevo cliente</Button>}
    >
      {feedback?.type === 'ok' && <SuccessBanner message={feedback.text} />}
      {feedback?.type === 'err' && <ErrorBanner message={feedback.text} />}

      <Panel title={`Listado (${list.length})`} subtitle="Haz clic en un cliente para ver su historial y contactos.">
        <div className={shared.toolbar}>
          <input placeholder="Buscar por razón social, RUC/DNI, contacto…" value={search} onChange={(e) => { setSearch(e.target.value); pagination.setPage(1); }} aria-label="Buscar clientes" />
          <select value={stageFilter} onChange={(e) => { setStageFilter(e.target.value); pagination.setPage(1); }} aria-label="Filtrar por etapa">
            <option value="Todos">Todas las etapas</option>
            {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select value={levelFilter} onChange={(e) => { setLevelFilter(e.target.value); pagination.setPage(1); }} aria-label="Filtrar por nivel">
            <option value="Todos">Todos los niveles</option>
            {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>
        <TableWrap style={{ maxHeight: 520 }}>
          <table>
            <thead>
              <tr>
                <th>Nombre comercial</th><th>RUC / DNI</th><th>Tipo</th><th>Distrito</th><th>Vendedor</th>
                <th>Etapa</th><th>Nivel</th><th>Última compra</th><th>Acción sugerida</th><th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {pagination.pageItems.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.tradeName}</strong><br /><span style={{ color: 'var(--ink-muted)', fontSize: '0.76rem' }}>{c.reasonName}</span></td>
                  <td className={shared.num}>{c.documentType} {c.documentNumber}</td>
                  <td>{c.type}</td>
                  <td>{c.district}</td>
                  <td>{c.seller}</td>
                  <td><Badge tone={stageTone(c.stage)}>{c.stage}</Badge></td>
                  <td>{c.loyaltyLevel}</td>
                  <td>{formatDate(c.lastPurchaseAt)}</td>
                  <td>{suggestedActionForStage(c.stage)}</td>
                  <td>
                    <div className={shared.rowActions}>
                      <Button size="sm" variant="secondary" onClick={() => { interactionsPagination.setPage(1); setSelectedId(c.id); }}>Ficha</Button>
                      {perms.manageClientsAndQuote && <>
                        <Button size="sm" variant="ghost" onClick={() => openEdit(c)}>Editar</Button>
                        <Button size="sm" onClick={() => { setFeedback(null); setQuoteClientId(c.id); }}>Cotizar</Button>
                      </>}
                    </div>
                  </td>
                </tr>
              ))}
              {list.length === 0 && <tr><td colSpan={10}><EmptyState>Sin clientes para los filtros aplicados.</EmptyState></td></tr>}
            </tbody>
          </table>
        </TableWrap>
        <Pagination state={pagination} />
      </Panel>

      {showForm && (
        <Modal title={editing ? 'Editar cliente' : 'Nuevo cliente'} onClose={() => setShowForm(false)} wide>
          <form onSubmit={submit} noValidate>
            <div className={shared.formGrid}>
              <Field label="Razón social" error={form.formState.errors.reasonName?.message}>
                <input {...form.register('reasonName')} />
              </Field>
              <Field label="Nombre comercial" error={form.formState.errors.tradeName?.message}>
                <input {...form.register('tradeName')} />
              </Field>
              <Field label="Tipo de documento">
                <select {...form.register('documentType')}><option value="RUC">RUC</option><option value="DNI">DNI</option></select>
              </Field>
              <Field label="Número de documento" error={form.formState.errors.documentNumber?.message}>
                <input {...form.register('documentNumber')} inputMode="numeric" />
              </Field>
              <Field label="Tipo de negocio">
                <select {...form.register('type')}>{CLIENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}</select>
              </Field>
              <Field label="Persona de contacto" error={form.formState.errors.contactName?.message}>
                <input {...form.register('contactName')} />
              </Field>
              <Field label="Teléfono (9 dígitos)" error={form.formState.errors.phone?.message}>
                <input {...form.register('phone')} inputMode="numeric" />
              </Field>
              <Field label="Distrito" error={form.formState.errors.district?.message}>
                <input {...form.register('district')} />
              </Field>
              <Field label="Vendedor asignado">
                <select {...form.register('seller')}><option>Williams</option><option>Rosa</option><option>Carlos</option></select>
              </Field>
              <Field label="Consentimiento de contacto">
                <select {...form.register('contactConsent', { setValueAs: (v) => v === 'true' })}>
                  <option value="true">Sí, autoriza contacto</option>
                  <option value="false">No autoriza</option>
                </select>
              </Field>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>Cancelar</Button>
              <Button type="submit" disabled={saveClient.isPending}>Guardar cliente</Button>
            </div>
          </form>
        </Modal>
      )}

      {selected && (
        <Modal title={`Ficha · ${selected.tradeName}`} onClose={() => setSelectedId(null)} wide>
          <div className={shared.metricsGrid} style={{ marginBottom: 16 }}>
            <div className={shared.metric}><span className={shared.metricLabel}>Etapa</span><strong className={shared.metricValue}>{selected.stage}</strong><span className={shared.metricDetail}>{suggestedActionForStage(selected.stage)}</span></div>
            <div className={shared.metric}><span className={shared.metricLabel}>Nivel de fidelidad</span><strong className={shared.metricValue}>{selected.loyaltyLevel}</strong></div>
            <div className={shared.metric}><span className={shared.metricLabel}>Última compra</span><strong className={shared.metricValue} style={{ fontSize: '1rem' }}>{formatDate(selected.lastPurchaseAt)}</strong></div>
            <div className={shared.metric}><span className={shared.metricLabel}>Próximo seguimiento</span><strong className={shared.metricValue} style={{ fontSize: '1rem' }}>{formatDate(selected.nextFollowUpAt)}</strong></div>
          </div>
          <p><strong>{selected.reasonName}</strong> · {selected.documentType} {selected.documentNumber} · {selected.type}</p>
          <p style={{ color: 'var(--ink-muted)' }}>{selected.contactName} · {selected.phone} · {selected.district} · Vendedor: {selected.seller}</p>
          {perms.manageClientsAndQuote && <div style={{ marginBottom: 16 }}><Button onClick={() => { setSelectedId(null); setFeedback(null); setQuoteClientId(selected.id); }}>Crear cotización</Button></div>}

          <InteractionForm clientId={selected.id} role={role} onSaved={() => addInteraction.reset()} />
          {perms.manageClientsAndQuote && (
            <Panel title="Canales y consentimiento" subtitle="Define por qué canales puede ser contactado este cliente">
              <ChannelPreferencesEditor client={selected} role={role} />
            </Panel>
          )}
          {perms.manageClientsAndQuote && (
            <Panel title="Envíos por WhatsApp de este cliente" subtitle="Historial de cotizaciones y ventas compartidas">
              <WhatsAppActivity logs={(communications.data ?? []).filter((l) => l.clientId === selected.id && l.channel === 'WhatsApp')} compact />
            </Panel>
          )}
          <Panel title="Historial de interacciones">
            <TableWrap style={{ maxHeight: 260 }}>
              <table>
                <thead><tr><th>Fecha</th><th>Tipo</th><th>Nota</th><th>Registro</th></tr></thead>
                <tbody>
                  {interactionsPagination.pageItems.map((i) => (
                    <tr key={i.id}><td>{formatDate(i.date)}</td><td>{i.type}</td><td>{i.note}</td><td>{i.automatic ? 'Automático' : `Manual · ${i.createdByRole}`}</td></tr>
                  ))}
                  {sortedInteractions.length === 0 && <tr><td colSpan={4}><EmptyState>Sin interacciones registradas.</EmptyState></td></tr>}
                </tbody>
              </table>
            </TableWrap>
            <Pagination state={interactionsPagination} compact />
          </Panel>
        </Modal>
      )}

      {quoteClientId && perms.manageClientsAndQuote && (
        <QuoteBuilder
          key={quoteClientId}
          initialClientId={quoteClientId}
          role={role}
          onClose={() => setQuoteClientId(null)}
          onDone={(text) => { setQuoteClientId(null); setFeedback({ type: 'ok', text }); }}
          onError={(text) => setFeedback({ type: 'err', text })}
        />
      )}
    </PageSection>
  );
}

function InteractionForm({ clientId, role, onSaved }: { clientId: string; role: 'Administrador' | 'Vendedor' | 'Almacén'; onSaved: () => void }) {
  const add = useAddInteraction();
  const [type, setType] = useState<InteractionType>('Llamada');
  const [note, setNote] = useState('');
  const [nextDate, setNextDate] = useState('');
  const [error, setError] = useState('');
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      setError('');
      try {
        await add.mutateAsync({
          clientId,
          type,
          note,
          nextFollowUpAt: nextDate ? new Date(`${nextDate}T12:00:00`).toISOString() : undefined,
          role,
        });
        setNote('');
        setNextDate('');
        onSaved();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo registrar la interacción');
      }
    }}>
      <ErrorBanner message={error} />
      <div className={shared.toolbar}>
        <select value={type} onChange={(e) => setType(e.target.value as InteractionType)} aria-label="Tipo de interacción">
          {INTERACTION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <input placeholder="Nota de seguimiento" value={note} onChange={(e) => setNote(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
        <input type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} aria-label="Próximo seguimiento" />
        <Button type="submit" size="sm" disabled={add.isPending}>Registrar contacto</Button>
      </div>
      </form>
    );
  }


function ChannelPreferencesEditor({ client, role }: { client: import('@amaristo/domain').Client; role: import('@amaristo/domain').Role }) {
  const save = useUpdateClientChannels();
  const [consent, setConsent] = useState(client.contactConsent);
  const [prefs, setPrefs] = useState<ChannelPreference[]>(
    COMMUNICATION_CHANNELS.map((channel) => ({
      channel,
      optedIn: client.channels?.find((p) => p.channel === channel)?.optedIn ?? false,
      handle: client.channels?.find((p) => p.channel === channel)?.handle ?? '',
    })),
  );
  const [socialHandle, setSocialHandle] = useState(client.socialHandle ?? '');
  const [error, setError] = useState('');
  const [ok, setOk] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setOk(false);
    try {
      await save.mutateAsync({
        clientId: client.id,
        contactConsent: consent,
        channels: prefs,
        preferredChannel: client.preferredChannel,
        socialHandle: socialHandle || undefined,
        role,
      });
      setOk(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar las preferencias');
    }
  }

  return (
    <form onSubmit={submit}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, fontWeight: 600 }}>
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        Autoriza contacto comercial
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8, marginBottom: 12 }}>
        {prefs.map((p, i) => (
          <label key={p.channel} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem' }}>
            <input
              type="checkbox"
              checked={p.optedIn}
              disabled={!consent}
              onChange={(e) => setPrefs((prev) => prev.map((x, idx) => idx === i ? { ...x, optedIn: e.target.checked } : x))}
            />
            {CHANNEL_LABELS[p.channel as CommunicationChannel]}
          </label>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 10 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.82rem', fontWeight: 600 }}>
          Usuario social / correo alternativo
          <input value={socialHandle} onChange={(e) => setSocialHandle(e.target.value)} placeholder="@usuario o correo@empresa.pe" />
        </label>
        <Button type="submit" size="sm" disabled={save.isPending}>Guardar preferencias</Button>
      </div>
      <ErrorBanner message={error} />
      <SuccessBanner message={ok ? 'Preferencias de canal actualizadas.' : undefined} />
    </form>
  );
}

import { useMemo, useState } from 'react';
import {
  COMMUNICATION_CHANNELS,
  CHANNEL_LABELS,
  canSendToClient,
  type CommunicationChannel,
  type Client,
  type Quote,
  type Role,
} from '@amaristo/domain';
import { Badge, Button, ErrorBanner, Field, SuccessBanner } from '../../ui/Kit';
import { useRegisterCommunication, useTemplates } from '../../data/hooks';
import styles from './CommunicationComposer.module.css';

interface Props {
  client: Client;
  quote?: Quote;
  role: Role;
  user: string;
  onDone?: () => void;
}

export function CommunicationComposer({ client, quote, role, user, onDone }: Props) {
  const { data: templates = [] } = useTemplates();
  const register = useRegisterCommunication();
  const allowed = useMemo(
    () => COMMUNICATION_CHANNELS.filter((c) => canSendToClient(client, c).allowed),
    [client],
  );
  const [channel, setChannel] = useState<CommunicationChannel>(allowed[0] ?? 'WhatsApp');
  const [templateId, setTemplateId] = useState('');
  const [recipient, setRecipient] = useState(
    client.channels?.find((p) => p.channel === channel)?.handle ?? client.phone,
  );
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [result, setResult] = useState<{ status: string; url?: string; instructions: string; mode: 'deeplink' | 'copy'; message: string } | undefined>();

  const channelTemplates = templates.filter((t) => t.channel === channel && t.active);

  function changeChannel(next: CommunicationChannel) {
    setChannel(next);
    setTemplateId('');
    setRecipient(
      next === 'WhatsApp' || next === 'SMS' || next === 'Telefono'
        ? client.phone
        : client.channels?.find((p) => p.channel === next)?.handle ?? client.socialHandle ?? '',
    );
    setResult(undefined);
    setError(undefined);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    setResult(undefined);
    try {
      const response = await register.mutateAsync({
        input: {
          clientId: client.id,
          channel,
          recipient,
          templateId: templateId || undefined,
          message: message || undefined,
          quoteId: quote?.id,
        },
        user,
        role,
      });
      setResult({
        status: response.log.status,
        url: response.handoff.url,
        instructions: response.handoff.instructions,
        mode: response.handoff.mode,
        message: response.log.message,
      });
      onDone?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar la comunicación');
    }
  }

  if (!client.contactConsent) {
    return <ErrorBanner message="Este cliente no autorizó contacto comercial. Activa el consentimiento en su ficha antes de enviar mensajes." />;
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <div className={styles.consent}>
        <Badge tone={allowed.length > 0 ? 'green' : 'red'}>
          {allowed.length > 0 ? `Consentimiento activo · ${allowed.length} canal(es) habilitado(s)` : 'Sin canales habilitados'}
        </Badge>
      </div>
      <div className={styles.grid}>
        <Field label="Canal">
          <select value={channel} onChange={(e) => changeChannel(e.target.value as CommunicationChannel)}>
            {allowed.map((c) => <option key={c} value={c}>{CHANNEL_LABELS[c]}</option>)}
          </select>
        </Field>
        <Field label="Destinatario">
          <input
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            placeholder={channel === 'Email' ? 'correo@empresa.pe' : channel === 'WhatsApp' || channel === 'SMS' || channel === 'Telefono' ? '987654321' : '@usuario'}
            disabled={channel === 'WhatsApp' || channel === 'SMS' || channel === 'Telefono'}
          />
        </Field>
      </div>
      <Field label="Plantilla (opcional)">
        <select value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
          <option value="">Mensaje libre</option>
          {channelTemplates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </Field>
      <Field label="Mensaje" hint={templateId ? 'Se genera automáticamente desde la plantilla' : 'Escribe el mensaje a enviar'}>
        <textarea
          rows={4}
          value={templateId ? 'Se usará el texto de la plantilla seleccionada.' : message}
          onChange={(e) => setMessage(e.target.value)}
          disabled={Boolean(templateId)}
          placeholder="Hola ..., de Comercial Amaristo"
        />
      </Field>
      <ErrorBanner message={error} />
      {result && (
        <div className={styles.result} role="status">
          <SuccessBanner message={`Registrado como «${result.status}». ${result.instructions}`} />
          <div className={styles.resultActions}>
            {result.mode === 'deeplink' && result.url && (
              <Button type="button" size="sm" onClick={() => window.open(result.url, '_blank', 'noopener,noreferrer')}>
                Abrir {CHANNEL_LABELS[channel]}
              </Button>
            )}
            {result.mode === 'copy' && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => void navigator.clipboard?.writeText(result.message)}
              >
                Copiar mensaje
              </Button>
            )}
          </div>
        </div>
      )}
      <div className={styles.footer}>
        <Button type="submit" disabled={register.isPending || allowed.length === 0}>
          {register.isPending ? 'Registrando…' : 'Preparar y registrar comunicación'}
        </Button>
      </div>
    </form>
  );
}

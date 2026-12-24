import type { Client } from '../entities/client';
import type {
  ChannelPreference,
  CommunicationChannel,
  CommunicationLog,
  MessageTemplate,
} from '../entities/communication';

export const COMMUNICATION_CHANNELS: readonly CommunicationChannel[] = [
  'WhatsApp', 'Instagram', 'Facebook', 'TikTok', 'Email', 'SMS', 'Telefono',
];

export const CHANNEL_LABELS: Record<CommunicationChannel, string> = {
  WhatsApp: 'WhatsApp Business',
  Instagram: 'Instagram',
  Facebook: 'Facebook',
  TikTok: 'TikTok',
  Email: 'Correo electrónico',
  SMS: 'SMS',
  Telefono: 'Teléfono',
};

export interface TemplateContext {
  cliente: string;
  vendedor: string;
  empresa?: string;
  cotizacion?: string;
  total?: string;
  vigencia?: string;
}

export function renderTemplate(template: string, context: TemplateContext): string {
  const values: Record<string, string> = {
    cliente: context.cliente,
    vendedor: context.vendedor,
    empresa: context.empresa ?? 'Comercial Amaristo',
    cotizacion: context.cotizacion ?? '',
    total: context.total ?? '',
    vigencia: context.vigencia ?? '',
  };
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => {
    if (!(key in values)) throw new Error(`Variable de plantilla no soportada: ${match}`);
    return values[key];
  });
}

export interface ConsentResult {
  allowed: boolean;
  reason?: string;
}

export function canSendToClient(
  client: Pick<Client, 'contactConsent' | 'channels'>,
  channel: CommunicationChannel,
): ConsentResult {
  if (!client.contactConsent) {
    return { allowed: false, reason: 'El cliente no autorizó contacto comercial' };
  }
  const preferences: ChannelPreference[] | undefined = client.channels;
  if (!preferences || preferences.length === 0) {
    return { allowed: true };
  }
  const pref = preferences.find((p) => p.channel === channel);
  if (!pref || !pref.optedIn) {
    return { allowed: false, reason: `El cliente no tiene habilitado el canal ${CHANNEL_LABELS[channel]}` };
  }
  return { allowed: true };
}

export function normalizePeruPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 9 && digits.startsWith('9')) return `51${digits}`;
  if (digits.length === 11 && digits.startsWith('51')) return digits;
  throw new Error('Teléfono peruano inválido: se esperan 9 dígitos iniciados en 9');
}

export interface HandoffPlan {
  mode: 'deeplink' | 'copy';
  url?: string;
  instructions: string;
  provider: string;
}

export function buildCommunicationHandoff(params: {
  channel: CommunicationChannel;
  recipient: string;
  message: string;
  subject?: string;
}): HandoffPlan {
  const { channel, recipient, message, subject } = params;
  switch (channel) {
    case 'WhatsApp': {
      const phone = normalizePeruPhone(recipient);
      return {
        mode: 'deeplink',
        url: `https://wa.me/${phone}?text=${encodeURIComponent(message)}`,
        instructions: 'Se abre WhatsApp Business con el mensaje preparado; confirma el envío en la aplicación.',
        provider: 'WhatsApp Business (enlace manual)',
      };
    }
    case 'Email':
      return {
        mode: 'deeplink',
        url: `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject ?? 'Comercial Amaristo')}&body=${encodeURIComponent(message)}`,
        instructions: 'Se abre el correo con destinatario, asunto y mensaje preparados.',
        provider: 'Correo del equipo (enlace manual)',
      };
    case 'SMS': {
      const phone = normalizePeruPhone(recipient);
      return {
        mode: 'deeplink',
        url: `sms:+${phone}?body=${encodeURIComponent(message)}`,
        instructions: 'Se abre la app de SMS con el mensaje preparado.',
        provider: 'SMS del equipo (enlace manual)',
      };
    }
    case 'Telefono': {
      const phone = normalizePeruPhone(recipient);
      return {
        mode: 'deeplink',
        url: `tel:+${phone}`,
        instructions: 'Se inicia la llamada; registra el resultado en la ficha del cliente.',
        provider: 'Telefonía del equipo (enlace manual)',
      };
    }
    case 'Instagram':
    case 'Facebook':
    case 'TikTok':
      return {
        mode: 'copy',
        instructions: `Copia el mensaje y envíalo desde la cuenta oficial de Comercial Amaristo en ${CHANNEL_LABELS[channel]}. La integración por API queda pendiente de credenciales.`,
        provider: `${CHANNEL_LABELS[channel]} (pendiente de API)`,
      };
  }
}

export function buildManualCommunicationLog(params: {
  client: Client;
  channel: CommunicationChannel;
  message: string;
  subject?: string;
  templateId?: string;
  quoteId?: string;
  saleId?: string;
  user: string;
  role: CommunicationLog['role'];
  provider: string;
  date: string;
  id: string;
}): CommunicationLog {
  const { client, channel, message, subject, templateId, quoteId, saleId, user, role, provider, date, id } = params;
  const channelHandle = client.channels?.find((p) => p.channel === channel)?.handle;
  const recipient =
    channel === 'Telefono' || channel === 'WhatsApp' || channel === 'SMS'
      ? client.phone
      : channelHandle ?? client.socialHandle ?? '';
  return {
    id,
    date,
    clientId: client.id,
    clientName: client.tradeName,
    channel,
    templateId,
    subject,
    message,
    recipient,
    status: channel === 'Instagram' || channel === 'Facebook' || channel === 'TikTok'
      ? 'Pendiente de integración'
      : 'Enviado (manual)',
    quoteId,
    saleId,
    user,
    role,
    provider,
  };
}

export const DEFAULT_TEMPLATES: readonly MessageTemplate[] = [
  {
    id: 'tpl_whatsapp_cotizacion',
    name: 'Envío de cotización por WhatsApp',
    channel: 'WhatsApp',
    body: 'Hola {{cliente}}, de parte de {{vendedor}} de {{empresa}}. Adjunto la cotización {{cotizacion}} por {{total}}, válida hasta {{vigencia}}. Quedamos atentos a su confirmación.',
    active: true,
  },
  {
    id: 'tpl_email_cotizacion',
    name: 'Envío de cotización por correo',
    channel: 'Email',
    subject: 'Cotización {{cotizacion}} · Comercial Amaristo',
    body: 'Estimado {{cliente}}:\n\nDe parte de {{vendedor}} de {{empresa}}, compartimos la cotización {{cotizacion}} por {{total}}, válida hasta {{vigencia}}.\n\nQuedamos a su disposición.\n{{empresa}}',
    active: true,
  },
  {
    id: 'tpl_seguimiento',
    name: 'Seguimiento comercial',
    channel: 'WhatsApp',
    body: 'Hola {{cliente}}, soy {{vendedor}} de {{empresa}}. Pasamos a saludar y confirmar si necesitan reponer pedidos esta semana.',
    active: true,
  },
  {
    id: 'tpl_recuperacion',
    name: 'Recuperación de cliente inactivo',
    channel: 'WhatsApp',
    body: 'Hola {{cliente}}, de {{empresa}}. Hace tiempo no registramos pedidos; si desean una cotización de reposición, con gusto la preparamos.',
    active: true,
  },
  {
    id: 'tpl_confirmacion',
    name: 'Confirmación de pedido',
    channel: 'WhatsApp',
    body: 'Hola {{cliente}}, confirmamos su pedido registrado por {{vendedor}} en {{empresa}}. Gracias por su confianza.',
    active: true,
  },
];

import { describe, expect, it } from 'vitest';
import {
  buildCommunicationHandoff,
  buildManualCommunicationLog,
  canSendToClient,
  normalizePeruPhone,
  renderTemplate,
} from '../src/rules/communication';
import type { Client } from '../src/index';

const client: Client = {
  id: 'c1',
  reasonName: 'Bodega Don Pepe E.I.R.L.',
  tradeName: 'Don Pepe',
  documentType: 'RUC',
  documentNumber: '20123456789',
  type: 'Bodega',
  contactName: 'Pepe',
  phone: '987654321',
  district: 'Lima',
  seller: 'Williams',
  contactConsent: true,
  stage: 'Recurrente',
  loyaltyLevel: 'Corona Oro',
  active: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  preferredChannel: 'WhatsApp',
  channels: [
    { channel: 'WhatsApp', optedIn: true },
    { channel: 'Email', optedIn: false },
  ],
};

describe('consentimiento y canales', () => {
  it('respeta consentimiento general y opt-in por canal', () => {
    expect(canSendToClient(client, 'WhatsApp').allowed).toBe(true);
    expect(canSendToClient(client, 'Email').allowed).toBe(false);
    expect(canSendToClient({ ...client, contactConsent: false }, 'WhatsApp').allowed).toBe(false);
    expect(canSendToClient({ contactConsent: true }, 'Email').allowed).toBe(true);
  });

  it('normaliza teléfonos peruanos', () => {
    expect(normalizePeruPhone('987 654 321')).toBe('51987654321');
    expect(normalizePeruPhone('+51 987654321')).toBe('51987654321');
    expect(() => normalizePeruPhone('123456')).toThrow();
  });
});

describe('plantillas', () => {
  it('renderiza variables conocidas y rechaza desconocidas', () => {
    const text = renderTemplate('Hola {{cliente}}, cotización {{cotizacion}} de {{vendedor}}', {
      cliente: 'Don Pepe',
      cotizacion: 'C-00001',
      vendedor: 'Williams',
    });
    expect(text).toBe('Hola Don Pepe, cotización C-00001 de Williams');
    expect(() => renderTemplate('Hola {{desconocido}}', { cliente: 'x', vendedor: 'y' })).toThrow();
  });
});

describe('entrega manual y trazabilidad', () => {
  it('genera enlace de WhatsApp con mensaje codificado', () => {
    const plan = buildCommunicationHandoff({
      channel: 'WhatsApp',
      recipient: '987654321',
      message: 'Hola Don Pepe',
    });
    expect(plan.mode).toBe('deeplink');
    expect(plan.url).toBe('https://wa.me/51987654321?text=Hola%20Don%20Pepe');
  });

  it('marca redes sin API como pendiente de integración', () => {
    const log = buildManualCommunicationLog({
      client,
      channel: 'Instagram',
      message: 'Hola',
      user: 'Williams',
      role: 'Vendedor',
      provider: 'Instagram (pendiente de API)',
      date: '2026-12-23T10:00:00.000Z',
      id: 'log1',
    });
    expect(log.status).toBe('Pendiente de integración');
    expect(log.recipient).toBe('');
  });
});

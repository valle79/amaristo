import { useQuery } from '@tanstack/react-query';
import {
  buildCommunicationHandoff,
  canSendToClient,
  type Client,
  type Quote,
  type Sale,
} from '@amaristo/domain';
import { getWhatsAppHealth } from './whatsappApi';
import { buildItemsSummary, formatSolesFromCents } from './whatsappFormat';

export function assertCanSendWhatsApp(client: Client): void {
  const consent = canSendToClient(client, 'WhatsApp');
  if (!consent.allowed) throw new Error(consent.reason);
  if (!client.phone?.trim()) throw new Error('El cliente no tiene número de WhatsApp registrado en su ficha');
}

export function buildQuoteWhatsAppMessage(quote: Quote, client: Client): string {
  return [
    `Hola, ${client.tradeName}. Le compartimos la cotización N.° ${quote.number} de Comercial Amaristo.`,
    buildItemsSummary(quote.lines),
    `Total: S/ ${formatSolesFromCents(quote.totals.totalCents)}`,
    `Válida hasta: ${quote.validUntil.slice(0, 10)}`,
  ].join('\n');
}

export function buildSaleWhatsAppMessage(sale: Sale, client: Client): string {
  return [
    `Hola, ${client.tradeName}. Resumen de su compra ${sale.number} de Comercial Amaristo.`,
    buildItemsSummary(sale.lines),
    `Total: S/ ${formatSolesFromCents(sale.totalCents)}`,
    `Medio de pago: ${sale.paymentMethod}`,
  ].join('\n');
}

export function openWhatsAppDirect(recipient: string, message: string) {
  const plan = buildCommunicationHandoff({ channel: 'WhatsApp', recipient, message });
  if (!plan.url) throw new Error('No se pudo preparar el enlace de WhatsApp');
  const win = window.open(plan.url, '_blank', 'noopener,noreferrer');
  if (!win) throw new Error('El navegador bloqueó WhatsApp. Permite ventanas emergentes e inténtalo nuevamente.');
  return plan;
}

export function useWhatsAppCloudReady() {
  return useQuery({
    queryKey: ['whatsapp-health'],
    queryFn: getWhatsAppHealth,
    staleTime: 60_000,
    retry: false,
    select: (data) => data.whatsappConfigured === true,
  });
}

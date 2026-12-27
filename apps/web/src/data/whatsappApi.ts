const WHATSAPP_API_BASE = (import.meta.env.VITE_WHATSAPP_API_URL || 'http://localhost:8787').replace(/\/+$/, '');

export interface RetryStockAlertResult {
  ok: boolean;
  error?: string;
  status?: string;
  logId?: string;
}

export interface SendQuoteWhatsAppInput {
  to: string;
  clientName: string;
  quoteNumber: string;
  quoteId?: string;
  clientId?: string;
  issuedAt: string;
  validUntil?: string;
  totalSoles: string;
  subtotalSoles?: string;
  discountSoles?: string;
  itemsSummary: string;
  lines?: Array<{
    productName: string;
    presentation?: string;
    quantity: number;
    lineTotalCents?: number;
  }>;
  requestedBy?: string;
}

export interface SendQuoteWhatsAppResult {
  ok: boolean;
  error?: string;
  to?: string;
  logId?: string;
  status?: string;
}

export async function sendQuoteWhatsApp(input: SendQuoteWhatsAppInput): Promise<SendQuoteWhatsAppResult> {
  let response: Response;
  try {
    response = await fetch(`${WHATSAPP_API_BASE}/api/whatsapp/send-quote`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  } catch {
    throw new Error('No se pudo conectar con el servicio de WhatsApp.');
  }

  const body = (await response.json().catch(() => null)) as SendQuoteWhatsAppResult | null;
  if (body && typeof body.ok === 'boolean') return body;
  if (!response.ok) throw new Error(`No se pudo enviar la cotización (${response.status}).`);
  return { ok: true };
}

export async function retryStockAlert(logId: string): Promise<RetryStockAlertResult> {
  const url = `${WHATSAPP_API_BASE}/api/alerts/retry/${encodeURIComponent(logId)}`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { Accept: 'application/json' },
    });
  } catch {
    throw new Error('No se pudo conectar con el servicio de WhatsApp.');
  }

  const body = (await response.json().catch(() => null)) as RetryStockAlertResult | null;
  if (body && typeof body.ok === 'boolean') return body;
  if (!response.ok) throw new Error(`No se pudo reintentar la alerta (${response.status}).`);
  return { ok: true, logId };
}

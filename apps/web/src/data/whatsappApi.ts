export interface WhatsAppApiResult {
  ok: boolean;
  status?: "pending" | "sent_to_provider" | "delivered" | "read" | "failed";
  to?: string;
  messageId?: string;
  error?: string;
  action?: string;
  skippedDuplicate?: boolean;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as any)?.error || `Error HTTP ${res.status}`;
    throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
  }
  return data as T;
}

export async function sendQuoteWhatsApp(payload: {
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
  lines: Array<{ productName: string; presentation?: string; quantity: number; lineTotalCents: number }>;
  requestedBy: string;
}): Promise<WhatsAppApiResult> {
  return postJson<WhatsAppApiResult>("/api/whatsapp/send-quote", payload);
}

export async function sendSaleWhatsApp(payload: {
  to: string;
  clientName: string;
  saleNumber: string;
  saleId?: string;
  clientId?: string;
  soldAt: string;
  totalSoles: string;
  paymentMethod?: string;
  status?: string;
  itemsSummary: string;
  lines: Array<{ productName: string; presentation?: string; quantity: number; lineTotalCents: number }>;
  requestedBy: string;
}): Promise<WhatsAppApiResult> {
  return postJson<WhatsAppApiResult>("/api/whatsapp/send-sale", payload);
}

export async function notifyLowStock(payload: {
  productId: string;
  skuId: string;
  code: string;
  productName: string;
  stock: number;
  minStock: number;
  suggestedQty?: number;
  source?: string;
  movementId?: string;
  requestedBy: string;
}): Promise<WhatsAppApiResult> {
  return postJson<WhatsAppApiResult>("/api/alerts/stock-check", payload);
}

export async function retryStockAlert(logId: string): Promise<WhatsAppApiResult> {
  return postJson<WhatsAppApiResult>(`/api/alerts/retry/${encodeURIComponent(logId)}`, {});
}

export async function getWhatsAppHealth(): Promise<{ ok: boolean; whatsappConfigured: boolean; adminConfigured: boolean }> {
  const res = await fetch("/api/health");
  if (!res.ok) throw new Error("No se pudo consultar el estado del backend");
  return res.json();
}

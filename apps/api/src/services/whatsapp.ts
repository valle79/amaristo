export type WhatsAppSendStatus =
  | "pending"
  | "sent_to_provider"
  | "delivered"
  | "read"
  | "failed";

export interface WhatsAppConfig {
  token: string;
  phoneNumberId: string;
  businessAccountId?: string;
  apiVersion: string;
  defaultCountryCode: string;
  adminNumber?: string;
  adminName: string;
  publicBaseUrl: string;
  webhookVerifyToken: string;
}

export function getWhatsAppConfig(): WhatsAppConfig {
  return {
    token: process.env.WHATSAPP_TOKEN ?? "",
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ?? "",
    businessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID,
    apiVersion: process.env.WHATSAPP_API_VERSION ?? "v21.0",
    defaultCountryCode: process.env.WHATSAPP_DEFAULT_COUNTRY_CODE ?? "51",
    adminNumber: process.env.ADMIN_WHATSAPP_NUMBER,
    adminName: process.env.ADMIN_NAME ?? "Administrador",
    publicBaseUrl: process.env.PUBLIC_BASE_URL ?? "http://localhost:8787",
    webhookVerifyToken: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN ?? "amaristo_webhook_token",
  };
}

export function isWhatsAppConfigured(cfg = getWhatsAppConfig()): boolean {
  return Boolean(cfg.token && cfg.phoneNumberId);
}

export function normalizePhone(raw: string, defaultCountryCode = getWhatsAppConfig().defaultCountryCode): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) throw new Error("Número de teléfono vacío");
  if (digits.startsWith(defaultCountryCode)) return digits;
  if (digits.length === 9 && digits.startsWith("9")) return `${defaultCountryCode}${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  throw new Error(`Número de teléfono inválido: ${raw}`);
}

export interface SendTextParams {
  to: string;
  body: string;
  idempotencyKey?: string;
}

export interface SendDocumentParams {
  to: string;
  link: string;
  filename: string;
  caption?: string;
  idempotencyKey?: string;
}

export interface WhatsAppProviderResult {
  ok: boolean;
  status: WhatsAppSendStatus;
  provider: "whatsapp_cloud";
  to: string;
  messageId?: string;
  error?: string;
  raw?: unknown;
  skippedDuplicate?: boolean;
}

async function callWhatsAppApi(payload: unknown, idempotencyKey?: string): Promise<{ ok: boolean; data?: any; error?: string; status?: number; transient?: boolean }> {
  const cfg = getWhatsAppConfig();
  if (!isWhatsAppConfigured(cfg)) {
    return { ok: false, error: "WhatsApp Cloud API no configurada (faltan WHATSAPP_TOKEN/WHATSAPP_PHONE_NUMBER_ID)" };
  }
  const url = `https://graph.facebook.com/${cfg.apiVersion}/${cfg.phoneNumberId}/messages`;
  let last: { ok: boolean; data?: any; error?: string; status?: number; transient?: boolean } = { ok: false, error: "Error desconocido" };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          "Content-Type": "application/json",
          ...(idempotencyKey ? { "X-Idempotency-Key": idempotencyKey } : {}),
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) return { ok: true, data, status: res.status };
      const msg = data?.error?.message || `HTTP ${res.status}`;
      const transient = res.status === 429 || res.status >= 500;
      last = { ok: false, error: msg, data, status: res.status, transient };
      if (!transient) break;
    } catch (err) {
      last = { ok: false, error: err instanceof Error ? err.message : "Error de conexión con WhatsApp", transient: true };
    }
    if (attempt < 2 && last.transient) await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
  }
  return last;
}

export async function sendWhatsAppText(params: SendTextParams): Promise<WhatsAppProviderResult> {
  const cfg = getWhatsAppConfig();
  let to: string;
  try {
    to = normalizePhone(params.to, cfg.defaultCountryCode);
  } catch (e) {
    return { ok: false, status: "failed", provider: "whatsapp_cloud", to: params.to, error: e instanceof Error ? e.message : "Número inválido" };
  }
  const result = await callWhatsAppApi({
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "text",
    text: { preview_url: false, body: params.body },
  }, params.idempotencyKey);
  if (!result.ok) {
    return { ok: false, status: "failed", provider: "whatsapp_cloud", to, error: result.error, raw: result.data };
  }
  return { ok: true, status: "sent_to_provider", provider: "whatsapp_cloud", to, messageId: result.data?.messages?.[0]?.id, raw: result.data };
}

export async function sendWhatsAppDocument(params: SendDocumentParams): Promise<WhatsAppProviderResult> {
  const cfg = getWhatsAppConfig();
  let to: string;
  try {
    to = normalizePhone(params.to, cfg.defaultCountryCode);
  } catch (e) {
    return { ok: false, status: "failed", provider: "whatsapp_cloud", to: params.to, error: e instanceof Error ? e.message : "Número inválido" };
  }
  const result = await callWhatsAppApi({
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "document",
    document: {
      link: params.link,
      filename: params.filename,
      caption: params.caption?.slice(0, 1024),
    },
  }, params.idempotencyKey);
  if (!result.ok) {
    return { ok: false, status: "failed", provider: "whatsapp_cloud", to, error: result.error, raw: result.data };
  }
  return { ok: true, status: "sent_to_provider", provider: "whatsapp_cloud", to, messageId: result.data?.messages?.[0]?.id, raw: result.data };
}

export function formatDateOnly(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Lima" });
}

export function buildQuoteMessage(input: {
  clientName: string;
  quoteNumber: string;
  issuedAt: string;
  validUntil?: string;
  discountSoles?: string;
  totalSoles: string;
  itemsSummary: string;
}): string {
  return [
    `Hola, ${input.clientName}.`,
    "",
    `Le compartimos la cotización N.° ${input.quoteNumber} de Comercial Amaristo.`,
    `Fecha de emisión: ${formatDateOnly(input.issuedAt)}.`,
    input.validUntil ? `Vigencia: ${formatDateOnly(input.validUntil)}.` : null,
    "",
    "Productos cotizados:",
    input.itemsSummary,
    input.discountSoles && input.discountSoles !== "0.00" ? `Descuento: S/ ${input.discountSoles}.` : null,
    `Total: S/ ${input.totalSoles}.`,
    "",
    "Adjuntamos el documento para que pueda revisarlo.",
    "Gracias por su preferencia. Comercial Amaristo.",
  ].filter((l) => l !== null).join("\n");
}

export function buildSaleMessage(input: {
  clientName: string;
  saleNumber: string;
  soldAt: string;
  totalSoles: string;
  paymentMethod?: string;
  status?: string;
  itemsSummary: string;
}): string {
  return [
    `Hola, ${input.clientName}. Gracias por comprar en Comercial Amaristo.`,
    "",
    "Le compartimos el resumen de su compra:",
    `Venta: ${input.saleNumber}`,
    `Fecha: ${formatDateOnly(input.soldAt)}`,
    input.paymentMethod ? `Método de pago: ${input.paymentMethod}` : null,
    input.status ? `Estado: ${input.status}` : null,
    "",
    "Productos adquiridos:",
    input.itemsSummary,
    `Total: S/ ${input.totalSoles}.`,
    "",
    "Adjuntamos el comprobante/detalle de su compra para su consulta.",
    "¡Gracias por su preferencia!",
  ].filter((l) => l !== null).join("\n");
}

export function buildStockAlertMessage(input: {
  productName: string;
  code: string;
  stock: number;
  minStock: number;
  suggestedQty?: number;
}): string {
  return [
    "ALERTA DE INVENTARIO - COMERCIAL AMARISTO",
    "",
    "Se ha detectado un producto con stock bajo.",
    `Producto: ${input.productName}`,
    `Código: ${input.code}`,
    `Stock actual: ${input.stock}`,
    `Stock mínimo: ${input.minStock}`,
    typeof input.suggestedQty === "number" ? `Cantidad sugerida de reposición: ${input.suggestedQty}` : null,
    "",
    "Se recomienda revisar el inventario y gestionar su reposición.",
  ].filter((l) => l !== null).join("\n");
}

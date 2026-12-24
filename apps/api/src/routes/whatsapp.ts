import { Router } from "express";
import { z } from "zod";
import {
  buildQuoteMessage,
  buildSaleMessage,
  formatDateOnly,
  getWhatsAppConfig,
  isWhatsAppConfigured,
  normalizePhone,
  sendWhatsAppDocument,
  sendWhatsAppText,
} from "../services/whatsapp.js";
import { findByIdempotencyKey, logCommunication, listCommunications, updateCommunicationStatus, updateCommunicationStatusByProviderId } from "../services/logStore.js";
import { createPdfDocument } from "../services/pdf.js";

export const whatsappRouter = Router();

const lineSchema = z.object({
  productName: z.string(),
  presentation: z.string().optional(),
  quantity: z.number(),
  unitPriceCents: z.number().optional(),
  lineTotalCents: z.number().optional(),
});

const quoteSchema = z.object({
  to: z.string().min(6),
  clientName: z.string().min(1),
  quoteNumber: z.string().min(1),
  quoteId: z.string().optional(),
  clientId: z.string().optional(),
  issuedAt: z.string().min(1),
  validUntil: z.string().optional(),
  totalSoles: z.string().min(1),
  subtotalSoles: z.string().optional(),
  discountSoles: z.string().optional(),
  itemsSummary: z.string().min(1),
  lines: z.array(lineSchema).optional(),
  documentLink: z.string().url().optional(),
  documentFilename: z.string().optional(),
  requestedBy: z.string().default("Sistema"),
  idempotencyKey: z.string().optional(),
});

whatsappRouter.post("/send-quote", async (req, res) => {
  const parsed = quoteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "Datos de cotización inválidos", details: parsed.error.flatten() });
  const input = parsed.data;
  const cfg = getWhatsAppConfig();
  if (!isWhatsAppConfigured(cfg)) {
    return res.status(503).json({
      ok: false,
      error: "WhatsApp Cloud API no configurada. Define WHATSAPP_TOKEN y WHATSAPP_PHONE_NUMBER_ID en el backend.",
    });
  }
  let normalizedTo: string;
  try { normalizedTo = normalizePhone(input.to); } catch (e) {
    return res.status(400).json({ ok: false, error: e instanceof Error ? e.message : "Número inválido" });
  }
  const key = input.idempotencyKey ?? `quote:${input.quoteId ?? input.quoteNumber}`;
  const existing = findByIdempotencyKey(key);
  if (existing) {
    return res.json({ ok: existing.status !== "failed", status: existing.status, logId: existing.id, to: existing.to, messageId: existing.providerMessageId, duplicate: true });
  }

  const message = buildQuoteMessage(input);
  const log = logCommunication({
    kind: "quote",
    channel: "WhatsApp",
    to: normalizedTo,
    recipientName: input.clientName,
    clientId: input.clientId,
    quoteId: input.quoteId,
    quoteNumber: input.quoteNumber,
    subject: `Cotización ${input.quoteNumber}`,
    message,
    status: "pending",
    provider: "whatsapp_cloud",
    requestedBy: input.requestedBy,
    idempotencyKey: key,
  });

  let documentLink = input.documentLink;
  let documentFilename = input.documentFilename || `Cotizacion-${input.quoteNumber}.pdf`;
  if (!documentLink && input.lines?.length) {
    const pdfLines = [
      `Cotización: ${input.quoteNumber}`,
      `Cliente: ${input.clientName}`,
      `Emisión: ${formatDateOnly(input.issuedAt)}`,
      input.validUntil ? `Vigencia: ${formatDateOnly(input.validUntil)}` : "",
      "",
      "Detalle:",
      ...input.lines.map((l) => `- ${l.productName}${l.presentation ? ` (${l.presentation})` : ""} x${l.quantity} - S/ ${((l.lineTotalCents ?? 0) / 100).toFixed(2)}`),
      "",
      input.subtotalSoles ? `Subtotal: S/ ${input.subtotalSoles}` : "",
      input.discountSoles ? `Descuento: S/ ${input.discountSoles}` : "",
      `Total: S/ ${input.totalSoles}`,
      "",
      "Gracias por su preferencia. Comercial Amaristo.",
    ].filter(Boolean);
    const doc = createPdfDocument(`Cotización ${input.quoteNumber}`, pdfLines);
    documentLink = doc.url;
    documentFilename = doc.filename;
  }

  const textResult = await sendWhatsAppText({ to: normalizedTo, body: message, idempotencyKey: `${key}:text` });
  let docResult = null as null | Awaited<ReturnType<typeof sendWhatsAppDocument>>;
  let finalError = textResult.error;
  let messageId = textResult.messageId;

  if (textResult.ok && documentLink) {
    docResult = await sendWhatsAppDocument({
      to: normalizedTo,
      link: documentLink,
      filename: documentFilename,
      caption: `Cotización ${input.quoteNumber} - Comercial Amaristo`,
      idempotencyKey: `${key}:doc`,
    });
    if (!docResult.ok) finalError = `Mensaje enviado, pero documento no pudo enviarse: ${docResult.error}`;
    messageId = docResult.messageId || messageId;
  }

  updateCommunicationStatus(log.id, {
    status: textResult.ok ? "sent_to_provider" : "failed",
    providerMessageId: messageId,
    error: finalError,
    raw: { text: textResult.raw, document: docResult?.raw },
  });

  return res.status(textResult.ok ? 200 : 502).json({
    ok: textResult.ok,
    logId: log.id,
    status: textResult.ok ? "sent_to_provider" : "failed",
    to: normalizedTo,
    provider: "whatsapp_cloud",
    messageId,
    document: docResult ? { ok: docResult.ok, error: docResult.error, messageId: docResult.messageId } : undefined,
    error: finalError,
  });
});

const saleSchema = z.object({
  to: z.string().min(6),
  clientName: z.string().min(1),
  saleNumber: z.string().min(1),
  saleId: z.string().optional(),
  clientId: z.string().optional(),
  soldAt: z.string().min(1),
  totalSoles: z.string().min(1),
  paymentMethod: z.string().optional(),
  status: z.string().optional(),
  itemsSummary: z.string().min(1),
  lines: z.array(lineSchema).optional(),
  documentLink: z.string().url().optional(),
  documentFilename: z.string().optional(),
  requestedBy: z.string().default("Sistema"),
  idempotencyKey: z.string().optional(),
});

whatsappRouter.post("/send-sale", async (req, res) => {
  const parsed = saleSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "Datos de venta inválidos", details: parsed.error.flatten() });
  const input = parsed.data;
  const cfg = getWhatsAppConfig();
  if (!isWhatsAppConfigured(cfg)) {
    return res.status(503).json({
      ok: false,
      error: "WhatsApp Cloud API no configurada. Define WHATSAPP_TOKEN y WHATSAPP_PHONE_NUMBER_ID en el backend.",
    });
  }
  let normalizedTo: string;
  try { normalizedTo = normalizePhone(input.to); } catch (e) {
    return res.status(400).json({ ok: false, error: e instanceof Error ? e.message : "Número inválido" });
  }
  const key = input.idempotencyKey ?? `sale:${input.saleId ?? input.saleNumber}`;
  const existing = findByIdempotencyKey(key);
  if (existing) {
    return res.json({ ok: existing.status !== "failed", status: existing.status, logId: existing.id, to: existing.to, messageId: existing.providerMessageId, duplicate: true });
  }

  const message = buildSaleMessage(input);
  const log = logCommunication({
    kind: "sale",
    channel: "WhatsApp",
    to: normalizedTo,
    recipientName: input.clientName,
    clientId: input.clientId,
    saleId: input.saleId,
    saleNumber: input.saleNumber,
    subject: `Venta ${input.saleNumber}`,
    message,
    status: "pending",
    provider: "whatsapp_cloud",
    requestedBy: input.requestedBy,
    idempotencyKey: key,
  });

  let documentLink = input.documentLink;
  let documentFilename = input.documentFilename || `Comprobante-Venta-${input.saleNumber}.pdf`;
  if (!documentLink && input.lines?.length) {
    const pdfLines = [
      `Venta: ${input.saleNumber}`,
      `Cliente: ${input.clientName}`,
      `Fecha: ${formatDateOnly(input.soldAt)}`,
      `Medio de pago: ${input.paymentMethod ?? "-"}`,
      `Estado: ${input.status ?? "-"}`,
      "",
      "Detalle de compra:",
      ...input.lines.map((l) => `- ${l.productName}${l.presentation ? ` (${l.presentation})` : ""} x${l.quantity} - S/ ${((l.lineTotalCents ?? 0) / 100).toFixed(2)}`),
      "",
      `Total: S/ ${input.totalSoles}`,
      "",
      "Comercial Amaristo - Gracias por su preferencia.",
    ].filter(Boolean);
    const doc = createPdfDocument(`Comprobante de Venta ${input.saleNumber}`, pdfLines);
    documentLink = doc.url;
    documentFilename = doc.filename;
  }

  const textResult = await sendWhatsAppText({ to: normalizedTo, body: message, idempotencyKey: `${key}:text` });
  let docResult = null as null | Awaited<ReturnType<typeof sendWhatsAppDocument>>;
  let finalError = textResult.error;
  let messageId = textResult.messageId;

  if (textResult.ok && documentLink) {
    docResult = await sendWhatsAppDocument({
      to: normalizedTo,
      link: documentLink,
      filename: documentFilename,
      caption: `Comprobante de venta ${input.saleNumber} - Comercial Amaristo`,
      idempotencyKey: `${key}:doc`,
    });
    if (!docResult.ok) finalError = `Mensaje enviado, pero comprobante no pudo enviarse: ${docResult.error}`;
    messageId = docResult.messageId || messageId;
  }

  updateCommunicationStatus(log.id, {
    status: textResult.ok ? "sent_to_provider" : "failed",
    providerMessageId: messageId,
    error: finalError,
    raw: { text: textResult.raw, document: docResult?.raw },
  });

  return res.status(textResult.ok ? 200 : 502).json({
    ok: textResult.ok,
    logId: log.id,
    status: textResult.ok ? "sent_to_provider" : "failed",
    to: normalizedTo,
    provider: "whatsapp_cloud",
    messageId,
    document: docResult ? { ok: docResult.ok, error: docResult.error, messageId: docResult.messageId } : undefined,
    error: finalError,
  });
});

whatsappRouter.get("/logs", (req, res) => {
  const kind = req.query.kind as any;
  res.json({ ok: true, logs: listCommunications({ kind, limit: 200 }) });
});

whatsappRouter.get("/webhook", (req, res) => {
  const cfg = getWhatsAppConfig();
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];
  if (mode === "subscribe" && token === cfg.webhookVerifyToken) {
    return res.status(200).send(String(challenge ?? ""));
  }
  return res.sendStatus(403);
});

whatsappRouter.post("/webhook", (req, res) => {
  try {
    for (const entry of req.body?.entry ?? []) {
      for (const change of entry?.changes ?? []) {
        for (const st of change?.value?.statuses ?? []) {
          if (!st?.id || !st?.status) continue;
          const mapped = st.status === "delivered" ? "delivered"
            : st.status === "read" ? "read"
            : st.status === "failed" ? "failed"
            : st.status === "sent" ? "sent_to_provider"
            : null;
          if (mapped) updateCommunicationStatusByProviderId(st.id, mapped, st);
        }
      }
    }
  } catch {}
  res.sendStatus(200);
});

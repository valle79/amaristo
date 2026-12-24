import { Router } from "express";
import { z } from "zod";
import { getWhatsAppConfig, isWhatsAppConfigured, buildStockAlertMessage, sendWhatsAppText } from "../services/whatsapp.js";
import { getCommunication, logCommunication, updateCommunicationStatus } from "../services/logStore.js";
import { canSendLowStockAlert, getAlertStates, markLowStockAlertSent, markLowStockRecovered } from "../services/alertState.js";

export const alertsRouter = Router();

const stockEventSchema = z.object({
  productId: z.string().min(1),
  skuId: z.string().min(1),
  code: z.string().min(1),
  productName: z.string().min(1),
  stock: z.number().int(),
  minStock: z.number().int().min(0),
  suggestedQty: z.number().int().min(0).optional(),
  source: z.string().optional(),
  movementId: z.string().optional(),
  requestedBy: z.string().default("Sistema"),
});

alertsRouter.get("/state", (_req, res) => {
  res.json({ ok: true, skus: getAlertStates() });
});

// Manual retry of a failed stock alert (idempotent while low stock remains active)
alertsRouter.post("/retry/:logId", async (req, res) => {
  const existing = getCommunication(req.params.logId);
  if (!existing || existing.kind !== "stock_alert" || !existing.skuId) {
    return res.status(404).json({ ok: false, error: "Registro de alerta no encontrado" });
  }
  const state = getAlertStates()[existing.skuId];
  if (!state || !state.activeLowStock) {
    return res.status(400).json({ ok: false, error: "El producto ya no está en estado de stock bajo" });
  }
  const cfg = getWhatsAppConfig();
  if (!isWhatsAppConfigured(cfg) || !cfg.adminNumber) {
    return res.status(503).json({ ok: false, error: "WhatsApp o número de administrador no configurado" });
  }
  const result = await sendWhatsAppText({ to: cfg.adminNumber, body: existing.message, idempotencyKey: `retry:${existing.id}` });
  updateCommunicationStatus(existing.id, {
    status: result.ok ? "sent_to_provider" : "failed",
    providerMessageId: result.messageId || existing.providerMessageId,
    error: result.error,
    raw: result.raw,
  });
  if (result.ok) markLowStockAlertSent({ skuId: existing.skuId, stock: state.lastStock ?? 0, minStock: state.lastMinStock ?? 0, sentAt: new Date().toISOString(), logId: existing.id });
  return res.status(result.ok ? 200 : 502).json({ ok: result.ok, status: result.ok ? "sent_to_provider" : "failed", error: result.error, logId: existing.id });
});

alertsRouter.post("/stock-check", async (req, res) => {
  const parsed = stockEventSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: parsed.error.flatten() });
  const input = parsed.data;
  const cfg = getWhatsAppConfig();

  if (input.stock > input.minStock) {
    const was = markLowStockRecovered(input.skuId, input.stock);
    return res.json({ ok: true, action: "recovered", wasLowStock: was, skuId: input.skuId });
  }

  const decision = canSendLowStockAlert({ skuId: input.skuId, stock: input.stock, minStock: input.minStock });
  if (!decision.shouldSend) {
    return res.json({ ok: true, action: "skipped", reason: decision.reason, skuId: input.skuId });
  }

  const message = buildStockAlertMessage({
    productName: input.productName,
    code: input.code,
    stock: input.stock,
    minStock: input.minStock,
    suggestedQty: input.suggestedQty,
  });

  const meta = { stock: input.stock, minStock: input.minStock, source: input.source, movementId: input.movementId, suggestedQty: input.suggestedQty };

  if (!isWhatsAppConfigured(cfg)) {
    const log = logCommunication({
      kind: "stock_alert", channel: "WhatsApp", to: cfg.adminNumber ?? "", recipientName: cfg.adminName,
      skuId: input.skuId, code: input.code, subject: `Alerta stock bajo: ${input.code}`, message,
      status: "failed", provider: "whatsapp_cloud", error: "WhatsApp Cloud API no configurada. No se envió ningún mensaje.",
      requestedBy: input.requestedBy, meta,
    });
    return res.status(503).json({ ok: false, action: "failed", reason: "WhatsApp no configurado", logId: log.id, error: "WhatsApp Cloud API no configurada (WHATSAPP_TOKEN/WHATSAPP_PHONE_NUMBER_ID)." });
  }
  if (!cfg.adminNumber) {
    const log = logCommunication({
      kind: "stock_alert", channel: "WhatsApp", to: "", recipientName: cfg.adminName,
      skuId: input.skuId, code: input.code, subject: `Alerta stock bajo: ${input.code}`, message,
      status: "failed", provider: "whatsapp_cloud", error: "ADMIN_WHATSAPP_NUMBER no configurado. No se envió ningún mensaje.",
      requestedBy: input.requestedBy, meta,
    });
    return res.status(503).json({ ok: false, action: "failed", reason: "Número admin no configurado", logId: log.id, error: "ADMIN_WHATSAPP_NUMBER no configurado." });
  }

  const idempotencyKey = `stock_alert:${input.skuId}:${input.movementId ?? "event"}`;
  const log = logCommunication({
    kind: "stock_alert", channel: "WhatsApp", to: cfg.adminNumber, recipientName: cfg.adminName,
    skuId: input.skuId, code: input.code, subject: `Alerta stock bajo: ${input.code}`, message,
    status: "pending", provider: "whatsapp_cloud", requestedBy: input.requestedBy, idempotencyKey, meta,
  });

  const result = await sendWhatsAppText({ to: cfg.adminNumber, body: message, idempotencyKey });
  updateCommunicationStatus(log.id, {
    status: result.ok ? "sent_to_provider" : "failed",
    providerMessageId: result.messageId,
    error: result.error,
    raw: result.raw,
  });
  if (result.ok) {
    markLowStockAlertSent({ skuId: input.skuId, stock: input.stock, minStock: input.minStock, sentAt: new Date().toISOString(), logId: log.id });
  }

  return res.status(result.ok ? 200 : 502).json({
    ok: result.ok, action: result.ok ? "sent" : "failed", skuId: input.skuId, to: result.to,
    logId: log.id, status: result.ok ? "sent_to_provider" : "failed", messageId: result.messageId, error: result.error,
  });
});

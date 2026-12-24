import fs from "node:fs";
import path from "node:path";
import { nanoid } from "nanoid";

export type LogKind = "quote" | "sale" | "stock_alert" | "manual";
export type LogStatus = "pending" | "sent_to_provider" | "delivered" | "read" | "failed";

export interface CommunicationLogRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  kind: LogKind;
  channel: "WhatsApp";
  to: string;
  recipientName?: string;
  clientId?: string;
  quoteId?: string;
  quoteNumber?: string;
  saleId?: string;
  saleNumber?: string;
  skuId?: string;
  code?: string;
  subject?: string;
  message: string;
  status: LogStatus;
  provider: "whatsapp_cloud";
  providerMessageId?: string;
  error?: string;
  raw?: unknown;
  requestedBy?: string;
  idempotencyKey?: string;
  meta?: Record<string, unknown>;
}

const DATA_DIR = path.resolve(process.env.AMARISTO_DATA_DIR ?? path.join(process.cwd(), "apps", "api", "data"));
const LOG_FILE = path.join(DATA_DIR, "communications-log.json");

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(LOG_FILE)) fs.writeFileSync(LOG_FILE, "[]", "utf8");
}

function readAll(): CommunicationLogRecord[] {
  ensureStore();
  try {
    const parsed = JSON.parse(fs.readFileSync(LOG_FILE, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(items: CommunicationLogRecord[]) {
  ensureStore();
  fs.writeFileSync(LOG_FILE, JSON.stringify(items, null, 2), "utf8");
}

export function findByIdempotencyKey(key: string): CommunicationLogRecord | undefined {
  return readAll().find((i) => i.idempotencyKey === key && i.status !== "failed");
}

export function logCommunication(input: Omit<CommunicationLogRecord, "id" | "createdAt" | "updatedAt"> & { id?: string }): CommunicationLogRecord {
  const now = new Date().toISOString();
  const record: CommunicationLogRecord = {
    id: input.id ?? `wlog_${nanoid(10)}`,
    createdAt: now,
    updatedAt: now,
    ...input,
  };
  const items = readAll();
  items.unshift(record);
  writeAll(items.slice(0, 5000));
  return record;
}

export function updateCommunicationStatus(id: string, patch: Partial<Pick<CommunicationLogRecord, "status" | "providerMessageId" | "error" | "raw">>): CommunicationLogRecord | undefined {
  const items = readAll();
  const idx = items.findIndex((i) => i.id === id);
  if (idx === -1) return undefined;
  items[idx] = { ...items[idx], ...patch, updatedAt: new Date().toISOString() };
  writeAll(items);
  return items[idx];
}

export function updateCommunicationStatusByProviderId(providerMessageId: string, status: LogStatus, raw?: unknown): CommunicationLogRecord | undefined {
  const items = readAll();
  const idx = items.findIndex((i) => i.providerMessageId === providerMessageId);
  if (idx === -1) return undefined;
  items[idx] = { ...items[idx], status, raw: raw ?? items[idx].raw, updatedAt: new Date().toISOString() };
  writeAll(items);
  return items[idx];
}

export function listCommunications(filters?: { kind?: LogKind; quoteId?: string; saleId?: string; skuId?: string; limit?: number }): CommunicationLogRecord[] {
  const items = readAll();
  return items
    .filter((i) =>
      (!filters?.kind || i.kind === filters.kind) &&
      (!filters?.quoteId || i.quoteId === filters.quoteId) &&
      (!filters?.saleId || i.saleId === filters.saleId) &&
      (!filters?.skuId || i.skuId === filters.skuId),
    )
    .slice(0, filters?.limit ?? 200);
}

export function getCommunication(id: string): CommunicationLogRecord | undefined {
  return readAll().find((i) => i.id === id);
}

import fs from "node:fs";
import path from "node:path";

interface SkuAlertState {
  skuId: string;
  activeLowStock: boolean;
  lastStock?: number;
  lastMinStock?: number;
  lastAlertedAt?: string;
  lastAlertStock?: number;
  lastLogId?: string;
  recoveredAt?: string;
}

interface AlertStateFile {
  skus: Record<string, SkuAlertState>;
}

const DATA_DIR = path.resolve(process.env.AMARISTO_DATA_DIR ?? path.join(process.cwd(), "apps", "api", "data"));
const STATE_FILE = path.join(DATA_DIR, "stock-alert-state.json");

function ensure() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(STATE_FILE)) fs.writeFileSync(STATE_FILE, JSON.stringify({ skus: {} }, null, 2), "utf8");
}

function read(): AlertStateFile {
  ensure();
  try {
    const p = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    if (p && typeof p === "object" && p.skus) return p as AlertStateFile;
  } catch {}
  return { skus: {} };
}

function write(state: AlertStateFile) {
  ensure();
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), "utf8");
}

export function canSendLowStockAlert(params: { skuId: string; stock: number; minStock: number }): { shouldSend: boolean; reason: string } {
  const state = read();
  const prev = state.skus[params.skuId];
  if (prev?.activeLowStock) {
    return { shouldSend: false, reason: "Alerta ya activa para este SKU (sin reposición registrada)." };
  }
  return { shouldSend: true, reason: "Nuevo ingreso a estado de stock bajo." };
}

export function markLowStockAlertSent(params: { skuId: string; stock: number; minStock: number; sentAt: string; logId: string }) {
  const state = read();
  state.skus[params.skuId] = {
    skuId: params.skuId,
    activeLowStock: true,
    lastStock: params.stock,
    lastMinStock: params.minStock,
    lastAlertedAt: params.sentAt,
    lastAlertStock: params.stock,
    lastLogId: params.logId,
    recoveredAt: undefined,
  };
  write(state);
}

export function markLowStockRecovered(skuId: string, stock: number): boolean {
  const state = read();
  const prev = state.skus[skuId];
  if (!prev?.activeLowStock) {
    state.skus[skuId] = { ...(prev ?? { skuId, activeLowStock: false }), skuId, activeLowStock: false, lastStock: stock, recoveredAt: prev?.recoveredAt };
    write(state);
    return false;
  }
  state.skus[skuId] = { ...prev, activeLowStock: false, lastStock: stock, recoveredAt: new Date().toISOString() };
  write(state);
  return true;
}

export function getAlertState(skuId: string): SkuAlertState | undefined {
  return read().skus[skuId];
}

export function getAlertStates(): Record<string, SkuAlertState> {
  return read().skus;
}

import type { CommunicationStatus } from "@amaristo/domain";
import type { WhatsAppApiResult } from "./whatsappApi";

export function formatSolesFromCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function buildItemsSummary(
  lines: Array<{ productName: string; quantity: number; lineTotalCents?: number; presentation?: string }>,
): string {
  return lines
    .map((l) => {
      const total = typeof l.lineTotalCents === "number" ? ` = S/ ${formatSolesFromCents(l.lineTotalCents)}` : "";
      return `- ${l.productName}${l.presentation ? ` (${l.presentation})` : ""} x${l.quantity}${total}`;
    })
    .join("\n");
}

export function mapApiStatusToLogStatus(result: WhatsAppApiResult): CommunicationStatus {
  if (!result.ok) return "Fallido";
  const s = result.status;
  if (s === "delivered") return "Entregado";
  if (s === "read") return "Leído";
  return "Enviado al proveedor";
}

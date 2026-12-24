export type CommunicationChannel =
  | "WhatsApp"
  | "Instagram"
  | "Facebook"
  | "TikTok"
  | "Email"
  | "SMS"
  | "Telefono";

export type CommunicationStatus =
  | "Pendiente"
  | "Enviado al proveedor"
  | "Entregado"
  | "Leído"
  | "Fallido"
  // legacy/manual statuses kept for backward compatibility with demo data
  | "Pendiente de integración"
  | "Enviado (manual)"
  | "Error";

export interface ChannelPreference {
  channel: CommunicationChannel;
  optedIn: boolean;
  handle?: string;
}

export interface MessageTemplate {
  id: string;
  name: string;
  channel: CommunicationChannel;
  subject?: string;
  body: string;
  active: boolean;
}

export interface CommunicationLog {
  id: string;
  date: string;
  clientId: string;
  clientName: string;
  channel: CommunicationChannel;
  templateId?: string;
  subject?: string;
  message: string;
  recipient: string;
  status: CommunicationStatus;
  quoteId?: string;
  saleId?: string;
  skuId?: string;
  productName?: string;
  kind?: "quote" | "sale" | "stock_alert" | "manual";
  user: string;
  role: "Administrador" | "Vendedor" | "Almacén";
  provider: string;
  externalId?: string;
  note?: string;
  error?: string;
}

export interface DeliveryReceipt {
  ok: boolean;
  status: CommunicationStatus;
  provider: string;
  externalId?: string;
  error?: string;
}

export interface CommunicationAdapter {
  readonly channel: CommunicationChannel;
  readonly provider: string;
  readonly configured: boolean;
  send(log: CommunicationLog): Promise<DeliveryReceipt>;
}

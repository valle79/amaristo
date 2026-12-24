import type { ChannelPreference, CommunicationChannel } from './communication';

export type Role = 'Administrador' | 'Vendedor' | 'Almacén';

export type ClientType =
  | 'Bodega'
  | 'Minimarket'
  | 'Licorería'
  | 'Bar'
  | 'Restaurante'
  | 'Discoteca'
  | 'Eventos';

export type ClientStage =
  | 'Prospecto'
  | 'Cotizado'
  | 'Inactivo'
  | 'En riesgo'
  | 'Recurrente'
  | 'Nuevo';

export type LoyaltyLevelName =
  | 'Corona Bronce'
  | 'Corona Plata'
  | 'Corona Oro'
  | 'Corona Real';

export interface Client {
  id: string;
  reasonName: string;
  tradeName: string;
  documentType: 'DNI' | 'RUC';
  documentNumber: string;
  type: ClientType;
  contactName: string;
  phone: string;
  district: string;
  seller: string;
  contactConsent: boolean;
  stage: ClientStage;
  loyaltyLevel: LoyaltyLevelName;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  lastPurchaseAt?: string;
  lastContactAt?: string;
  nextFollowUpAt?: string;
  notes?: string;
  preferredChannel?: CommunicationChannel;
  channels?: ChannelPreference[];
  socialHandle?: string;
}

export type InteractionType =
  | 'Llamada'
  | 'Visita'
  | 'Mensaje'
  | 'Nota'
  | 'Alta'
  | 'Cotización'
  | 'Envío'
  | 'Aprobación'
  | 'Rechazo'
  | 'Venta'
  | 'Anulación'
  | 'Cambio de etapa'
  | 'Cambio de nivel';

export interface Interaction {
  id: string;
  clientId: string;
  date: string;
  type: InteractionType;
  note: string;
  nextFollowUpAt?: string;
  automatic: boolean;
  createdByRole: Role;
}

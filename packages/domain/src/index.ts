export type { Role, ClientType, ClientStage, LoyaltyLevelName, Client, Interaction, InteractionType } from './entities/client';
export type {
  CommunicationChannel,
  CommunicationStatus,
  ChannelPreference,
  MessageTemplate,
  CommunicationLog,
  DeliveryReceipt,
  CommunicationAdapter,
} from './entities/communication';
export type { Product, Sku, Lot, Movement, MovementType, MovementReason, CatalogChange, CatalogAuditEntry } from './entities/inventory';
export type { Quote, QuoteStatus, QuoteLine, QuoteDiscountRules, QuoteTotals } from './entities/quote';
export type { Sale, SaleLine, SaleStatus, PaymentMethod } from './entities/sale';
export * from './value-objects/money';
export * from './rules/constants';
export * from './rules/config';
export * from './rules/client-stage';
export * from './rules/loyalty';
export * from './rules/inventory';
export * from './rules/pricing';
export * from './rules/commercial';
export * from './rules/communication';
export * from './services/sales';
export * from './services/dashboard';
export * from './services/catalog';
export type { ClientRepository, CommunicationRepository, InventoryRepository, QuoteRepository, SaleRepository, ConfigRepository, Repositories } from './repositories/interfaces';
export { clientSchema, movementInputSchema } from './schemas/forms';
export type { ClientFormInput } from './schemas/forms';
export * from './schemas/catalog';
export type { TaskPriority, TaskStatus, TaskModule, TaskAction, OperationalTask, TaskCompletion, TaskSnooze } from './entities/task';
export * from './rules/tasks';
export * from './services/task-engine';
export * from './services/task-state';

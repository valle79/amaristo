import Dexie, { type Table } from 'dexie';
import type {
  CatalogAuditEntry,
  Client,
  CommunicationLog,
  Interaction,
  Lot,
  MessageTemplate,
  Movement,
  Product,
  Quote,
  Sale,
  Sku,
} from '@amaristo/domain';
import type { Config } from '@amaristo/domain';

export interface ConfigRecord extends Config {
  id: 'default';
}

export class AmaristoDatabase extends Dexie {
  products!: Table<Product, string>;
  skus!: Table<Sku, string>;
  lots!: Table<Lot, string>;
  movements!: Table<Movement, string>;
  clients!: Table<Client, string>;
  interactions!: Table<Interaction, string>;
  quotes!: Table<Quote, string>;
  sales!: Table<Sale, string>;
  config!: Table<ConfigRecord, string>;
  communications!: Table<CommunicationLog, string>;
  templates!: Table<MessageTemplate, string>;
  catalogAudit!: Table<CatalogAuditEntry, string>;

  constructor() {
    super('amaristo-crm');
    this.version(1).stores({
      products: 'id, category, name, brand, active',
      skus: 'id, productId, code, active',
      lots: 'id, skuId, expiresAt',
      movements: 'id, skuId, date, type, reason',
      clients: 'id, tradeName, documentNumber, stage, loyaltyLevel, seller, district, active',
      interactions: 'id, clientId, date, type',
      quotes: 'id, number, clientId, status, issuedAt',
      sales: 'id, number, clientId, status, soldAt',
      config: 'id',
    });
    this.version(2).stores({
      communications: 'id, date, clientId, channel, status, quoteId, saleId',
      templates: 'id, channel, active',
    });
    this.version(3).stores({
      communications: 'id, date, clientId, channel, status, quoteId, saleId, skuId, kind',
    });
    this.version(4).stores({
      products: 'id, category, name, brand, active, barcode, updatedAt',
      skus: 'id, productId, code, active, barcode, updatedAt',
      movements: 'id, skuId, date, type, reason, lotId',
      catalogAudit: 'id, entityType, entityId, skuId, date, action',
    });
  }
}

export const db = new AmaristoDatabase();

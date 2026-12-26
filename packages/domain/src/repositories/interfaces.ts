import type { Client, Interaction } from '../entities/client';
import type { CommunicationLog, MessageTemplate } from '../entities/communication';
import type { CatalogAuditEntry, Lot, Movement, Product, Sku } from '../entities/inventory';
import type { Quote } from '../entities/quote';
import type { Sale } from '../entities/sale';
import type { Config } from '../rules/config';

export interface ClientRepository {
  list(): Promise<Client[]>;
  getById(id: string): Promise<Client | undefined>;
  save(client: Client): Promise<void>;
  listInteractions(clientId?: string): Promise<Interaction[]>;
  saveInteraction(interaction: Interaction): Promise<void>;
}

export interface InventoryRepository {
  listProducts(): Promise<Product[]>;
  saveProduct(product: Product): Promise<void>;
  listSkus(): Promise<Sku[]>;
  saveSku(sku: Sku): Promise<void>;
  listLots(skuId?: string): Promise<Lot[]>;
  saveLot(lot: Lot): Promise<void>;
  listMovements(skuId?: string): Promise<Movement[]>;
  saveMovement(movement: Movement): Promise<void>;
  listCatalogAudit(entityId?: string): Promise<CatalogAuditEntry[]>;
  saveCatalogAudit(entry: CatalogAuditEntry): Promise<void>;
  replaceAll(products: Product[], skus: Sku[], lots: Lot[], movements: Movement[]): Promise<void>;
}

export interface QuoteRepository {
  list(): Promise<Quote[]>;
  getById(id: string): Promise<Quote | undefined>;
  save(quote: Quote): Promise<void>;
}

export interface SaleRepository {
  list(): Promise<Sale[]>;
  getById(id: string): Promise<Sale | undefined>;
  save(sale: Sale): Promise<void>;
}

export interface ConfigRepository {
  get(): Promise<Config | undefined>;
  save(config: Config): Promise<void>;
}

export interface CommunicationRepository {
  listLogs(): Promise<CommunicationLog[]>;
  saveLog(log: CommunicationLog): Promise<void>;
  listTemplates(): Promise<MessageTemplate[]>;
  saveTemplate(template: MessageTemplate): Promise<void>;
}

export interface Repositories {
  clients: ClientRepository;
  inventory: InventoryRepository;
  quotes: QuoteRepository;
  sales: SaleRepository;
  config: ConfigRepository;
  communications: CommunicationRepository;
}

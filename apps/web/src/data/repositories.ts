import { defaultConfig } from '@amaristo/domain';
import type {
  ClientRepository,
  CommunicationRepository,
  Config,
  ConfigRepository,
  InventoryRepository,
  QuoteRepository,
  Repositories,
  SaleRepository,
} from '@amaristo/domain';
import { db, type ConfigRecord } from './db';
import { generateDemoData } from './seed/demo-data';

export async function ensureDemoSeed(force = false): Promise<void> {
  const existing = await db.config.get('default');
  if (existing && !force) return;
  const dataset = generateDemoData();
  const config: ConfigRecord = { id: 'default', ...defaultConfig() };
  await db.transaction('rw', [db.products, db.skus, db.lots, db.movements, db.clients, db.interactions, db.quotes, db.sales, db.config, db.communications, db.templates, db.catalogAudit], async () => {
    await Promise.all([
      db.products.clear(),
      db.skus.clear(),
      db.lots.clear(),
      db.movements.clear(),
      db.clients.clear(),
      db.interactions.clear(),
      db.quotes.clear(),
      db.sales.clear(),
      db.config.clear(),
      db.communications.clear(),
      db.templates.clear(),
      db.catalogAudit.clear(),
    ]);
    await Promise.all([
      db.products.bulkAdd(dataset.products),
      db.skus.bulkAdd(dataset.skus),
      db.lots.bulkAdd(dataset.lots),
      db.movements.bulkAdd(dataset.movements),
      db.clients.bulkAdd(dataset.clients),
      db.interactions.bulkAdd(dataset.interactions),
      db.quotes.bulkAdd(dataset.quotes),
      db.sales.bulkAdd(dataset.sales),
      db.config.put(config),
      db.communications.bulkAdd(dataset.communications),
      db.templates.bulkAdd(dataset.templates),
    ]);
  });
}

const clients: ClientRepository = {
  async list() { return db.clients.toArray(); },
  async getById(id) { return db.clients.get(id); },
  async save(client) { await db.clients.put(client); },
  async listInteractions(clientId) {
    if (clientId) return db.interactions.where('clientId').equals(clientId).toArray();
    return db.interactions.toArray();
  },
  async saveInteraction(interaction) { await db.interactions.put(interaction); },
};

const inventory: InventoryRepository = {
  async listProducts() { return db.products.toArray(); },
  async saveProduct(product) { await db.products.put(product); },
  async listSkus() { return db.skus.toArray(); },
  async saveSku(sku) { await db.skus.put(sku); },
  async listLots(skuId) {
    if (skuId) return db.lots.where('skuId').equals(skuId).toArray();
    return db.lots.toArray();
  },
  async saveLot(lot) { await db.lots.put(lot); },
  async listMovements(skuId) {
    if (skuId) return db.movements.where('skuId').equals(skuId).toArray();
    return db.movements.toArray();
  },
  async saveMovement(movement) { await db.movements.put(movement); },
  async listCatalogAudit(entityId) {
    if (entityId) return db.catalogAudit.where('entityId').equals(entityId).toArray();
    return db.catalogAudit.toArray();
  },
  async saveCatalogAudit(entry) { await db.catalogAudit.put(entry); },
  async replaceAll(products, skus, lots, movements) {
    await db.transaction('rw', db.products, db.skus, db.lots, db.movements, async () => {
      await Promise.all([db.products.clear(), db.skus.clear(), db.lots.clear(), db.movements.clear()]);
      await Promise.all([
        db.products.bulkAdd(products),
        db.skus.bulkAdd(skus),
        db.lots.bulkAdd(lots),
        db.movements.bulkAdd(movements),
      ]);
    });
  },
};

const quotes: QuoteRepository = {
  async list() { return db.quotes.toArray(); },
  async getById(id) { return db.quotes.get(id); },
  async save(quote) { await db.quotes.put(quote); },
};

const sales: SaleRepository = {
  async list() { return db.sales.toArray(); },
  async getById(id) { return db.sales.get(id); },
  async save(sale) { await db.sales.put(sale); },
};

const config: ConfigRepository = {
  async get() {
    const record = await db.config.get('default');
    if (!record) return undefined;
    const { id: _id, ...rest } = record;
    return rest as Config;
  },
  async save(value) { await db.config.put({ id: 'default', ...value }); },
};

const communications: CommunicationRepository = {
  async listLogs() { return db.communications.orderBy('date').reverse().toArray(); },
  async saveLog(log) { await db.communications.put(log); },
  async listTemplates() { return db.templates.toArray(); },
  async saveTemplate(template) { await db.templates.put(template); },
};

export const repositories: Repositories = { clients, inventory, quotes, sales, config, communications };

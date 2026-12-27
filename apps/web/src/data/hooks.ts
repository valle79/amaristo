import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  previewInitialStockImport,
  solesToCents,
  type CatalogImportRow,
  type ExistingProductPolicy,
  type InitialStockImportRow,
  type Lot,
  type Movement,
  type Product,
  type Sku,
} from '@amaristo/domain';
import { getPermissions } from '@/contexts/AuthContext';
import { sendQuoteWhatsApp } from '@/data/whatsappApi';
import type {
  BulkUpdateRequest,
  ClientRequest,
  ConfigRequest,
  CreateQuoteRequest,
  CreateSaleRequest,
  CreateUserRequest,
  ImportRequest,
  InteractionRequest,
  LotResponse,
  MovementRequest,
  MovementResponse,
  PageResponse,
  ProductRequest,
  ProductResponse,
  QueryParams,
  Role,
  SendCommunicationRequest,
  SkuRequest,
  SkuResponse,
  UpdateChannelsRequest,
  UpdateQuoteStatusRequest,
} from '@/types/api';
import { clientsService } from '@/services/clients.service';
import { catalogService } from '@/services/catalog.service';
import { communicationsService } from '@/services/communications.service';
import { configService, dashboardService } from '@/services/settings.service';
import { quotesService } from '@/services/quotes.service';
import { salesService } from '@/services/sales.service';
import { usersService } from '@/services/users.service';

export const keys = {
  clients: (params?: QueryParams) => ['clients', params ?? {}] as const,
  client: (id?: string) => ['client', id ?? ''] as const,
  riskClients: ['clients', 'risk'] as const,
  interactions: (clientId?: string) => ['interactions', clientId ?? 'all'] as const,
  products: (params?: QueryParams) => ['products', params ?? {}] as const,
  categories: ['productCategories'] as const,
  brands: ['productBrands'] as const,
  skus: (params?: QueryParams) => ['skus', params ?? {}] as const,
  sku: (id?: string) => ['sku', id ?? ''] as const,
  lots: (skuId?: string) => ['lots', skuId ?? 'all'] as const,
  movements: (params?: QueryParams) => ['movements', params ?? {}] as const,
  skuMovements: (skuId: string, params?: QueryParams) => ['skuMovements', skuId, params ?? {}] as const,
  alerts: ['inventoryAlerts'] as const,
  catalogAudit: (params?: QueryParams) => ['catalogAudit', params ?? {}] as const,
  quotes: (params?: QueryParams) => ['quotes', params ?? {}] as const,
  quote: (id?: string) => ['quote', id ?? ''] as const,
  sales: (params?: QueryParams) => ['sales', params ?? {}] as const,
  sale: (id?: string) => ['sale', id ?? ''] as const,
  communications: (params?: QueryParams) => ['communications', params ?? {}] as const,
  config: ['config'] as const,
  dashboard: (params?: QueryParams) => ['dashboard', params ?? {}] as const,
  users: ['users'] as const,
};

function useInvalidateAll() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

async function fetchAllPages<T>(load: (page: number) => Promise<PageResponse<T>>): Promise<T[]> {
  const first = await load(0);
  const items = [...(first.content ?? [])];
  for (let page = 1; page < (first.totalPages ?? 1); page += 1) {
    const next = await load(page);
    items.push(...(next.content ?? []));
  }
  return items;
}

function asProduct(product: ProductResponse): Product {
  return {
    id: product.id,
    category: product.category,
    name: product.name,
    brand: product.brand,
    active: product.active,
    barcode: product.barcode,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

function asSku(sku: SkuResponse): Sku {
  return {
    id: sku.id,
    productId: sku.productId,
    variant: sku.variant ?? '',
    presentation: sku.presentation,
    unitsPerPack: sku.unitsPerPack,
    code: sku.code,
    priceCents: sku.priceCents,
    averageCostCents: sku.averageCostCents ?? 0,
    minStock: sku.minStock,
    optimalStock: sku.optimalStock,
    active: sku.active,
    barcode: sku.barcode,
    notes: sku.notes,
    createdAt: sku.createdAt,
    updatedAt: sku.updatedAt,
  };
}

function asLot(lot: LotResponse): Lot {
  return lot;
}

function asMovement(movement: MovementResponse): Movement {
  return { ...movement, unitCostCents: movement.unitCostCents ?? 0 };
}

const PAGE_SIZE = 200;

export function usePermissions(role: Role | null | undefined) {
  return getPermissions(role);
}

export function useClients(params?: QueryParams) {
  return useQuery({ queryKey: keys.clients(params), queryFn: () => clientsService.list(params) });
}

export function useRiskClients(enabled = true) {
  return useQuery({
    queryKey: keys.riskClients,
    queryFn: async () => {
      const response = await clientsService.list({ stage: 'En riesgo', size: 20 });
      return response.content;
    },
    enabled,
  });
}

export function useClient(id: string | undefined) {
  return useQuery({
    queryKey: keys.client(id),
    queryFn: () => clientsService.get(id ?? ''),
    enabled: Boolean(id),
  });
}

export function useInteractions(clientId?: string) {
  return useQuery({
    queryKey: keys.interactions(clientId),
    queryFn: () => clientsService.listInteractions(clientId ?? ''),
    enabled: Boolean(clientId),
  });
}

export function useProducts(params?: QueryParams) {
  return useQuery({ queryKey: keys.products(params), queryFn: () => catalogService.listProducts(params) });
}

export function useProductCategories() {
  return useQuery({ queryKey: keys.categories, queryFn: () => catalogService.categories() });
}

export function useProductBrands() {
  return useQuery({ queryKey: keys.brands, queryFn: () => catalogService.brands() });
}

export function useSkus(params?: QueryParams) {
  return useQuery({ queryKey: keys.skus(params), queryFn: () => catalogService.listSkus(params) });
}

export function useSku(id?: string) {
  return useQuery({
    queryKey: keys.sku(id),
    queryFn: () => catalogService.getSku(id ?? ''),
    enabled: Boolean(id),
  });
}

export function useLots(skuId?: string) {
  return useQuery({ queryKey: keys.lots(skuId), queryFn: () => catalogService.listLots(skuId) });
}

export function useSkuLots(skuId?: string) {
  return useQuery({
    queryKey: ['skuLots', skuId ?? ''],
    queryFn: () => catalogService.listSkuLots(skuId ?? ''),
    enabled: Boolean(skuId),
  });
}

export function useMovements(params?: QueryParams) {
  return useQuery({ queryKey: keys.movements(params), queryFn: () => catalogService.listMovements(params) });
}

export function useSkuMovements(skuId: string | undefined, params?: QueryParams) {
  return useQuery({
    queryKey: keys.skuMovements(skuId ?? '', params),
    queryFn: () => catalogService.listSkuMovements(skuId ?? '', params),
    enabled: Boolean(skuId),
  });
}

export function useStockAlerts(enabled = true) {
  return useQuery({
    queryKey: keys.alerts,
    queryFn: () => catalogService.getAlerts(),
    enabled,
  });
}

export function useCatalogAudit(params?: QueryParams) {
  return useQuery({ queryKey: keys.catalogAudit(params), queryFn: () => catalogService.listAudit(params) });
}

/** Catálogo completo para pantallas que calculan stock y arman el cotizador en el cliente. */
export function useCatalog() {
  const products = useQuery({
    queryKey: ['catalog', 'products'],
    queryFn: () => fetchAllPages((page) => catalogService.listProducts({ page, size: PAGE_SIZE })),
  });
  const skus = useQuery({
    queryKey: ['catalog', 'skus'],
    queryFn: () => fetchAllPages((page) => catalogService.listSkus({ page, size: PAGE_SIZE })),
  });
  const lots = useQuery({
    queryKey: ['catalog', 'lots'],
    queryFn: () => catalogService.listLots(),
  });
  const movements = useQuery({
    queryKey: ['catalog', 'movements'],
    queryFn: () => fetchAllPages((page) => catalogService.listMovements({ page, size: PAGE_SIZE })),
  });

  return {
    products: { ...products, data: (products.data ?? []).map(asProduct) },
    skus: { ...skus, data: (skus.data ?? []).map(asSku) },
    lots: { ...lots, data: (lots.data ?? []).map(asLot) },
    movements: { ...movements, data: (movements.data ?? []).map(asMovement) },
  };
}

export function useQuotes(params?: QueryParams) {
  return useQuery({ queryKey: keys.quotes(params), queryFn: () => quotesService.list(params) });
}

export function useQuote(id?: string) {
  return useQuery({
    queryKey: keys.quote(id),
    queryFn: () => quotesService.get(id ?? ''),
    enabled: Boolean(id),
  });
}

export function useSales(params?: QueryParams) {
  return useQuery({ queryKey: keys.sales(params), queryFn: () => salesService.list(params) });
}

export function useSale(id?: string) {
  return useQuery({
    queryKey: keys.sale(id),
    queryFn: () => salesService.get(id ?? ''),
    enabled: Boolean(id),
  });
}

export function useCommunications(params?: QueryParams) {
  return useQuery({
    queryKey: keys.communications(params),
    queryFn: () => communicationsService.list(params),
  });
}

export function useConfig(enabled = true) {
  return useQuery({
    queryKey: keys.config,
    queryFn: () => configService.get(),
    enabled,
  });
}

export function useDashboardIndicators(params?: QueryParams) {
  return useQuery({
    queryKey: keys.dashboard(params),
    queryFn: () => dashboardService.indicators(params),
  });
}

export function useUsers(enabled = true) {
  return useQuery({ queryKey: keys.users, queryFn: () => usersService.list(), enabled });
}

export function useSaveClient() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (vars: { id?: string; input: ClientRequest }) =>
      vars.id ? clientsService.update(vars.id, vars.input) : clientsService.create(vars.input),
    onSuccess: invalidate,
  });
}

export function useUpdateClientChannels() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (vars: { id: string; input: UpdateChannelsRequest }) =>
      clientsService.updateChannels(vars.id, vars.input),
    onSuccess: invalidate,
  });
}

export function useUpdateClientStatus() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (vars: { id: string; active: boolean }) =>
      clientsService.updateStatus(vars.id, { active }),
    onSuccess: invalidate,
  });
}

export function useAddInteraction() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (vars: { clientId: string; input: InteractionRequest }) =>
      clientsService.addInteraction(vars.clientId, vars.input),
    onSuccess: invalidate,
  });
}

export function useRecomputeStages() {
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: () => clientsService.recomputeStages(), onSuccess: invalidate });
}

export function useSaveCatalogProduct() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (vars: { id?: string; input: ProductRequest }) =>
      vars.id ? catalogService.updateProduct(vars.id, vars.input) : catalogService.createProduct(vars.input),
    onSuccess: invalidate,
  });
}

export function useUpdateProductStatus() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (vars: { id: string; active: boolean }) =>
      catalogService.updateProductStatus(vars.id, { active }),
    onSuccess: invalidate,
  });
}

export function useSaveCatalogSku() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (vars: { id?: string; productId?: string; input: SkuRequest }) => {
      if (vars.id) return catalogService.updateSku(vars.id, vars.input);
      if (!vars.productId) throw new Error('Se requiere el producto para crear un SKU');
      return catalogService.createSku(vars.productId, vars.input);
    },
    onSuccess: invalidate,
  });
}

export function useSetCatalogActive() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (vars: { skuIds: string[]; active: boolean; role?: Role }) =>
      catalogService.bulkUpdateSkus({ skuIds: vars.skuIds, active: vars.active }),
    onSuccess: invalidate,
  });
}

export function useImportCatalog() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: async (vars: {
      rows: CatalogImportRow[];
      policy: ExistingProductPolicy;
      allowNewCategoriesAndBrands: boolean;
      role?: Role;
      fileName?: string;
    }) => {
      const result = await catalogService.applyImport({
        rows: vars.rows.map((row) => ({
          rowNumber: row.rowNumber,
          sku: row.sku,
          name: row.name,
          brand: row.brand,
          category: row.category,
          presentation: row.presentation,
          variant: row.variant,
          unitsPerPack: row.unitsPerPack,
          priceSoles: row.priceSoles,
          averageCostSoles: row.averageCostSoles,
          minStock: row.minStock,
          optimalStock: row.optimalStock,
          barcode: row.barcode,
          active: row.active,
        })),
        policy: vars.policy,
        allowNewCategoriesAndBrands: vars.allowNewCategoriesAndBrands,
      });
      return {
        ...result,
        applied: result.created + result.updated,
        preview: { rejected: Array.from({ length: result.rejected }) },
      };
    },
    onSuccess: invalidate,
  });
}

export function useImportInitialStock() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: async (vars: { rows: InitialStockImportRow[]; role?: Role; fileName?: string }) => {
      const [skuPage, movementPage] = await Promise.all([
        fetchAllPages((page) => catalogService.listSkus({ page, size: PAGE_SIZE })),
        fetchAllPages((page) => catalogService.listMovements({ page, size: PAGE_SIZE })),
      ]);
      const preview = previewInitialStockImport({
        rows: vars.rows,
        skus: skuPage.map(asSku),
        movements: movementPage.map(asMovement),
      });
      if (preview.valid.length === 0) {
        throw new Error(preview.rejected[0]?.messages[0] ?? 'No hay filas válidas para importar');
      }
      for (const row of preview.valid) {
        if (!row.skuId) continue;
        const request: MovementRequest = {
          skuId: row.skuId,
          type: 'Entrada por compra',
          quantity: row.row.quantity,
          unitCostCents: solesToCents(row.row.unitCostSoles),
          reason: 'Apertura',
          document: vars.fileName || 'EXISTENCIAS-INICIALES',
          note: 'Importación de existencias iniciales',
          lotCode: row.row.lotCode,
          expiresAt: row.row.expiresAt,
        };
        await catalogService.registerMovement(request);
      }
      return { applied: preview.valid.length };
    },
    onSuccess: invalidate,
  });
}

export function useUpdateSkuStatus() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (vars: { id: string; active: boolean }) =>
      catalogService.updateSkuStatus(vars.id, { active }),
    onSuccess: invalidate,
  });
}

export function useBulkCatalogAction() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (request: BulkUpdateRequest) => catalogService.bulkUpdateSkus(request),
    onSuccess: invalidate,
  });
}

export function useImportCatalogPreview() {
  return useMutation({ mutationFn: (request: ImportRequest) => catalogService.previewImport(request) });
}

export function useImportCatalogApply() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (request: ImportRequest) => catalogService.applyImport(request),
    onSuccess: invalidate,
  });
}

export function useRegisterInventoryMovement() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (request: MovementRequest) => catalogService.registerMovement(request),
    onSuccess: invalidate,
  });
}

export function useShareWhatsApp() {
  const share = useMutation({
    mutationFn: async (vars: {
      quote: {
        id: string;
        number: string;
        clientId: string;
        issuedAt: string;
        validUntil: string;
        lines: Array<{ productName: string; presentation: string; quantity: number; lineTotalCents: number }>;
        totals: { totalCents: number; subtotalCents: number; discountCents: number };
      };
      client: { id: string; tradeName: string; phone: string };
      role: Role;
    }) => {
      const { quote, client, role } = vars;
      const cents = (value: number) => (value / 100).toFixed(2);
      const result = await sendQuoteWhatsApp({
        to: client.phone,
        clientName: client.tradeName,
        quoteNumber: quote.number,
        quoteId: quote.id,
        clientId: quote.clientId,
        issuedAt: quote.issuedAt,
        validUntil: quote.validUntil,
        totalSoles: cents(quote.totals.totalCents),
        subtotalSoles: cents(quote.totals.subtotalCents),
        discountSoles: cents(quote.totals.discountCents),
        itemsSummary: quote.lines.map((line) => `${line.productName} x${line.quantity}`).join(', ') || quote.number,
        lines: quote.lines.map((line) => ({
          productName: line.productName,
          presentation: line.presentation,
          quantity: line.quantity,
          lineTotalCents: line.lineTotalCents,
        })),
        requestedBy: role,
      });
      if (!result.ok) throw new Error(result.error ?? 'No se pudo enviar por WhatsApp');
      return { mode: 'cloud' as const, log: { recipient: result.to ?? client.phone, id: result.logId } };
    },
  });

  return {
    isPending: share.isPending,
    shareQuote: (
      quote: Parameters<typeof share.mutateAsync>[0]['quote'],
      client: Parameters<typeof share.mutateAsync>[0]['client'],
      role: Role,
    ) => share.mutateAsync({ quote, client, role }),
  };
}

export function useCreateQuote() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (request: CreateQuoteRequest) => quotesService.create(request),
    onSuccess: invalidate,
  });
}

export function useUpdateQuoteStatus() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (vars: { id: string; input: UpdateQuoteStatusRequest }) =>
      quotesService.updateStatus(vars.id, vars.input),
    onSuccess: invalidate,
  });
}

export function useExpireQuotes() {
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: () => quotesService.expire(), onSuccess: invalidate });
}

export function useConvertQuoteToSale() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (request: CreateSaleRequest) => salesService.create(request),
    onSuccess: invalidate,
  });
}

export function useCancelSale() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (id: string) => salesService.cancel(id),
    onSuccess: invalidate,
  });
}

export function useRegisterCommunication() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (request: SendCommunicationRequest) => communicationsService.send(request),
    onSuccess: invalidate,
  });
}

export function useSaveConfig() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (input: ConfigRequest) => configService.update(input),
    onSuccess: invalidate,
  });
}

export function useCreateUser() {
  const invalidate = useInvalidateAll();
  return useMutation({ mutationFn: (input: CreateUserRequest) => usersService.create(input), onSuccess: invalidate });
}

export function useUpdateUserRole() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (vars: { id: string; role: Role }) => usersService.updateRole(vars.id, { role: vars.role }),
    onSuccess: invalidate,
  });
}

export function useUpdateUserStatus() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: (vars: { id: string; enabled: boolean }) => usersService.updateStatus(vars.id, { enabled: vars.enabled }),
    onSuccess: invalidate,
  });
}

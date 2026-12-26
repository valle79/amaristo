import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { defaultConfig, ROLE_PERMISSIONS, type Client, type CommunicationLog, type Quote, type Role, type Sale } from '@amaristo/domain';
import { repositories } from './repositories';
import * as actions from './actions';
import * as catalogActions from './catalogActions';
import {
  assertCanSendWhatsApp,
  buildQuoteWhatsAppMessage,
  buildSaleWhatsAppMessage,
  openWhatsAppDirect,
  useWhatsAppCloudReady,
} from './whatsappDirect';

export const keys = {
  clients: ['clients'] as const,
  interactions: (clientId?: string) => ['interactions', clientId ?? 'all'] as const,
  products: ['products'] as const,
  skus: ['skus'] as const,
  lots: ['lots'] as const,
  movements: ['movements'] as const,
  quotes: ['quotes'] as const,
  sales: ['sales'] as const,
  config: ['config'] as const,
  dashboard: (from: string, to: string) => ['dashboard', from, to] as const,
  alerts: ['alerts'] as const,
  communications: ['communications'] as const,
  templates: ['templates'] as const,
  catalogAudit: (entityId?: string) => ['catalogAudit', entityId ?? 'all'] as const,
};

export function usePermissions(role: Role) {
  return ROLE_PERMISSIONS[role];
}

export function useClients() {
  return useQuery({ queryKey: keys.clients, queryFn: () => repositories.clients.list() });
}

export function useClient(id: string | undefined) {
  return useQuery({
    queryKey: ['client', id],
    queryFn: () => repositories.clients.getById(id ?? ''),
    enabled: Boolean(id),
  });
}

export function useInteractions(clientId?: string) {
  return useQuery({
    queryKey: keys.interactions(clientId),
    queryFn: () => repositories.clients.listInteractions(clientId),
  });
}

export function useCatalog() {
  const products = useQuery({ queryKey: keys.products, queryFn: () => repositories.inventory.listProducts() });
  const skus = useQuery({ queryKey: keys.skus, queryFn: () => repositories.inventory.listSkus() });
  const lots = useQuery({ queryKey: keys.lots, queryFn: () => repositories.inventory.listLots() });
  const movements = useQuery({ queryKey: keys.movements, queryFn: () => repositories.inventory.listMovements() });
  return { products, skus, lots, movements, isLoading: products.isLoading || skus.isLoading || lots.isLoading || movements.isLoading };
}

export function useQuotes() {
  return useQuery({ queryKey: keys.quotes, queryFn: () => repositories.quotes.list() });
}

export function useSales() {
  return useQuery({ queryKey: keys.sales, queryFn: () => repositories.sales.list() });
}

export function useConfig() {
  return useQuery({
    queryKey: keys.config,
    queryFn: async () => (await repositories.config.get()) ?? defaultConfig(),
  });
}

export function useStockAlerts() {
  return useQuery({
    queryKey: keys.alerts,
    queryFn: async () => {
      const config = (await repositories.config.get()) ?? defaultConfig();
      return actions.getStockAlerts(config);
    },
  });
}

export function useInvalidateAll() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

export function useSaveClient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { input: Parameters<typeof actions.saveClient>[0]; role: Role }) =>
      actions.saveClient(vars.input, vars.role),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useAddInteraction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: actions.addInteraction,
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useRegisterInventoryMovement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: actions.registerInventoryMovement,
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useCatalogAudit(entityId?: string) {
  return useQuery({
    queryKey: keys.catalogAudit(entityId),
    queryFn: () => repositories.inventory.listCatalogAudit(entityId),
  });
}

export function useSaveCatalogProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { input: catalogActions.SaveCatalogProductInput; role: Role }) =>
      catalogActions.saveCatalogProduct(vars.input, vars.role),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useBulkCatalogAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { skuIds: string[]; changes: catalogActions.BulkCatalogChanges; role: Role }) =>
      catalogActions.bulkUpdateCatalog(vars),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useSetCatalogActive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { skuIds: string[]; active: boolean; role: Role }) =>
      catalogActions.setCatalogActive(vars),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useImportCatalog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: catalogActions.importCatalog,
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useImportInitialStock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: catalogActions.importInitialStock,
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useCreateQuote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: actions.createQuote,
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useUpdateQuoteStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: actions.updateQuoteStatus,
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useConvertQuoteToSale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: actions.convertQuoteToSale,
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useCancelSale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: actions.cancelSale,
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useSaveConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: actions.saveConfig,
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useResetDemoData() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: actions.resetDemoData,
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useCommunications() {
  return useQuery({
    queryKey: keys.communications,
    queryFn: () => repositories.communications.listLogs(),
  });
}

export function useTemplates() {
  return useQuery({
    queryKey: keys.templates,
    queryFn: () => repositories.communications.listTemplates(),
  });
}

export function useRegisterCommunication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      input: actions.CommunicationInput;
      user: string;
      role: Role;
    }) => actions.registerCommunication(vars.input, vars.user, vars.role),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useUpdateClientChannels() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: actions.updateClientChannels,
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useSendQuoteWhatsApp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: actions.sendQuoteByWhatsApp,
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useSendSaleWhatsApp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: actions.sendSaleByWhatsApp,
    onSuccess: () => qc.invalidateQueries(),
  });
}

export interface WhatsAppShareResult {
  mode: 'cloud' | 'deeplink';
  log: CommunicationLog;
}

export function useShareWhatsApp() {
  const qc = useQueryClient();
  const cloudReady = useWhatsAppCloudReady();
  const sendQuote = useSendQuoteWhatsApp();
  const sendSale = useSendSaleWhatsApp();
  const registerDeepLink = useMutation({
    mutationFn: actions.registerWhatsAppDeepLink,
    onSuccess: () => qc.invalidateQueries(),
  });

  const shareQuote = async (quote: Quote, client: Client, role: Role): Promise<WhatsAppShareResult> => {
    assertCanSendWhatsApp(client);
    if (cloudReady.data === true) {
      const log = await sendQuote.mutateAsync({ quoteId: quote.id, role });
      if (log.status === 'Fallido') throw new Error(log.error ?? 'No se pudo enviar por WhatsApp');
      return { mode: 'cloud', log };
    }
    const message = buildQuoteWhatsAppMessage(quote, client);
    const plan = openWhatsAppDirect(client.phone, message);
    const log = await registerDeepLink.mutateAsync({
      kind: 'quote',
      clientId: client.id,
      quoteId: quote.id,
      subject: `Cotización ${quote.number}`,
      message,
      recipient: client.phone,
      provider: plan.provider,
      role,
    });
    return { mode: 'deeplink', log };
  };

  const shareSale = async (sale: Sale, client: Client, role: Role): Promise<WhatsAppShareResult> => {
    assertCanSendWhatsApp(client);
    if (cloudReady.data === true) {
      const log = await sendSale.mutateAsync({ saleId: sale.id, role });
      if (log.status === 'Fallido') throw new Error(log.error ?? 'No se pudo enviar por WhatsApp');
      return { mode: 'cloud', log };
    }
    const message = buildSaleWhatsAppMessage(sale, client);
    const plan = openWhatsAppDirect(client.phone, message);
    const log = await registerDeepLink.mutateAsync({
      kind: 'sale',
      clientId: client.id,
      saleId: sale.id,
      subject: `Venta ${sale.number}`,
      message,
      recipient: client.phone,
      provider: plan.provider,
      role,
    });
    return { mode: 'deeplink', log };
  };

  return {
    shareQuote,
    shareSale,
    isPending: sendQuote.isPending || sendSale.isPending || registerDeepLink.isPending,
  };
}

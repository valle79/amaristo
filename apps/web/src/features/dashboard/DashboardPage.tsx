import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { calculateDashboardIndicators, centsToSoles, type Sale } from '@amaristo/domain';
import { useApp } from '@/app/providers/AppProvider';
import { useCatalog, useClients, useConfig, usePermissions, useQuotes, useSales, useStockAlerts } from '@/data/hooks';
import { PageSection } from '@/ui/PageSection';
import { Badge, Button, Metric, Panel, TableWrap, formatDate, formatSoles } from '@/ui/Kit';
import shared from '@/ui/Kit.module.css';

const COLORS = ['#2B072E', '#DAB14E', '#5A2A60', '#A3283F', '#4F6B3A', '#8C6D93'];

function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

function monthLabel(key: string): string {
  const [y, m] = key.split('-');
  const names = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  return `${names[Number(m) - 1]} ${y.slice(2)}`;
}

export function DashboardPage() {
  const { role } = useApp();
  const perms = usePermissions(role);
  const sales = useSales();
  const clients = useClients();
  const quotes = useQuotes();
  const config = useConfig();
  const catalog = useCatalog();
  const alerts = useStockAlerts();
  const navigate = useNavigate();
  const [months, setMonths] = useState(12);

  const now = useMemo(() => new Date(), []);
  const to = useMemo(() => new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString(), [now]);
  const from = useMemo(() => {
    const d = new Date(now);
    d.setDate(1);
    d.setMonth(d.getMonth() - (months - 1));
    return d.toISOString();
  }, [now, months]);
  const previousFrom = useMemo(() => {
    const d = new Date(from);
    d.setMonth(d.getMonth() - months);
    return d.toISOString();
  }, [from, months]);

  const allSales = sales.data ?? [];
  const skuDisplayById = useMemo(() => {
    const productNames = new Map((catalog.products.data ?? []).map((p) => [p.id, p.name]));
    return new Map((catalog.skus.data ?? []).map((s) => [s.id, {
      name: productNames.get(s.productId) ?? s.code,
      detail: [s.presentation, s.variant].filter(Boolean).join(' / '),
    }]));
  }, [catalog.skus.data, catalog.products.data]);
  const indicators = useMemo(() => calculateDashboardIndicators({
    sales: allSales,
    movements: catalog.movements.data ?? [],
    skus: catalog.skus.data ?? [],
    products: catalog.products.data ?? [],
    lots: catalog.lots.data ?? [],
    clients: clients.data ?? [],
    quotes: quotes.data ?? [],
    from,
    to,
    previousFrom,
    previousTo: from,
    expirySoonDays: config.data?.expirySoonDays ?? 30,
  }), [allSales, catalog.movements.data, catalog.skus.data, catalog.products.data, catalog.lots.data, clients.data, quotes.data, from, to, previousFrom, config.data]);

  const monthly = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of allSales) {
      if (s.status !== 'Confirmada' || s.soldAt < from || s.soldAt > to) continue;
      const key = monthKey(s.soldAt);
      map.set(key, (map.get(key) ?? 0) + centsToSoles(s.baseCents));
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, soles]) => ({
      month: monthLabel(key),
      ventas: Math.round(soles * 100) / 100,
    }));
  }, [allSales, from, to]);

  const delta = indicators.ventasNetasPreviousCents === 0
    ? '—'
    : `${(((indicators.ventasNetasCents - indicators.ventasNetasPreviousCents) / indicators.ventasNetasPreviousCents) * 100).toFixed(1)} % vs período anterior`;

  return (
    <PageSection
      title="Parte del día"
      subtitle="Indicadores calculados desde los registros reales del prototipo."
      actions={
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <label style={{ fontSize: '0.84rem' }}>Ventana:
            <select value={months} onChange={(e) => setMonths(Number(e.target.value))} style={{ marginLeft: 6, padding: '6px 8px' }}>
              <option value={3}>3 meses</option>
              <option value={6}>6 meses</option>
              <option value={12}>12 meses</option>
            </select>
          </label>
          {perms.changeSettings && <Button size="sm" variant="secondary" onClick={() => navigate('/configuracion')}>Configuración</Button>}
        </div>
      }
    >
      <div className={shared.metricsGrid} style={{ marginBottom: 18 }}>
        <Metric label="Ventas netas" value={formatSoles(indicators.ventasNetasCents)} detail={delta} tone="gold" />
        {perms.viewMargins && <Metric label="Margen bruto" value={formatSoles(indicators.margenBrutoCents)} detail={`${(indicators.margenBrutoRate * 100).toFixed(2)} % sobre base`} />}
        <Metric label="Ticket promedio" value={formatSoles(indicators.ticketPromedioCents)} />
        <Metric label="Valor de stock" value={formatSoles(indicators.stockValueCents)} tone="alert" />
        <Metric label="Agotados / bajo mínimo" value={`${indicators.agotados} / ${indicators.bajoMinimo}`} />
        <Metric label="Lotes por vencer" value={String(indicators.porVencer)} detail={`Próximos ${config.data?.expirySoonDays ?? 30} días`} tone="alert" />
        <Metric label="Clientes nuevos" value={String(indicators.clientesNuevos)} detail={`${indicators.clientesEnRiesgo} en riesgo · ${indicators.clientesInactivos} inactivos`} />
        <Metric label="Cotizaciones" value={`${indicators.cotizacionesEnviadas} enviadas`} detail={`${indicators.cotizacionesConvertidas} convertidas`} />
      </div>

      <div className={shared.split}>
        <div>
          <Panel title="Ventas netas por mes" subtitle="Base imponible sin IGV; julio y diciembre muestran pico estacional.">
            <div style={{ height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthly}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5DDE8" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `S/ ${v}`} />
                  <Tooltip formatter={(v) => `S/ ${Number(v).toFixed(2)}`} />
                  <Bar dataKey="ventas" name="Ventas netas" fill="#2B072E" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel title="Top productos" subtitle="Por ventas netas en el período seleccionado.">
            <TableWrap>
              <table>
                <thead><tr><th>Producto</th><th className={shared.num}>Unidades</th><th className={shared.num}>Ventas netas</th></tr></thead>
                <tbody>
                  {indicators.topProductos.map((p) => {
                    const display = skuDisplayById.get(p.skuId);
                    return (
                      <tr key={p.skuId}>
                        <td>
                          <strong>{display?.name ?? p.code}</strong>
                          <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                            {[display?.detail, p.code].filter(Boolean).join(' · ')}
                          </div>
                        </td>
                        <td className={shared.num}>{p.units}</td>
                        <td className={shared.num}>{formatSoles(p.solesCents)}</td>
                      </tr>
                    );
                  })}
                  {indicators.topProductos.length === 0 && <tr><td colSpan={3}>Sin datos en el período.</td></tr>}
                </tbody>
              </table>
            </TableWrap>
          </Panel>
        </div>

        <div>
          <Panel title="Ventas por categoría" subtitle="Distribución de la base imponible.">
            <div style={{ height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={indicators.categoriaVentas} dataKey="solesCents" nameKey="category" outerRadius={85}>
                    {indicators.categoriaVentas.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v) => formatSoles(Number(v))} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel title="Alertas prioritarias" actions={perms.registerEntriesAndMermas && <Button size="sm" variant="secondary" onClick={() => navigate('/inventario')}>Ver inventario</Button>}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {(alerts.data?.alerts ?? []).slice(0, 8).map((a, i) => {
                const display = skuDisplayById.get(a.skuId);
                return (
                  <div key={`${a.skuId}_${i}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: '0.82rem' }}>
                    <span>
                      <strong>{display?.name ?? a.code}</strong> · {a.type}
                      {display?.detail && <span style={{ color: 'var(--ink-muted)' }}> ({display.detail})</span>}
                    </span>
                    <Badge tone={a.type === 'Agotado' || a.type === 'Por vencer' ? 'red' : 'gold'}>{a.detail}</Badge>
                  </div>
                );
              })}
              {(alerts.data?.alerts ?? []).length === 0 && <p style={{ color: 'var(--ink-muted)', margin: 0 }}>Sin alertas activas.</p>}
            </div>
          </Panel>

          <Panel title="Accesos rápidos">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {perms.manageClientsAndQuote && <Button size="sm" onClick={() => navigate('/clientes')}>Clientes en riesgo</Button>}
              {perms.manageClientsAndQuote && <Button size="sm" variant="secondary" onClick={() => navigate('/cotizador')}>Cotizador</Button>}
              <Button size="sm" variant="secondary" onClick={() => navigate('/ventas')}>Ventas</Button>
            </div>
            <p style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', marginTop: 10 }}>Última venta registrada: {formatDate((sales.data ?? []).slice().sort((a: Sale, b: Sale) => b.soldAt.localeCompare(a.soldAt))[0]?.soldAt)}</p>
          </Panel>
        </div>
      </div>
    </PageSection>
  );
}

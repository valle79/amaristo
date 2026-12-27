import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useApp } from '@/app/providers/AppProvider';
import { useDashboardIndicators, usePermissions, useStockAlerts } from '@/data/hooks';
import { PageSection } from '@/ui/PageSection';
import { Badge, Button, ErrorBanner, Metric, Panel, TableWrap } from '@/ui/Kit';
import shared from '@/ui/Kit.module.css';
import { getChartTheme } from '@/ui/designTokens';
import { formatPercent, formatSolesOptional } from '@/utils/format';
import styles from './DashboardPage.module.css';

export function DashboardPage() {
  const { role } = useApp();
  const perms = usePermissions(role);
  const navigate = useNavigate();
  const [months, setMonths] = useState(3);
  const chart = useMemo(() => getChartTheme(), []);

  const range = useMemo(() => {
    const now = new Date();
    const to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
    const from = new Date(now.getFullYear(), now.getMonth() - months + 1, 1, 0, 0, 0);
    return { from: from.toISOString(), to: to.toISOString() };
  }, [months]);

  const indicatorsQ = useDashboardIndicators(range);
  const alertsQ = useStockAlerts(perms.manageInventory);
  const indicators = indicatorsQ.data;

  const delta = indicators && indicators.ventasNetasPreviousCents > 0
    ? `${(((indicators.ventasNetasCents - indicators.ventasNetasPreviousCents) / indicators.ventasNetasPreviousCents) * 100).toFixed(1)} % vs período anterior`
    : 'Sin período anterior comparable';

  return (
    <PageSection
      title="Parte del día"
      subtitle="Indicadores obtenidos del servidor según el rol y el período seleccionado."
      actions={
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <label className={styles.windowControl}>Ventana:
            <select className={styles.windowSelect} value={months} onChange={(e) => setMonths(Number(e.target.value))}>
              <option value={1}>Mes actual</option>
              <option value={3}>3 meses</option>
              <option value={6}>6 meses</option>
              <option value={12}>12 meses</option>
            </select>
          </label>
          {perms.changeSettings && <Button size="sm" variant="secondary" onClick={() => navigate('/configuracion')}>Configuración</Button>}
        </div>
      }
    >
      {indicatorsQ.isError && <ErrorBanner message="No se pudieron cargar los indicadores. Verifique la conexión con el servidor." />}
      {indicatorsQ.isLoading && <p className={styles.noAlerts}>Cargando indicadores…</p>}

      {indicators && (
        <>
          <div className={`${shared.metricsGrid} ${styles.kpiGrid}`}>
            <Metric label="Ventas netas" value={formatSolesOptional(indicators.ventasNetasCents)} detail={delta} tone="gold" />
            {perms.viewMargins && (
              <Metric
                label="Margen bruto"
                value={formatSolesOptional(indicators.margenBrutoCents)}
                detail={`${formatPercent(indicators.margenBrutoRate, 2)} sobre base`}
              />
            )}
            <Metric label="Ticket promedio" value={formatSolesOptional(indicators.ticketPromedioCents)} />
            {perms.viewCosts !== 'none' && (
              <>
                <Metric label="Valor de stock" value={formatSolesOptional(indicators.stockValueCents)} tone="alert" />
                <Metric label="Mermas" value={formatSolesOptional(indicators.mermasCents)} detail={formatPercent(indicators.mermasRate, 2)} />
              </>
            )}
            <Metric label="Agotados / bajo mínimo" value={`${indicators.agotados} / ${indicators.bajoMinimo}`} />
            <Metric label="Lotes por vencer" value={String(indicators.porVencer)} tone="alert" />
            <Metric label="Clientes nuevos" value={String(indicators.clientesNuevos)} detail={`${indicators.clientesEnRiesgo} en riesgo · ${indicators.clientesInactivos} inactivos`} />
            <Metric label="Cotizaciones" value={`${indicators.cotizacionesEnviadas} enviadas`} detail={`${indicators.cotizacionesConvertidas} convertidas`} />
          </div>

          <div className={shared.split}>
            <div>
              <Panel title="Ventas por categoría" subtitle="Distribución de la base imponible en el período.">
                <div className={styles.chartBoxPie}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={indicators.categoriaVentas}
                        dataKey="solesCents"
                        nameKey="category"
                        outerRadius={88}
                        paddingAngle={2}
                        stroke={chart.tooltipStyle.background}
                        strokeWidth={2}
                      >
                        {indicators.categoriaVentas.map((_, i) => <Cell key={i} fill={chart.colors[i % chart.colors.length]} />)}
                      </Pie>
                      <Tooltip formatter={(v) => formatSolesOptional(Number(v))} contentStyle={chart.tooltipStyle} labelStyle={chart.labelStyle} />
                      <Legend iconType="circle" iconSize={8} wrapperStyle={chart.legendStyle} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </Panel>

              <Panel title="Top productos" subtitle="Unidades y ventas netas calculadas por el servidor.">
                <TableWrap>
                  <table>
                    <thead><tr><th>Código / producto</th><th className={shared.num}>Unidades</th><th className={shared.num}>Ventas netas</th></tr></thead>
                    <tbody>
                      {indicators.topProductos.map((p) => (
                        <tr key={p.skuId}>
                          <td><strong>{p.code}</strong></td>
                          <td className={shared.num}>{p.units}</td>
                          <td className={shared.num}>{formatSolesOptional(p.solesCents)}</td>
                        </tr>
                      ))}
                      {indicators.topProductos.length === 0 && <tr><td colSpan={3}>Sin datos en el período.</td></tr>}
                    </tbody>
                  </table>
                </TableWrap>
              </Panel>
            </div>

            <div>
              {perms.viewCosts !== 'none' && indicators.mermasPorMotivo.length > 0 && (
                <Panel title="Mermas por motivo" subtitle="Detalle calculado por el servidor.">
                  <TableWrap>
                    <table>
                      <thead><tr><th>Motivo</th><th className={shared.num}>Unidades</th><th className={shared.num}>Costo</th></tr></thead>
                      <tbody>
                        {indicators.mermasPorMotivo.map((m) => (
                          <tr key={m.reason}>
                            <td>{m.reason}</td>
                            <td className={shared.num}>{m.units}</td>
                            <td className={shared.num}>{formatSolesOptional(m.solesCents)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </TableWrap>
                </Panel>
              )}

              {perms.manageInventory && (
                <Panel title="Alertas prioritarias" actions={<Button size="sm" variant="secondary" onClick={() => navigate('/inventario?tab=alertas')}>Ver inventario</Button>}>
                  <div className={styles.alertList}>
                    {(alertsQ.data?.alerts ?? []).slice(0, 8).map((a) => (
                      <div key={`${a.skuId}_${a.type}`} className={styles.alertRow}>
                        <span><strong>{a.code}</strong> · {a.type}</span>
                        <Badge tone={a.type === 'Agotado' || a.type === 'Por vencer' ? 'red' : 'gold'}>{a.detail}</Badge>
                      </div>
                    ))}
                    {(alertsQ.data?.alerts ?? []).length === 0 && <p className={styles.noAlerts}>Sin alertas activas.</p>}
                  </div>
                </Panel>
              )}

              <Panel title="Accesos rápidos">
                <div className={styles.quickActions}>
                  {perms.manageClientsAndQuote && <Button size="sm" onClick={() => navigate('/clientes?stage=En%20riesgo')}>Clientes en riesgo</Button>}
                  {perms.manageClientsAndQuote && <Button size="sm" variant="secondary" onClick={() => navigate('/cotizador')}>Cotizador</Button>}
                  {perms.manageClientsAndQuote && <Button size="sm" variant="secondary" onClick={() => navigate('/ventas')}>Ventas</Button>}
                  <Button size="sm" variant="secondary" onClick={() => navigate('/inventario')}>Inventario</Button>
                </div>
              </Panel>
            </div>
          </div>
        </>
      )}
    </PageSection>
  );
}

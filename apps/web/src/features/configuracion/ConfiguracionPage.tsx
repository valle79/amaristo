import { useEffect, useState } from 'react';
import type { ConfigRequest, ConfigResponse } from '@/types/api';
import { useConfig, useSaveConfig } from '@/data/hooks';
import { useToast } from '@/contexts/ToastContext';
import { toErrorMessage } from '@/services/api/api-error';
import { PageSection } from '@/ui/PageSection';
import { Button, ErrorBanner, Field, Panel, TableWrap } from '@/ui/Kit';
import shared from '@/ui/Kit.module.css';

function toRequest(config: ConfigResponse): ConfigRequest {
  return {
    igvRate: config.igvRate,
    volumeDiscountTiers: config.volumeDiscountTiers.map((t) => ({ ...t })),
    loyaltyLevels: config.loyaltyLevels.map((l) => ({ ...l })),
    manualDiscountMaxSeller: config.manualDiscountMaxSeller,
    lineMarginMin: config.lineMarginMin,
    quoteValidityDays: config.quoteValidityDays,
    expirySoonDays: config.expirySoonDays,
    noRotationDays: config.noRotationDays,
    replenishmentDays: config.replenishmentDays,
    safetyStockDays: config.safetyStockDays,
  };
}

export function ConfiguracionPage() {
  const configQ = useConfig();
  const save = useSaveConfig();
  const toast = useToast();
  const [draft, setDraft] = useState<ConfigRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (configQ.data && !draft) setDraft(toRequest(configQ.data));
  }, [configQ.data, draft]);

  const setNumber = (key: keyof ConfigRequest, value: number) => {
    setDraft((prev) => prev ? { ...prev, [key]: value } : prev);
  };

  const handleSave = async () => {
    if (!draft) return;
    setError(null);
    setFieldErrors({});
    try {
      await save.mutateAsync(draft);
      toast.success('Configuración guardada', 'Las reglas comerciales se actualizaron en el servidor.');
    } catch (caught) {
      setError(toErrorMessage(caught));
      if (caught && typeof caught === 'object' && 'fieldErrors' in caught) {
        setFieldErrors((caught as { fieldErrors?: Record<string, string> }).fieldErrors ?? {});
      }
    }
  };

  return (
    <PageSection title="Configuración" subtitle="Reglas comerciales vigentes en el servidor. Solo Administrador puede modificarlas.">
      {configQ.isError && <ErrorBanner message={toErrorMessage(configQ.error)} />}
      {configQ.isLoading && <p className={shared.empty}>Cargando configuración…</p>}
      {error && <ErrorBanner message={error} />}

      {draft && (
        <>
          <Panel title="Reglas de precios y descuentos">
            <div className={shared.formGrid}>
              <Field label="IGV" hint="0.18 = 18 %" error={fieldErrors.igvRate}>
                <input type="number" step="0.01" min="0" max="0.5" value={draft.igvRate} onChange={(e) => setNumber('igvRate', Number(e.target.value))} />
              </Field>
              <Field label="Descuento manual máximo del vendedor" hint="0.03 = 3 %" error={fieldErrors.manualDiscountMaxSeller}>
                <input type="number" step="0.01" min="0" max="1" value={draft.manualDiscountMaxSeller} onChange={(e) => setNumber('manualDiscountMaxSeller', Number(e.target.value))} />
              </Field>
              <Field label="Margen mínimo por línea" hint="0.08 = 8 %" error={fieldErrors.lineMarginMin}>
                <input type="number" step="0.01" min="0" max="1" value={draft.lineMarginMin} onChange={(e) => setNumber('lineMarginMin', Number(e.target.value))} />
              </Field>
              <Field label="Vigencia de cotización (días)" error={fieldErrors.quoteValidityDays}>
                <input type="number" step="1" min="1" max="90" value={draft.quoteValidityDays} onChange={(e) => setNumber('quoteValidityDays', Number(e.target.value))} />
              </Field>
            </div>
            <h4 style={{ margin: '16px 0 8px', color: 'var(--ciruela)' }}>Tramos por volumen</h4>
            <TableWrap>
              <table>
                <thead><tr><th>Desde (unidades)</th><th>Descuento</th></tr></thead>
                <tbody>
                  {draft.volumeDiscountTiers.map((t, i) => (
                    <tr key={i}>
                      <td><input type="number" min="1" value={t.minUnits} onChange={(e) => setDraft({ ...draft, volumeDiscountTiers: draft.volumeDiscountTiers.map((x, j) => j === i ? { ...x, minUnits: Math.max(1, Number(e.target.value)) } : x) })} style={{ width: 90, padding: 4 }} /></td>
                      <td><input type="number" step="0.01" min="0" max="1" value={t.rate} onChange={(e) => setDraft({ ...draft, volumeDiscountTiers: draft.volumeDiscountTiers.map((x, j) => j === i ? { ...x, rate: Number(e.target.value) } : x) })} style={{ width: 90, padding: 4 }} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          </Panel>

          <Panel title="Niveles de fidelidad">
            <TableWrap>
              <table>
                <thead><tr><th>Nivel</th><th>Compras netas desde (S/)</th><th>Descuento</th></tr></thead>
                <tbody>
                  {draft.loyaltyLevels.map((l, i) => (
                    <tr key={l.name}>
                      <td>{l.name}</td>
                      <td><input type="number" min="0" step="0.01" disabled={i === 0} value={l.minNetSoles} onChange={(e) => setDraft({ ...draft, loyaltyLevels: draft.loyaltyLevels.map((x, j) => j === i ? { ...x, minNetSoles: Math.max(0, Number(e.target.value)) } : x) })} style={{ width: 120, padding: 4 }} /></td>
                      <td><input type="number" step="0.01" min="0" max="1" value={l.discountRate} onChange={(e) => setDraft({ ...draft, loyaltyLevels: draft.loyaltyLevels.map((x, j) => j === i ? { ...x, discountRate: Number(e.target.value) } : x) })} style={{ width: 90, padding: 4 }} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          </Panel>

          <Panel title="Alertas de inventario">
            <div className={shared.formGrid}>
              <Field label="Días para aviso de vencimiento" error={fieldErrors.expirySoonDays}>
                <input type="number" min="1" value={draft.expirySoonDays} onChange={(e) => setNumber('expirySoonDays', Math.max(1, Number(e.target.value)))} />
              </Field>
              <Field label="Días sin rotación" error={fieldErrors.noRotationDays}>
                <input type="number" min="1" value={draft.noRotationDays} onChange={(e) => setNumber('noRotationDays', Math.max(1, Number(e.target.value)))} />
              </Field>
              <Field label="Días de reposición" error={fieldErrors.replenishmentDays}>
                <input type="number" min="1" value={draft.replenishmentDays} onChange={(e) => setNumber('replenishmentDays', Math.max(1, Number(e.target.value)))} />
              </Field>
              <Field label="Días de seguridad" error={fieldErrors.safetyStockDays}>
                <input type="number" min="0" value={draft.safetyStockDays} onChange={(e) => setNumber('safetyStockDays', Math.max(0, Number(e.target.value)))} />
              </Field>
            </div>
          </Panel>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button disabled={save.isPending} onClick={() => void handleSave()}>
              {save.isPending ? 'Guardando…' : 'Guardar configuración'}
            </Button>
          </div>
        </>
      )}
    </PageSection>
  );
}

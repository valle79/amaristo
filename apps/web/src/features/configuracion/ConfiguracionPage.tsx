import { useEffect, useState } from 'react';
import type { Config } from '@amaristo/domain';
import { useApp } from '@/app/providers/AppProvider';
import { useConfig, usePermissions, useResetDemoData, useSaveConfig } from '@/data/hooks';
import { PageSection } from '@/ui/PageSection';
import { Button, ErrorBanner, Field, Modal, Panel, SuccessBanner, TableWrap } from '@/ui/Kit';
import shared from '@/ui/Kit.module.css';

export function ConfiguracionPage() {
  const { role } = useApp();
  const perms = usePermissions(role);
  const configQuery = useConfig();
  const save = useSaveConfig();
  const reset = useResetDemoData();
  const [draft, setDraft] = useState<Config | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (configQuery.data && !draft) setDraft(configQuery.data);
  }, [configQuery.data, draft]);

  const setNumber = (key: keyof Config, value: number) => {
    setDraft((prev) => prev ? { ...prev, [key]: value } : prev);
  };

  return (
    <PageSection
      title="Configuración"
      subtitle="Reglas comerciales de la Fase 1. Solo Administrador puede modificarlas y restaurar los datos de demostración."
    >
      {feedback?.type === 'ok' && <SuccessBanner message={feedback.text} />}
      {feedback?.type === 'err' && <ErrorBanner message={feedback.text} />}
      {!perms.changeSettings && <ErrorBanner message="Tu rol no tiene permiso para modificar la configuración. Los valores se muestran solo para consulta." />}

      {draft && (
        <>
          <Panel title="Reglas de precios y descuentos">
            <div className={shared.formGrid}>
              <Field label="IGV" hint="0.18 = 18 %"><input type="number" step="0.01" min="0" max="1" disabled={!perms.changeSettings} value={draft.igvRate} onChange={(e) => setNumber('igvRate', Number(e.target.value))} /></Field>
              <Field label="Descuento manual máximo del vendedor" hint="0.03 = 3 %"><input type="number" step="0.01" min="0" max="1" disabled={!perms.changeSettings} value={draft.manualDiscountMaxSeller} onChange={(e) => setNumber('manualDiscountMaxSeller', Number(e.target.value))} /></Field>
              <Field label="Margen mínimo por línea" hint="0.08 = 8 %"><input type="number" step="0.01" min="0" max="1" disabled={!perms.changeSettings} value={draft.lineMarginMin} onChange={(e) => setNumber('lineMarginMin', Number(e.target.value))} /></Field>
              <Field label="Vigencia de cotización (días)"><input type="number" step="1" min="1" disabled={!perms.changeSettings} value={draft.quoteValidityDays} onChange={(e) => setNumber('quoteValidityDays', Math.max(1, Number(e.target.value)))} /></Field>
            </div>
            <h4 style={{ margin: '16px 0 8px', color: 'var(--ciruela)' }}>Tramos por volumen</h4>
            <TableWrap>
              <table>
                <thead><tr><th>Desde (unidades)</th><th>Descuento</th></tr></thead>
                <tbody>
                  {draft.volumeDiscountTiers.map((t, i) => (
                    <tr key={i}>
                      <td><input type="number" min="1" disabled={!perms.changeSettings} value={t.minUnits} onChange={(e) => setDraft({ ...draft, volumeDiscountTiers: draft.volumeDiscountTiers.map((x, j) => j === i ? { ...x, minUnits: Math.max(1, Number(e.target.value)) } : x) })} style={{ width: 90, padding: 4 }} /></td>
                      <td><input type="number" step="0.01" min="0" max="1" disabled={!perms.changeSettings} value={t.rate} onChange={(e) => setDraft({ ...draft, volumeDiscountTiers: draft.volumeDiscountTiers.map((x, j) => j === i ? { ...x, rate: Number(e.target.value) } : x) })} style={{ width: 90, padding: 4 }} /></td>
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
                      <td><input type="number" min="0" disabled={!perms.changeSettings || i === 0} value={l.minNetSoles} onChange={(e) => setDraft({ ...draft, loyaltyLevels: draft.loyaltyLevels.map((x, j) => j === i ? { ...x, minNetSoles: Math.max(0, Number(e.target.value)) } : x) })} style={{ width: 120, padding: 4 }} /></td>
                      <td><input type="number" step="0.01" min="0" max="1" disabled={!perms.changeSettings} value={l.discountRate} onChange={(e) => setDraft({ ...draft, loyaltyLevels: draft.loyaltyLevels.map((x, j) => j === i ? { ...x, discountRate: Number(e.target.value) } : x) })} style={{ width: 90, padding: 4 }} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          </Panel>

          <Panel title="Alertas de inventario">
            <div className={shared.formGrid}>
              <Field label="Días para aviso de vencimiento"><input type="number" min="1" disabled={!perms.changeSettings} value={draft.expirySoonDays} onChange={(e) => setNumber('expirySoonDays', Math.max(1, Number(e.target.value)))} /></Field>
              <Field label="Días sin rotación"><input type="number" min="1" disabled={!perms.changeSettings} value={draft.noRotationDays} onChange={(e) => setNumber('noRotationDays', Math.max(1, Number(e.target.value)))} /></Field>
              <Field label="Días de reposición"><input type="number" min="1" disabled={!perms.changeSettings} value={draft.replenishmentDays} onChange={(e) => setNumber('replenishmentDays', Math.max(1, Number(e.target.value)))} /></Field>
              <Field label="Días de seguridad"><input type="number" min="0" disabled={!perms.changeSettings} value={draft.safetyStockDays} onChange={(e) => setNumber('safetyStockDays', Math.max(0, Number(e.target.value)))} /></Field>
            </div>
          </Panel>

          <div style={{ display: 'flex', gap: 10, justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <Button variant="danger" disabled={!perms.changeSettings} onClick={() => setConfirmReset(true)}>Restaurar datos de demostración</Button>
            <Button disabled={!perms.changeSettings || save.isPending} onClick={async () => {
              setFeedback(null);
              try {
                await save.mutateAsync(draft);
                setFeedback({ type: 'ok', text: 'Configuración guardada.' });
              } catch (e) {
                setFeedback({ type: 'err', text: e instanceof Error ? e.message : 'No se pudo guardar' });
              }
            }}>Guardar configuración</Button>
          </div>
        </>
      )}

      {confirmReset && (
        <Modal title="Restaurar datos de demostración" onClose={() => setConfirmReset(false)}>
          <p>Se reemplazarán todos los clientes, cotizaciones, ventas y movimientos locales por el conjunto demo determinista. No hay backend ni copia de respaldo.</p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
            <Button variant="secondary" onClick={() => setConfirmReset(false)}>Cancelar</Button>
            <Button variant="danger" disabled={reset.isPending} onClick={async () => {
              try {
                await reset.mutateAsync();
                setDraft(null);
                setConfirmReset(false);
                setFeedback({ type: 'ok', text: 'Datos de demostración restaurados.' });
              } catch (e) {
                setFeedback({ type: 'err', text: e instanceof Error ? e.message : 'No se pudo restaurar' });
              }
            }}>Confirmar restauración</Button>
          </div>
        </Modal>
      )}
    </PageSection>
  );
}

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Product, Role, Sku } from '@amaristo/domain';
import { toErrorMessage } from '@/services/api/api-error';
import { catalogService } from '@/services/catalog.service';
import type { ProductRequest, SkuRequest } from '@/types/api';
import { Button, Modal } from '@/ui/Kit';
import styles from './Inventario.module.css';

interface VariantDraft {
  key: string;
  id?: string;
  code: string;
  variant: string;
  presentation: string;
  unitsPerPack: string;
  priceSoles: string;
  minStock: string;
  optimalStock: string;
  barcode: string;
  active: boolean;
  notes: string;
  enableInitialStock: boolean;
  initialQuantity: string;
  initialUnitCostSoles: string;
  initialLotCode: string;
  initialExpiresAt: string;
}

function emptyVariant(key: string): VariantDraft {
  return {
    key,
    code: '',
    variant: '',
    presentation: 'Unidad',
    unitsPerPack: '1',
    priceSoles: '0.00',
    minStock: '0',
    optimalStock: '0',
    barcode: '',
    active: true,
    notes: '',
    enableInitialStock: false,
    initialQuantity: '0',
    initialUnitCostSoles: '0.00',
    initialLotCode: '',
    initialExpiresAt: '',
  };
}

function variantFromSku(sku: Sku): VariantDraft {
  return {
    key: sku.id,
    id: sku.id,
    code: sku.code,
    variant: sku.variant,
    presentation: sku.presentation,
    unitsPerPack: String(sku.unitsPerPack),
    priceSoles: (sku.priceCents / 100).toFixed(2),
    minStock: String(sku.minStock),
    optimalStock: String(sku.optimalStock),
    barcode: sku.barcode ?? '',
    active: sku.active,
    notes: sku.notes ?? '',
    enableInitialStock: false,
    initialQuantity: '0',
    initialUnitCostSoles: (sku.averageCostCents / 100).toFixed(2),
    initialLotCode: '',
    initialExpiresAt: '',
  };
}

function nonNegativeInt(value: string, label: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) throw new Error(`${label} debe ser un número entero mayor o igual a cero.`);
  return parsed;
}

export function ProductFormModal({ product, skus, categories, brands, role: _role, onClose, onDone }: {
  product?: Product;
  skus: Sku[];
  categories: string[];
  brands: string[];
  role: Role;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(product?.name ?? '');
  const [category, setCategory] = useState(product?.category ?? '');
  const [brand, setBrand] = useState(product?.brand ?? '');
  const [barcode, setBarcode] = useState(product?.barcode ?? '');
  const [active, setActive] = useState(product?.active ?? true);
  const [variants, setVariants] = useState<VariantDraft[]>(
    product ? skus.map(variantFromSku) : [emptyVariant('new_1')],
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const updateVariant = (key: string, patch: Partial<VariantDraft>) => {
    setVariants((prev) => prev.map((v) => (v.key === key ? { ...v, ...patch } : v)));
  };

  const toSkuRequest = (v: VariantDraft, allowInitialStock: boolean): SkuRequest => {
    const presentation = v.presentation.trim();
    if (!presentation) throw new Error('La presentación es obligatoria en todas las variantes.');
    const unitsPerPack = Number(v.unitsPerPack);
    if (!Number.isInteger(unitsPerPack) || unitsPerPack < 1) {
      throw new Error('Unidades por empaque debe ser un entero mayor a cero.');
    }
    const priceSoles = Number(v.priceSoles);
    if (!Number.isFinite(priceSoles) || priceSoles < 0) {
      throw new Error('El precio de lista debe ser un número mayor o igual a cero.');
    }

    const request: SkuRequest = {
      presentation,
      variant: v.variant.trim() || undefined,
      unitsPerPack,
      priceCents: Math.round(priceSoles * 100),
      minStock: nonNegativeInt(v.minStock, 'El stock mínimo'),
      optimalStock: nonNegativeInt(v.optimalStock, 'El stock óptimo'),
      active: product ? v.active : true,
      barcode: v.barcode.trim() || undefined,
      notes: v.notes.trim() || undefined,
      code: v.code.trim() || undefined,
    };

    if (allowInitialStock && v.enableInitialStock) {
      const quantity = Number(v.initialQuantity);
      const unitCostSoles = Number(v.initialUnitCostSoles);
      if (!Number.isInteger(quantity) || quantity < 1) {
        throw new Error('La cantidad inicial debe ser un entero mayor a cero.');
      }
      if (!Number.isFinite(unitCostSoles) || unitCostSoles < 0) {
        throw new Error('El costo unitario debe ser un número mayor o igual a cero.');
      }
      request.initialStock = {
        quantity,
        unitCostCents: Math.round(unitCostSoles * 100),
        lotCode: v.initialLotCode.trim() || undefined,
        expiresAt: v.initialExpiresAt
          ? new Date(`${v.initialExpiresAt}T12:00:00`).toISOString()
          : undefined,
      };
    }
    return request;
  };

  const handleSubmit = async () => {
    setError('');
    setSaving(true);
    try {
      const nameValue = name.trim();
      const categoryValue = category.trim();
      const brandValue = brand.trim();
      if (!nameValue || !categoryValue || !brandValue) {
        throw new Error('Complete el nombre, la categoría y la marca del producto.');
      }
      const request: ProductRequest = {
        name: nameValue,
        category: categoryValue,
        brand: brandValue,
        barcode: barcode.trim() || undefined,
        active: product ? active : true,
      };

      if (product) {
        const updated = await catalogService.updateProduct(product.id, request);
        const keptIds = new Set(variants.map((v) => v.id).filter(Boolean));
        for (const v of variants) {
          const skuRequest = toSkuRequest(v, false);
          if (v.id) await catalogService.updateSku(v.id, skuRequest);
          else await catalogService.createSku(product.id, skuRequest);
        }
        for (const oldSku of skus) {
          if (!keptIds.has(oldSku.id)) await catalogService.updateSkuStatus(oldSku.id, { active: false });
        }
        await queryClient.invalidateQueries();
        onDone(`Producto «${updated.name}» actualizado correctamente.`);
      } else {
        const created = await catalogService.createProduct(request);
        for (const v of variants) {
          await catalogService.createSku(created.id, toSkuRequest(v, true));
        }
        await queryClient.invalidateQueries();
        onDone(
          `Producto «${created.name}» creado con ${variants.length} SKU. Use «Etiqueta» para descargar o imprimir los códigos de barras.`,
        );
      }
      onClose();
    } catch (e) {
      setError(toErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={product ? `Editar producto · ${product.name}` : 'Nuevo producto'}
      description="Complete los datos del producto y sus presentaciones. El stock se calcula desde el kardex."
      onClose={onClose}
      wide
    >
      <div className={styles.root}>
        {error && <div className={`${styles.notice} ${styles.noticeError}`} role="alert">{error}</div>}
        <div className={styles.formSections}>
          <div className={styles.formSection}>
            <h4 className={styles.formSectionTitle}>1 · Información general</h4>
            <div className={styles.formGrid}>
              <label className={styles.field} style={{ gridColumn: 'span 2' }}>
                Nombre del producto *
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Cerveza Pilsen" required />
              </label>
              <label className={styles.field}>
                Categoría *
                <input list="inv-categories" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Seleccione o escriba" required />
                <datalist id="inv-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
              </label>
              <label className={styles.field}>
                Marca *
                <input list="inv-brands" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Seleccione o escriba" required />
                <datalist id="inv-brands">{brands.map((b) => <option key={b} value={b} />)}</datalist>
              </label>
              <label className={styles.field}>
                Código de barras (opcional)
                <input value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="8-14 dígitos" inputMode="numeric" />
              </label>
              {product && (
                <label className={styles.columnOption} style={{ alignSelf: 'end' }}>
                  <input type="checkbox" className={styles.checkbox} checked={active} onChange={(e) => setActive(e.target.checked)} />
                  Producto activo
                </label>
              )}
            </div>
          </div>

          <div className={styles.formSection}>
            <div className={styles.panelHeader}>
              <h4 className={styles.formSectionTitle} style={{ margin: 0 }}>2 · Presentaciones y SKU</h4>
              <button type="button" className={styles.btnSecondary} onClick={() => setVariants((prev) => [...prev, emptyVariant(`new_${Date.now()}`)])}>
                + Agregar variante
              </button>
            </div>
            <p className={styles.fieldHint} style={{ marginBottom: 12 }}>
              Si deja el código SKU vacío, el sistema lo genera automáticamente. El código de barras es opcional (8–14 dígitos).
            </p>

            {variants.map((v, index) => (
              <div key={v.key} className={styles.variantCard}>
                <div className={styles.variantHeader}>
                  <span>Variante {index + 1}{v.code ? ` · ${v.code}` : ' · SKU automático'}</span>
                  {variants.length > 1 && (
                    <button type="button" className={styles.btnDanger} onClick={() => setVariants((prev) => prev.filter((x) => x.key !== v.key))}>
                      Quitar
                    </button>
                  )}
                </div>
                <div className={styles.formGrid}>
                  <label className={styles.field}>
                    Código SKU (opcional)
                    <input value={v.code} onChange={(e) => updateVariant(v.key, { code: e.target.value })} placeholder="Se genera automáticamente" />
                  </label>
                  <label className={styles.field}>
                    Código de barras (opcional)
                    <input value={v.barcode} onChange={(e) => updateVariant(v.key, { barcode: e.target.value })} inputMode="numeric" placeholder="8-14 dígitos" />
                  </label>
                  <label className={styles.field}>
                    Presentación *
                    <input value={v.presentation} onChange={(e) => updateVariant(v.key, { presentation: e.target.value })} required />
                  </label>
                  <label className={styles.field}>
                    Variante
                    <input value={v.variant} onChange={(e) => updateVariant(v.key, { variant: e.target.value })} placeholder="Ej. Six pack, 330 ml" />
                  </label>
                  <label className={styles.field}>
                    Unidades por empaque *
                    <input type="number" min="1" step="1" value={v.unitsPerPack} onChange={(e) => updateVariant(v.key, { unitsPerPack: e.target.value })} required />
                  </label>
                  <label className={styles.field}>
                    Precio lista (S/) *
                    <input type="number" min="0" step="0.01" value={v.priceSoles} onChange={(e) => updateVariant(v.key, { priceSoles: e.target.value })} required />
                  </label>
                  <label className={styles.field}>
                    Stock mínimo *
                    <input type="number" min="0" step="1" value={v.minStock} onChange={(e) => updateVariant(v.key, { minStock: e.target.value })} required />
                  </label>
                  <label className={styles.field}>
                    Stock óptimo
                    <input type="number" min="0" step="1" value={v.optimalStock} onChange={(e) => updateVariant(v.key, { optimalStock: e.target.value })} />
                  </label>
                  <label className={styles.field} style={{ gridColumn: 'span 2' }}>
                    Notas
                    <input value={v.notes} onChange={(e) => updateVariant(v.key, { notes: e.target.value })} placeholder="Opcional" />
                  </label>
                  {product && (
                    <label className={styles.columnOption} style={{ alignSelf: 'end' }}>
                      <input type="checkbox" className={styles.checkbox} checked={v.active} onChange={(e) => updateVariant(v.key, { active: e.target.checked })} />
                      SKU activo
                    </label>
                  )}
                </div>

                {!v.id && (
                  <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--inv-border)' }}>
                    <label className={styles.columnOption}>
                      <input
                        type="checkbox"
                        className={styles.checkbox}
                        checked={v.enableInitialStock}
                        onChange={(e) => updateVariant(v.key, { enableInitialStock: e.target.checked })}
                      />
                      Registrar existencia inicial (genera movimiento de apertura)
                    </label>
                    {v.enableInitialStock && (
                      <div className={styles.formGrid} style={{ marginTop: 10 }}>
                        <label className={styles.field}>
                          Cantidad inicial *
                          <input type="number" min="1" step="1" value={v.initialQuantity} onChange={(e) => updateVariant(v.key, { initialQuantity: e.target.value })} required />
                        </label>
                        <label className={styles.field}>
                          Costo unitario (S/) *
                          <input type="number" min="0" step="0.01" value={v.initialUnitCostSoles} onChange={(e) => updateVariant(v.key, { initialUnitCostSoles: e.target.value })} required />
                        </label>
                        <label className={styles.field}>
                          Código de lote
                          <input value={v.initialLotCode} onChange={(e) => updateVariant(v.key, { initialLotCode: e.target.value })} placeholder="L-APERTURA" />
                        </label>
                        <label className={styles.field}>
                          Vencimiento
                          <input type="date" value={v.initialExpiresAt} onChange={(e) => updateVariant(v.key, { initialExpiresAt: e.target.value })} />
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className={`${styles.notice} ${styles.noticeWarn}`}>
          Integridad del inventario: la existencia inicial genera un movimiento «Apertura de inventario» y su lote dentro de la misma transacción; el stock nunca se edita directamente.
        </div>

        <div className={styles.footerBar}>
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <button type="button" className={styles.btnPrimary} disabled={saving} onClick={() => void handleSubmit()}>
            {saving ? 'Guardando…' : product ? 'Guardar cambios' : 'Crear producto'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

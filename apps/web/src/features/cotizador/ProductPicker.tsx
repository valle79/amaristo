import { useMemo, useState, type KeyboardEvent } from 'react';
import { Search, X } from 'lucide-react';
import type { Sku } from '@amaristo/domain';
import { Badge, Button, EmptyState, formatSoles } from '@/ui/Kit';
import { Pagination, usePagination } from '@/ui/Pagination';
import styles from './ProductPicker.module.css';

export interface ProductPickerOption {
  sku: Sku;
  productName: string;
  brand: string;
  category: string;
  stock: number;
  minStock: number;
}

function stockBadge(stock: number, minStock: number) {
  if (stock <= 0) return <Badge tone="red">Agotado</Badge>;
  if (stock <= minStock) return <Badge tone="gold">Stock {stock} · bajo mín.</Badge>;
  return <Badge tone="green">Stock {stock}</Badge>;
}

export function ProductPicker({ options, selectedSkuIds, onAdd }: {
  options: ProductPickerOption[];
  selectedSkuIds: Set<string>;
  onAdd: (sku: Sku) => void;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Todas');
  const [activeIndex, setActiveIndex] = useState(-1);

  const categories = useMemo(
    () => [...new Set(options.map((o) => o.category))].sort((a, b) => a.localeCompare(b, 'es')),
    [options],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return options
      .filter((o) => category === 'Todas' || o.category === category)
      .filter((o) => !q || `${o.productName} ${o.brand} ${o.category} ${o.sku.code} ${o.sku.presentation} ${o.sku.variant}`.toLowerCase().includes(q))
      .sort((a, b) => {
        if (!q) return 0;
        const rank = (name: string) => name.toLowerCase().startsWith(q) ? 0 : name.toLowerCase().includes(q) ? 1 : 2;
        return rank(a.productName) - rank(b.productName);
      });
  }, [options, query, category]);

  const pagination = usePagination(filtered, 8);
  const items = pagination.pageItems;
  const focusedIndex = Math.min(activeIndex, items.length - 1);
  const enabledIndices = items.map((o, i) => o.stock > 0 ? i : -1).filter((i) => i >= 0);

  const resetActive = () => setActiveIndex(-1);
  const changeQuery = (value: string) => { setQuery(value); pagination.setPage(1); resetActive(); };
  const changeCategory = (value: string) => { setCategory(value); pagination.setPage(1); resetActive(); };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = enabledIndices.find((i) => i > focusedIndex) ?? -1;
      setActiveIndex(next);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = [...enabledIndices].reverse().find((i) => i < focusedIndex) ?? (focusedIndex < 0 ? enabledIndices[enabledIndices.length - 1] ?? -1 : -1);
      setActiveIndex(prev);
    } else if (e.key === 'Enter' && focusedIndex >= 0 && items[focusedIndex]?.stock > 0) {
      e.preventDefault();
      onAdd(items[focusedIndex].sku);
    } else if (e.key === 'Escape') {
      changeQuery('');
    }
  };

  return (
    <div className={styles.picker}>
      <div className={styles.labelRow}>
        <label htmlFor="product-picker-search" className={styles.label}>Agregar producto</label>
        <span className={styles.hint}>Filtra por categoría o escribe el nombre, marca o código · stock en tiempo real</span>
      </div>
      <div className={styles.searchRow}>
        <div className={styles.searchBox}>
          <Search size={16} className={styles.searchIcon} aria-hidden="true" />
          <input
            id="product-picker-search"
            role="combobox"
            aria-expanded="true"
            aria-controls="product-picker-list"
            aria-autocomplete="list"
            aria-activedescendant={focusedIndex >= 0 ? `product-option-${focusedIndex}` : undefined}
            value={query}
            onChange={(e) => changeQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Ej. Agua sin gas, PISCO o código SKU…"
          />
          {query && (
            <button type="button" className={styles.clearBtn} onClick={() => changeQuery('')} aria-label="Limpiar búsqueda">
              <X size={15} />
            </button>
          )}
        </div>
        <span className={styles.resultCount}>{filtered.length} producto(s)</span>
      </div>

      <div className={styles.chips} role="group" aria-label="Filtrar por categoría">
        <button type="button" className={`${styles.chip} ${category === 'Todas' ? styles.chipActive : ''}`} onClick={() => changeCategory('Todas')}>Todas</button>
        {categories.map((c) => (
          <button key={c} type="button" className={`${styles.chip} ${category === c ? styles.chipActive : ''}`} onClick={() => changeCategory(c)}>{c}</button>
        ))}
      </div>

      <div id="product-picker-list" className={styles.options} role="listbox" aria-label="Productos disponibles">
        {items.map((o, i) => {
          const inQuote = selectedSkuIds.has(o.sku.id);
          const unavailable = o.stock <= 0;
          return (
            <div
              key={o.sku.id}
              id={`product-option-${i}`}
              role="option"
              aria-selected={!unavailable && focusedIndex === i}
              aria-disabled={unavailable}
              title={unavailable ? 'Sin stock disponible' : undefined}
              className={`${styles.option} ${!unavailable && focusedIndex === i ? styles.optionActive : ''} ${unavailable ? styles.optionDisabled : ''}`}
              onMouseEnter={() => { if (!unavailable) setActiveIndex(i); }}
              onClick={() => { if (!unavailable) onAdd(o.sku); }}
            >
              <div className={styles.optionInfo}>
                <div className={styles.optionTitle}>
                  <strong>{o.productName}</strong>
                  {inQuote && <span className={styles.inQuote}>En cotización</span>}
                </div>
                <div className={styles.optionMeta}>
                  {o.brand} · {o.sku.presentation} / {o.sku.variant} · <span className={styles.code}>{o.sku.code}</span>
                </div>
              </div>
              <div className={styles.optionActions}>
                {stockBadge(o.stock, o.minStock)}
                <span className={styles.price}>{formatSoles(o.sku.priceCents)}</span>
                <Button type="button" size="sm" variant={inQuote ? 'ghost' : 'secondary'} disabled={unavailable} onClick={(e) => { e.stopPropagation(); onAdd(o.sku); }}>
                  {inQuote ? '+ 1' : 'Agregar'}
                </Button>
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && <EmptyState>No hay productos para esos filtros.</EmptyState>}
      </div>
      <Pagination state={pagination} compact />
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Button } from './Kit';
import type { PageResponse } from '@/types/api';
import styles from './Kit.module.css';

export const DEFAULT_PAGE_SIZE = 25;
export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

export interface PaginationState<T> {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  from: number;
  to: number;
  pageItems: T[];
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
}

export function usePagination<T>(items: T[], initialPageSize = DEFAULT_PAGE_SIZE): PaginationState<T> {
  const [page, setPageState] = useState(1);
  const [pageSize, setPageSizeState] = useState(initialPageSize);
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);

  useEffect(() => {
    if (page !== currentPage) setPageState(currentPage);
  }, [page, currentPage]);

  const from = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const to = Math.min(currentPage * pageSize, totalItems);

  return {
    page: currentPage,
    pageSize,
    totalItems,
    totalPages,
    from,
    to,
    pageItems: items.slice(from - 1, to),
    setPage: (next) => setPageState(Math.min(Math.max(1, next), totalPages)),
    setPageSize: (size) => {
      setPageSizeState(size);
      setPageState(1);
    },
  };
}

export function useServerPagination<T>(
  response: PageResponse<T> | undefined,
  page: number,
  setPage: (page: number) => void,
  setPageSize: (size: number) => void,
): PaginationState<T> {
  const items = response?.content ?? [];
  const totalItems = Number(response?.totalElements ?? 0);
  const pageSize = response?.size ?? DEFAULT_PAGE_SIZE;
  const totalPages = Math.max(1, Number(response?.totalPages ?? 1));
  return {
    page: Math.min(Math.max(1, page), totalPages),
    pageSize,
    totalItems,
    totalPages,
    from: totalItems === 0 ? 0 : (Math.min(Math.max(1, page), totalPages) - 1) * pageSize + 1,
    to: Math.min(Math.min(Math.max(1, page), totalPages) * pageSize, totalItems),
    pageItems: items,
    setPage,
    setPageSize,
  };
}

export function Pagination<T>({ state, compact = false }: { state: PaginationState<T>; compact?: boolean }) {
  const { page, pageSize, totalItems, totalPages, from, to, setPage, setPageSize } = state;
  if (totalItems === 0) return null;
  return (
    <nav className={`${styles.pagination} ${compact ? styles.paginationCompact : ''}`} aria-label="Paginación">
      <span>
        Mostrando <strong>{from}–{to}</strong> de <strong>{totalItems}</strong>
      </span>
      <div className={styles.paginationControls}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          Filas por página
          <select
            className={styles.paginationSelect}
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            aria-label="Filas por página"
          >
            {PAGE_SIZE_OPTIONS.map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
        <span className={styles.paginationInfo}>{page} / {totalPages}</span>
        <Button type="button" size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</Button>
        <Button type="button" size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Siguiente</Button>
      </div>
    </nav>
  );
}

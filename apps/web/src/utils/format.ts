export function formatSolesOptional(cents?: number | null): string {
  if (cents === undefined || cents === null) return '—';
  return `S/ ${(cents / 100).toFixed(2)}`;
}

export function formatPercent(rate?: number | null, digits = 1): string {
  if (rate === undefined || rate === null) return '—';
  return `${(rate * 100).toFixed(digits)}%`;
}

export function formatNumber(value?: number | null): string {
  if (value === undefined || value === null) return '—';
  return value.toLocaleString('es-PE');
}

export function isoToLocalInput(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function localInputToIso(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

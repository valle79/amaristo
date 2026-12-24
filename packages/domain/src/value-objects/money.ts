export type Cents = number;

export function solesToCents(soles: number): Cents {
  return Math.round((soles + Number.EPSILON) * 100);
}

export function centsToSoles(cents: Cents): number {
  return cents / 100;
}

export function roundHalfUp(value: number): Cents {
  return Math.floor(value + 0.5 + Number.EPSILON);
}

export function applyRate(cents: Cents, rate: number): Cents {
  return roundHalfUp(cents * rate);
}

export function formatSoles(cents: Cents): string {
  return `S/ ${new Intl.NumberFormat('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(centsToSoles(cents))}`;
}

export function formatPercent(rate: number): string {
  return `${(rate * 100).toFixed(2)} %`;
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

const numberFormatter = new Intl.NumberFormat("en-US");
const compactFormatter = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 2,
});
const percentFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const dateFormatter = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

export function formatInteger(value: number): string {
  return numberFormatter.format(value);
}

export function formatEgp(value: number): string {
  return `${formatInteger(value)} EGP`;
}

export function formatCompact(value: number): string {
  return compactFormatter.format(value);
}

export function formatCompactEgp(value: number): string {
  return `${formatCompact(value)} EGP`;
}

export function formatPercent(value: number): string {
  return `${percentFormatter.format(value)}%`;
}

export function formatAxisCurrency(value: number): string {
  return `${compactFormatter.format(value)} EGP`;
}

export function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dateFormatter.format(date);
}

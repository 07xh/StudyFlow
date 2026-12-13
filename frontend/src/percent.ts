/** Shared percentage normalization and truncation helpers.
 *  Always floor to 0.1% so an incomplete value (e.g. 99.96%) never rounds up to 100%.
 */
export function normalizePercent(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
}

/** Floor a raw ratio (current / total) to 0.1% without rounding an unfinished ratio up to 100%. */
export function ratioPercent(current: number, total: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(total) || total <= 0) return null;
  if (current <= 0) return 0;
  if (current >= total) return 100;
  return Math.min(99.9, Math.floor((current / total) * 1000) / 10);
}

/** Format a valid 0..100 percentage using downward 0.1% truncation. */
export function formatPercent(value: number | null | undefined, fallback = "—"): string {
  const normalized = normalizePercent(value);
  if (normalized === null) return fallback;
  if (normalized === 100) return "100%";
  if (normalized > 0 && normalized < 0.1) return "<0.1%";
  return (Math.floor(normalized * 10) / 10).toFixed(1) + "%";
}

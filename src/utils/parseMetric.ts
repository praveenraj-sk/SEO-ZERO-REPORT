/**
 * Converts human-readable metrics ("1.2K", "5M", "1,200") into numbers.
 */
export function parseMetric(value: string | number | null | undefined): number {
  if (typeof value === 'number') return value;
  if (!value || value === 'n/a' || value === '-') return 0;

  let str = String(value).toUpperCase().replace(/,/g, '').replace(/\s/g, '');

  let multiplier = 1;
  if (str.includes('K')) {
    multiplier = 1000;
    str = str.replace('K', '');
  } else if (str.includes('M')) {
    multiplier = 1000000;
    str = str.replace('M', '');
  }

  const num = parseFloat(str);
  return isNaN(num) ? 0 : num * multiplier;
}

/**
 * Format number for display: 1200 → "1.2k", 1500000 → "1.5M".
 */
export function formatNumber(value: number): string {
  if (value >= 1000000) {
    return `${(value / 1000000).toFixed(1)}M`;
  } else if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}k`;
  }
  return String(Math.floor(value));
}

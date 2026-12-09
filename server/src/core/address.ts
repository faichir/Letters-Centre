import { standardiseRegion } from './regions.js';
import type { AddressLayout, Recipient, Settings } from './types.js';

const EMPTY = /^(n\/?a|none|nil|null|-+|not provided|not available|unknown)?$/i;

/** Trims, collapses spaces, and turns "N/A"-style filler into an empty string. */
export function cleanCell(v: unknown): string {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim();
  return EMPTY.test(s) ? '' : s;
}

/** Accepts "125" or "P.O. Box 125" and returns just "125". */
export function cleanPoBox(v: unknown): string {
  return cleanCell(v).replace(/^p\.?\s*o\.?\s*box\.?\s*/i, '').trim();
}

export interface ResolvedAddress { poBox: string; town: string; townSource: 'sheet' | 'mapping' | 'none' }

/** Town priority: town column -> configured region-of-residence mapping -> none (flag for manual fix). */
export function resolveAddress(
  r: Pick<Recipient, 'town' | 'residenceRegion'> & { poBox: string },
  settings: Settings,
): ResolvedAddress {
  if (r.town) return { poBox: r.poBox, town: r.town, townSource: 'sheet' };
  if (r.residenceRegion) {
    const key = standardiseRegion(r.residenceRegion);
    for (const [k, v] of Object.entries(settings.regionTownMap)) {
      if (standardiseRegion(k) === key && v.trim()) return { poBox: r.poBox, town: v.trim(), townSource: 'mapping' };
    }
  }
  return { poBox: r.poBox, town: '', townSource: 'none' };
}

/** Uppercase address lines (after the name). Never contains placeholders; empty only if nothing is known. */
export function addressLines(a: ResolvedAddress, layout: AddressLayout): string[] {
  const clean = (s: string) => s.toUpperCase().replace(/[\s.,;]+$/, ''); // never double the punctuation
  const parts = [a.poBox ? `P.O. BOX ${a.poBox}` : '', a.town].map(clean).filter(Boolean);
  if (!parts.length) return [];
  // Two lines:  P.O. BOX 4273-40103,  /  KATITO.      One line:  P.O. BOX 4273-40103,KATITO.
  if (layout === 'one-line') return [`${parts.join(',')}.`];
  return parts.map((p, i) => p + (i < parts.length - 1 ? ',' : '.'));
}

import type { RecipientView } from './types';

/** Every word typed must appear somewhere in the name, P.O. Box, town or regions (any case). Empty search matches all. */
export function matchesText(text: string, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = text.toLowerCase();
  return words.every((w) => hay.includes(w));
}

export function matches(r: RecipientView, query: string): boolean {
  return matchesText([r.fullName, r.poBox, r.town, r.residenceRegion, r.country ?? '', r.city ?? '', ...r.appointedRegions, ...r.regions].join(' '), query);
}

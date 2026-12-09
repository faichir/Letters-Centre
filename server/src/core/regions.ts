/**
 * "kabarnet MAIN ALTAR" -> "Kabarnet Region" (each word capitalised). A name with no "Main Altar"/"Region" gets " Region" added.
 * Only the "Main Altar" designation is replaced; the geographic name is never altered.
 */
export function standardiseRegion(raw: string): string {
  const name = raw
    .trim()
    .replace(/\bmain\s+altar\b/gi, 'Region')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/(^|[\s\-/(])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
  // "Region" must always be there: "Kabarnet" and "Kabarnet Main Altar" both become "Kabarnet Region".
  return name && !/\bregion$/i.test(name) ? `${name} Region` : name;
}

/** A cell may hold several regions separated by ";", "|" or new lines. Commas are NOT separators. */
export function splitRegions(cell: string): string[] {
  return cell.split(/[;|\r\n]+/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/** Standardised, de-duplicated, order preserved. */
export function standardiseAll(regions: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of regions) {
    const s = standardiseRegion(r);
    if (s && !seen.has(s)) { seen.add(s); out.push(s); }
  }
  return out;
}

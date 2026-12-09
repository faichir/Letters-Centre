import { resolveAddress } from './address.js';
import { standardiseAll } from './regions.js';
import type { Issue, Recipient, Settings } from './types.js';

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Recomputes `issues` for every recipient. Errors block generation; warnings don't. */
export function validateAll(list: Recipient[], settings: Settings): void {
  const firstByKey = new Map<string, Recipient>();
  const byName = new Map<string, Recipient[]>();

  for (const r of list) {
    const issues: Issue[] = [];
    const regions = standardiseAll(r.appointedRegions);
    const addr = resolveAddress(r, settings);

    if (!r.fullName.trim()) issues.push({ code: 'missing_name', severity: 'error', message: 'Full name is missing.' });
    if (!regions.length) issues.push({ code: 'missing_regions', severity: 'error', message: 'No appointed region. Regions are never guessed.' });
    if (regions.includes('Region')) issues.push({ code: 'bad_region', severity: 'error', message: 'A region has no geographic name (only "Main Altar").' });
    if (!addr.poBox && !addr.town)
      issues.push({ code: 'missing_address', severity: 'error', message: 'No P.O. Box and no town (and no mapping for the region of residence).' });
    else if (!addr.town) issues.push({ code: 'missing_town', severity: 'warning', message: 'P.O. Box given but no town.' });

    if (r.fullName.trim() && regions.length) {
      const key = `${norm(r.fullName)}|${[...regions].sort().join('+')}`;
      const first = firstByKey.get(key);
      if (first) issues.push({ code: 'duplicate', severity: 'error', message: `Duplicate of row ${first.sourceRow}.` });
      else firstByKey.set(key, r);
      const n = norm(r.fullName);
      byName.set(n, [...(byName.get(n) ?? []), r]);
    }
    r.issues = issues;
  }

  for (const group of byName.values()) {
    const distinct = new Set(group.map((r) => standardiseAll(r.appointedRegions).sort().join('+')));
    if (group.length > 1 && distinct.size > 1)
      for (const r of group)
        r.issues.push({
          code: 'same_name',
          severity: 'warning',
          message: `Same name appears on rows ${group.map((g) => g.sourceRow).join(', ')} with different regions. Check they are different people.`,
        });
  }
}

export const hasErrors = (r: Recipient) => r.issues.some((i) => i.severity === 'error');

/** Invitation letters need a name and a country. Nothing is guessed. Same name + country (+ city) twice is a duplicate. */
export function validateInvites(list: Recipient[]): void {
  const first = new Map<string, Recipient>();
  const byName = new Map<string, Recipient[]>();
  for (const r of list) {
    const issues: Issue[] = [];
    const country = (r.country ?? '').trim();
    if (!r.fullName.trim()) issues.push({ code: 'missing_name', severity: 'error', message: 'Full name is missing.' });
    if (!country) issues.push({ code: 'missing_country', severity: 'error', message: 'Country is missing. Countries are never guessed.' });
    if (r.fullName.trim() && country) {
      const key = `${norm(r.fullName)}|${norm(country)}|${norm(r.city ?? '')}`;
      const f = first.get(key);
      if (f) issues.push({ code: 'duplicate', severity: 'error', message: `Duplicate of row ${f.sourceRow}.` });
      else first.set(key, r);
      const n = norm(r.fullName);
      byName.set(n, [...(byName.get(n) ?? []), r]);
    }
    r.issues = issues;
  }
  for (const group of byName.values()) {
    const places = new Set(group.map((r) => `${norm(r.country ?? '')}|${norm(r.city ?? '')}`));
    if (group.length > 1 && places.size > 1)
      for (const r of group)
        r.issues.push({
          code: 'same_name',
          severity: 'warning',
          message: `Same name appears on rows ${group.map((g) => g.sourceRow).join(', ')} with different countries. Check they are different people.`,
        });
  }
}

/** Name-only lists (reservation letters): a name is required; the same name twice is a duplicate. */
export function validateNames(list: Recipient[]): void {
  const first = new Map<string, Recipient>();
  for (const r of list) {
    const issues: Issue[] = [];
    if (!r.fullName.trim()) issues.push({ code: 'missing_name', severity: 'error', message: 'Name is missing.' });
    else {
      const key = norm(r.fullName);
      const f = first.get(key);
      if (f) issues.push({ code: 'duplicate', severity: 'error', message: `Duplicate of row ${f.sourceRow}.` });
      else first.set(key, r);
    }
    r.issues = issues;
  }
}

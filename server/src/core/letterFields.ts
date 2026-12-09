import { createHash } from 'node:crypto';
import { addressLines, resolveAddress } from './address.js';
import type { LetterFields } from './letterXml.js';
import { standardiseAll } from './regions.js';
import type { Recipient, Settings } from './types.js';

export function toFields(r: Recipient, s: Settings): LetterFields {
  return {
    nameLine: r.fullName.trim().toUpperCase(),
    addressLines: addressLines(resolveAddress(r, s), s.addressLayout),
    regions: standardiseAll(r.appointedRegions),
  };
}

/** Changes whenever anything that appears in the letter (or the template) changes. */
export function fingerprint(f: unknown, templateHash: string): string {
  return createHash('sha1').update(JSON.stringify(f)).update(templateHash).digest('hex');
}

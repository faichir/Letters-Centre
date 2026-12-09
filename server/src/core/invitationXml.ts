import { TemplateError } from './errors.js';
import { hasText, P, R, rewriteParagraph, spans, type Detection, type Span } from './letterXml.js';

/**
 * Invitation letter: the address block above "Praise THE LORD JESUS," is three lines:
 *   ARCHBISHOP ANTONIO MUTIMULO,          <- name        (replaced)
 *   C/O REPENTANCE & HOLINESS,            <- fixed line  (kept exactly)
 *   MAPUTO, MOZAMBIQUE.                   <- city, country (replaced)
 * Found by structure, so the template may hold any sample guest. Everything else is copied untouched.
 */
export interface InvitationFields {
  /** Already uppercase, without the trailing comma (the template's own comma is kept). */
  nameLine: string;
  /** Already uppercase and ending with a full stop, e.g. "MAPUTO, MOZAMBIQUE." or "MOZAMBIQUE." */
  placeLine: string;
}

interface Located { name: Span; fixed: Span; place: Span }

function locate(xml: string): Located {
  const paras = spans(P, xml);
  const greeting = paras.findIndex((p) => /^\s*Praise\b/i.test(p.text));
  if (greeting < 0) throw new TemplateError('Could not find the greeting line ("Praise THE LORD JESUS,") that follows the address block.');
  let i = greeting - 1;
  while (i >= 0 && paras[i].text.trim() === '') i--;
  const group: Span[] = [];
  while (i >= 0 && paras[i].text.trim() !== '') group.unshift(paras[i--]);
  if (group.length !== 3)
    throw new TemplateError(
      `Expected 3 address lines (name, "C/O ...", city and country) above the greeting, found ${group.length}: ` +
        group.map((g) => JSON.stringify(g.text)).join(', '),
    );
  return { name: group[0], fixed: group[1], place: group[2] };
}

export function detectInvitation(xml: string): Detection {
  const L = locate(xml);
  return { nameText: L.name.text.trim(), addressText: [L.fixed.text.trim(), L.place.text.trim()], regionText: '' };
}

/** Name paragraph: new name in bold, keeping the template's trailing comma wherever it lives (same run or its own run). */
function renameKeepingPunctuation(p: string, text: string): string {
  const runs = spans(R, p).filter((r) => hasText(r.xml));
  const separate = runs.length > 1 && /^[\s,.;:]*$/.test(runs[runs.length - 1].text);
  const tail = separate ? '' : (runs.map((r) => r.text).join('').match(/[,.;:]+\s*$/)?.[0].trim() ?? '');
  return rewriteParagraph(p, text + tail, true);
}

export function applyInvitation(xml: string, f: InvitationFields): string {
  if (!f.nameLine.trim() || !f.placeLine.trim()) throw new Error('An invitation needs a name and a country.');
  const L = locate(xml);
  const edits = [
    { start: L.name.start, end: L.name.end, text: renameKeepingPunctuation(L.name.xml, f.nameLine) },
    { start: L.place.start, end: L.place.end, text: rewriteParagraph(L.place.xml, f.placeLine, false) },
  ];
  let out = xml;
  for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

const tidyName = (s: string) => s.trim().toUpperCase().replace(/[\s,;]+$/, '');
const tidyPlace = (s: string) => s.trim().toUpperCase().replace(/[\s.,;]+$/, '');

/** "Archbishop Antonio Mutimulo", city "Maputo", country "Mozambique" -> ARCHBISHOP ANTONIO MUTIMULO / MAPUTO, MOZAMBIQUE. (no city: MOZAMBIQUE.) */
export function invitationFields(r: { fullName: string; country?: string; city?: string }): InvitationFields {
  const country = tidyPlace(r.country ?? '');
  const city = tidyPlace(r.city ?? '');
  return { nameLine: tidyName(r.fullName), placeLine: country ? `${[city, country].filter(Boolean).join(', ')}.` : '' };
}

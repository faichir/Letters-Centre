import { TemplateError } from './errors.js';
import { hasText, P, R, setRunText, spans, type Detection, type Span } from './letterXml.js';

/**
 * Reservation letter: one line changes, "NAME: JULIER BRUCHWITZ". The bold label "NAME:" is kept and only the
 * name after it is replaced, in the same formatting the template's name has. Dates, rates, room details, the
 * confirmation number and every other word are copied untouched.
 */
export interface ReservationFields {
  /** Already uppercase, as in the template. */
  nameLine: string;
}

const LABEL = /^\s*NAME\s*:\s*/i;

interface Located { label: Span; values: Span[]; combined: boolean }

function locate(xml: string): Located {
  const para = spans(P, xml).find((p) => /^\s*NAME\s*:/i.test(p.text));
  if (!para) throw new TemplateError('Could not find the "NAME: ..." line in the letter.');
  const runs = spans(R, para.xml, para.start).filter((r) => hasText(r.xml));
  const li = runs.findIndex((r) => LABEL.test(r.text));
  if (li < 0) throw new TemplateError('Could not find the "NAME:" label.');
  const label = runs[li];
  if (label.text.replace(LABEL, '').trim()) return { label, values: [label], combined: true }; // "NAME: JULIER" in one run
  const values = runs.slice(li + 1);
  if (!values.length) throw new TemplateError('There is no name after "NAME:" in the template to replace.');
  return { label, values, combined: false };
}

export function detectReservation(xml: string): Detection {
  const L = locate(xml);
  const name = L.combined ? L.label.text.replace(LABEL, '') : L.values.map((r) => r.text).join('');
  return { nameText: name.trim(), addressText: [], regionText: '' };
}

export function applyReservation(xml: string, f: ReservationFields): string {
  if (!f.nameLine.trim()) throw new Error('A reservation letter needs a name.');
  const L = locate(xml);
  const edits: { start: number; end: number; text: string }[] = [];
  if (L.combined) {
    const lead = L.label.text.match(LABEL)![0];
    edits.push({ start: L.label.start, end: L.label.end, text: setRunText(L.label.xml, lead + f.nameLine) });
  } else {
    const space = /\s$/.test(L.label.text) ? '' : ' ';
    L.values.forEach((r, k) => edits.push({ start: r.start, end: r.end, text: k === 0 ? setRunText(r.xml, space + f.nameLine) : '' }));
  }
  let out = xml;
  for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

/** "Senior Archbishop Julia Bruchwitz" -> SENIOR ARCHBISHOP JULIA BRUCHWITZ */
export function reservationFields(r: { fullName: string }): ReservationFields {
  return { nameLine: r.fullName.trim().toUpperCase().replace(/[\s,.;]+$/, '') };
}

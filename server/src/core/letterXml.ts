import { TemplateError } from './errors.js';

/**
 * Edits word/document.xml as TEXT so every byte outside the three variable spots
 * (letterhead, images, header/footer references, numbering, signatures) stays untouched.
 *
 * The three spots are found by STRUCTURE, not by sample names, so the template can
 * contain any sample recipient:
 *   1. the 3 address paragraphs directly above the "Praise THE LORD..." greeting
 *      (name, "P.O BOX.", town)
 *   2. the runs between "...in charge of " and " under the following terms..."
 */
export interface LetterFields {
  /** Already uppercase. */
  nameLine: string;
  /** 1-2 lines, already uppercase. */
  addressLines: string[];
  /** Already standardised (each word capitalised, "Region"). */
  regions: string[];
}
export interface Detection { nameText: string; addressText: string[]; regionText: string }

// Patterns (as strings so every use gets a fresh RegExp). (?<!/) rejects self-closing tags.
export const P = '<w:p(?:\\s[^>]*?)?(?<!/)>[\\s\\S]*?</w:p>';
export const R = '<w:r(?:\\s[^>]*?)?(?<!/)>[\\s\\S]*?</w:r>';
const T = '<w:t(?:\\s[^>]*?)?(?<!/)>([\\s\\S]*?)</w:t>';

const decode = (s: string) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const encode = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const textOf = (xml: string) => [...xml.matchAll(new RegExp(T, 'g'))].map((m) => decode(m[1])).join('');
export const hasText = (runXml: string) => /<w:t[\s>]/.test(runXml);

export interface Span { start: number; end: number; xml: string; text: string }
export function spans(pattern: string, xml: string, offset = 0): Span[] {
  return [...xml.matchAll(new RegExp(pattern, 'g'))].map((m) => {
    const start = offset + (m.index ?? 0);
    return { start, end: start + m[0].length, xml: m[0], text: textOf(m[0]) };
  });
}

const BOLD_TAGS = /<w:b(?:\s[^>]*?)?\/>|<w:bCs(?:\s[^>]*?)?\/>/g;
const stripBold = (run: string) => run.replace(BOLD_TAGS, '');

/** Real run-level bold (never Word's "All Caps" style), inserted in schema order. */
function ensureBold(run: string): string {
  if (/<w:b\/>/.test(run)) return run; // already bold: leave the template's formatting exactly as is
  const clean = stripBold(run);
  const add = '<w:b/><w:bCs/>';
  if (/<w:rPr>/.test(clean)) {
    if (/<w:rFonts[^>]*\/>/.test(clean)) return clean.replace(/(<w:rFonts[^>]*\/>)/, `$1${add}`);
    if (/<w:rStyle[^>]*\/>/.test(clean)) return clean.replace(/(<w:rStyle[^>]*\/>)/, `$1${add}`);
    return clean.replace('<w:rPr>', `<w:rPr>${add}`);
  }
  return clean.replace(/^(<w:r(?:\s[^>]*?)?>)/, `$1<w:rPr>${add}</w:rPr>`);
}

export function setRunText(run: string, text: string): string {
  let n = 0;
  return run.replace(new RegExp(T, 'g'), () => (n++ === 0 ? `<w:t xml:space="preserve">${encode(text)}</w:t>` : ''));
}

/** Puts `text` in the paragraph's first text run (bold) and drops its other text runs. */
export function rewriteParagraph(p: string, text: string, keepPunctuationSuffix: boolean): string {
  const runs = spans(R, p).filter((r) => hasText(r.xml));
  if (!runs.length) throw new TemplateError('An address paragraph in the template has no text to replace.');
  const last = runs[runs.length - 1];
  const keepLast = keepPunctuationSuffix && runs.length > 1 && /^[\s,.;:]*$/.test(last.text);
  const body = keepLast ? runs.slice(0, -1) : runs;
  let out = p;
  for (const r of [...body].reverse()) {
    const repl = r === body[0] ? ensureBold(setRunText(r.xml, text)) : '';
    out = out.slice(0, r.start) + repl + out.slice(r.end);
  }
  return out;
}

interface Located { name: Span; address: Span[]; regionRuns: Span[] }

function locate(xml: string): Located {
  const paras = spans(P, xml);

  const greeting = paras.findIndex((p) => /^\s*Praise\b/i.test(p.text));
  if (greeting < 0)
    throw new TemplateError('Could not find the greeting line ("Praise THE LORD JESUS,") that follows the address block.');
  let i = greeting - 1;
  while (i >= 0 && paras[i].text.trim() === '') i--;
  const group: Span[] = [];
  while (i >= 0 && paras[i].text.trim() !== '') group.unshift(paras[i--]);
  if (group.length !== 3 || !/^P\.?\s*O\.?\s*BOX/i.test(group[1].text.trim()))
    throw new TemplateError(
      `Expected 3 address lines (name, "P.O BOX.", town) above the greeting, found ${group.length}: ` +
        group.map((g) => JSON.stringify(g.text)).join(', '),
    );

  const rp = paras.find((p) => /in charge of/i.test(p.text) && /under the following/i.test(p.text));
  if (!rp) throw new TemplateError('Could not find the sentence "...in charge of <region> under the following terms and conditions".');
  const runs = spans(R, rp.xml, rp.start);
  const a = runs.findIndex((r) => /in charge of\s*$/i.test(r.text));
  if (a < 0) throw new TemplateError('The text before the region must end with "in charge of ".');
  const b = runs.findIndex((r, k) => k > a && /^\s*under the following/i.test(r.text));
  if (b < 0 || b === a + 1) throw new TemplateError('Could not find the region text between "in charge of" and "under the following".');
  return { name: group[0], address: [group[1], group[2]], regionRuns: runs.slice(a + 1, b) };
}

/** Reports what the app found in the template (shown in Step 1). Throws TemplateError if it can't. */
export function detect(xml: string): Detection {
  const L = locate(xml);
  return {
    nameText: L.name.text.trim(),
    addressText: L.address.map((p) => p.text.trim()),
    regionText: L.regionRuns.map((r) => r.text).join('').trim(),
  };
}

export function applyFields(xml: string, f: LetterFields): string {
  if (!f.regions.length) throw new Error('At least one appointed region is required.');
  if (f.addressLines.length < 1 || f.addressLines.length > 2) throw new Error('The address needs one or two lines.');
  const L = locate(xml);
  const edits: { start: number; end: number; text: string }[] = [];

  edits.push({ start: L.name.start, end: L.name.end, text: rewriteParagraph(L.name.xml, f.nameLine, true) });
  L.address.forEach((p, k) =>
    edits.push({ start: p.start, end: p.end, text: k < f.addressLines.length ? rewriteParagraph(p.xml, f.addressLines[k], false) : '' }),
  );

  const tpl = L.regionRuns.find((r) => hasText(r.xml));
  if (!tpl) throw new TemplateError('The region text in the template has no text run to copy formatting from.');
  const boldRun = (t: string) => ensureBold(setRunText(tpl.xml, t));
  const plainRun = (t: string) => setRunText(stripBold(tpl.xml), t);
  const regionXml = f.regions
    .map((r, k) => (k === 0 ? '' : plainRun(k === f.regions.length - 1 ? ' and ' : ', ')) + boldRun(r))
    .join('');
  edits.push({ start: L.regionRuns[0].start, end: L.regionRuns[L.regionRuns.length - 1].end, text: regionXml });

  let out = xml;
  for (const e of edits.sort((x, y) => y.start - x.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

/**
 * Layout tweaks applied ONLY to the copy of a letter that LibreOffice turns into a PDF. The Word file is never touched.
 * LibreOffice draws two things in the letterhead differently from Word, which made "OFFICE OF THE SENIOR ARCHBISHOP"
 * wrap onto a second line or get struck through by the rainbow bar:
 *  1. Text wrapping around the contact box. In Word the box sits in the top margin, so nothing ever wraps around it.
 *  2. The rainbow bar is positioned "relative to line". For an anchor on the first line of a paragraph that is the same
 *     place as "relative to paragraph" (same offset), which LibreOffice reads correctly.
 */
export function forLibreOffice(xml: string): string {
  return xml
    .replace(/<wp:wrapThrough[\s\S]*?<\/wp:wrapThrough>/g, '<wp:wrapNone/>')
    .replace(/<wp:positionV relativeFrom="line">/g, '<wp:positionV relativeFrom="paragraph">');
}

/**
 * The recipient's name from a finished letter: the first address line above the "Praise THE LORD..." greeting.
 * Lenient on purpose (any number of address lines), so it also works on letters made earlier or by hand.
 */
export function readRecipientName(xml: string): string | null {
  const paras = spans(P, xml);
  const greeting = paras.findIndex((p) => /^\s*Praise\b/i.test(p.text));
  if (greeting < 0) {
    // reservation letters have no greeting: the name follows a "NAME:" label
    const named = paras.map((p) => p.text.match(/^\s*NAME\s*:\s*(.+)$/i)?.[1]?.trim()).find(Boolean);
    return named || null;
  }
  let i = greeting - 1;
  while (i >= 0 && paras[i].text.trim() === '') i--;
  let first: Span | undefined;
  while (i >= 0 && paras[i].text.trim() !== '') first = paras[i--];
  return first?.text.replace(/[\s,.;]+$/, '').trim() || null;
}

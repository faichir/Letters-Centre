import PizZip from 'pizzip';
import { TemplateError } from './core/errors.js';
import type { Engine } from './core/engines.js';
import { forLibreOffice, readRecipientName, type Detection } from './core/letterXml.js';

const NOT_DOCX = 'This is not a valid Word (.docx) file.';

function open(buf: Buffer): PizZip {
  try {
    return new PizZip(buf);
  } catch {
    throw new TemplateError(NOT_DOCX);
  }
}

function documentXml(zip: PizZip): string {
  const f = zip.file('word/document.xml');
  if (!f) throw new TemplateError(NOT_DOCX);
  return f.asText();
}

/** Step 1: checks the template and reports what will be replaced. */
export function inspectTemplate(buf: Buffer, engine: Engine): Detection {
  return engine.inspect(documentXml(open(buf)));
}

/** Only word/document.xml is rewritten; every other part of the .docx is carried over as is. */
export function renderLetter(templateBuf: Buffer, engine: Engine, fields: unknown): Buffer {
  const zip = open(templateBuf);
  zip.file('word/document.xml', engine.apply(documentXml(zip), fields));
  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

/** The copy of a finished letter that is handed to LibreOffice for the PDF (see forLibreOffice). Falls back to the original. */
export function libreOfficeCopy(letter: Buffer): Buffer {
  try {
    const zip = open(letter);
    zip.file('word/document.xml', forLibreOffice(documentXml(zip)));
    return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
  } catch {
    return letter;
  }
}

export function isDocx(buf: Buffer): boolean {
  try {
    documentXml(open(buf));
    return true;
  } catch {
    return false;
  }
}

/** Recipient name printed on an already-made Word letter, or null if it can't be read. */
export function recipientNameOf(docx: Buffer): string | null {
  try {
    return readRecipientName(documentXml(open(docx)));
  } catch {
    return null;
  }
}

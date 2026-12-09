import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { UserError } from './core/errors.js';
import { labelFromFileName } from './core/fileName.js';
import { fingerprint } from './core/letterFields.js';
import type { LetterRecord, Recipient, UploadedLetter } from './core/types.js';
import { hasErrors } from './core/validate.js';
import { isDocx, recipientNameOf, renderLetter } from './docxFile.js';
import { mergePdfs, pdfPageCount } from './print.js';
import type { Project } from './project.js';
import { docxToPdf, docxToPdfBatch } from './soffice.js';

// Every function takes the Project (letter type) it works on: appointment or invitation.

/** Bump when the PDF layout fix changes: older PDFs are then treated as missing and rebuilt (Word files are kept). */
const PDF_VERSION = 2;

/** What the UI sees for one recipient: the record, the exact address/regions that will print, and letter status. */
export function view(p: Project, r: Recipient) {
  const { state } = p.store;
  const d = p.engine.describe(r, state.settings);
  const fields = p.engine.fields(r, state.settings);
  const rec: LetterRecord | undefined = state.letters[r.id];
  const stale = rec?.status === 'generated' && rec.fingerprint !== fingerprint(fields, state.templateHash);
  return {
    ...r,
    address: d.address,
    regions: d.regions,
    letter: rec ? { ...rec, pdf: Boolean(rec.pdf && rec.pdfVersion === PDF_VERSION), status: stale ? ('outdated' as const) : rec.status } : null,
  };
}

export function uploadView(p: Project, u: UploadedLetter) {
  const { hash: _hash, ...rest } = u;
  return { ...rest, pdf: u.pdf && fs.existsSync(p.store.uploadPdfPath(u.id)) };
}

export const overview = (p: Project) => ({
  kind: p.kind,
  uploads: p.store.state.uploads.map((u) => uploadView(p, u)),
  template: p.store.state.templateName && p.store.state.detection ? { name: p.store.state.templateName, detection: p.store.state.detection } : null,
  recipients: p.store.state.recipients.map((r) => view(p, r)),
  settings: p.store.state.settings,
});

export interface Summary { total: number; generated: number; skipped: number; attention: number; failed: number; pdfFailed: number }

/**
 * Makes the Word letter AND a PDF copy for each recipient. Letters that are already up to date are skipped
 * (so nothing is created twice) but get their PDF if it is missing. PDFs are converted in one batch.
 */
export async function generateMany(p: Project, list: Recipient[], force: boolean): Promise<Summary> {
  const { state, letterPath, pdfPath, readTemplate } = p.store;
  if (!state.templateName) throw new UserError('Upload the letter template first (Step 1).');
  const sum: Summary = { total: list.length, generated: 0, skipped: 0, attention: 0, failed: 0, pdfFailed: 0 };
  const needPdf: { id: string; docx: Buffer }[] = [];
  const now = new Date().toISOString();

  for (const r of list) {
    if (hasErrors(r)) {
      sum.attention++;
      continue;
    }
    const fields = p.engine.fields(r, state.settings);
    const fp = fingerprint(fields, state.templateHash);
    const existing: LetterRecord | undefined = state.letters[r.id];
    const wordIsCurrent = existing?.status === 'generated' && existing.fingerprint === fp && fs.existsSync(letterPath(r.id));
    try {
      if (!force && wordIsCurrent) {
        sum.skipped++;
        if (existing?.pdf && existing.pdfVersion === PDF_VERSION && fs.existsSync(pdfPath(r.id))) continue;
        needPdf.push({ id: r.id, docx: fs.readFileSync(letterPath(r.id)) }); // only the PDF is missing
        continue;
      }
      const taken = new Set(
        Object.values(state.letters)
          .filter((l) => l.recipientId !== r.id && l.status === 'generated')
          .map((l) => l.fileName.toLowerCase()),
      );
      const docx = renderLetter(readTemplate(), p.engine, fields);
      fs.writeFileSync(letterPath(r.id), docx);
      fs.rmSync(pdfPath(r.id), { force: true }); // never keep a PDF that no longer matches the Word file
      state.letters[r.id] = { recipientId: r.id, fileName: p.engine.fileName(r, taken), status: 'generated', generatedAt: now, fingerprint: fp, pdf: false };
      needPdf.push({ id: r.id, docx });
      sum.generated++;
    } catch (e) {
      state.letters[r.id] = { recipientId: r.id, fileName: '', status: 'failed', error: (e as Error).message, generatedAt: now, fingerprint: fp, pdf: false };
      sum.failed++;
    }
  }

  if (needPdf.length) {
    let pdfs: (Buffer | null)[] = [];
    let reason = '';
    try {
      pdfs = await docxToPdfBatch(needPdf.map((j) => j.docx));
    } catch (e) {
      reason = (e as Error).message;
    }
    needPdf.forEach((j, i) => {
      const rec = state.letters[j.id];
      const pdf = pdfs[i];
      if (pdf) {
        fs.writeFileSync(pdfPath(j.id), pdf);
        rec.pdf = true;
        rec.pdfVersion = PDF_VERSION;
        delete rec.pdfError;
      } else {
        rec.pdf = false;
        rec.pdfError = reason || 'The PDF could not be created for this letter.';
        sum.pdfFailed++;
      }
    });
  }
  return sum;
}

const pdfCache = new Map<string, Buffer>();
export async function previewPdf(p: Project, r: Recipient): Promise<Buffer> {
  const { state, readTemplate } = p.store;
  if (!state.templateName) throw new UserError('Upload the letter template first (Step 1).');
  if (hasErrors(r))
    throw new UserError(`Fix this record before previewing: ${r.issues.filter((i) => i.severity === 'error').map((i) => i.message).join(' ')}`);
  const fields = p.engine.fields(r, state.settings);
  const key = fingerprint(fields, state.templateHash);
  let pdf = pdfCache.get(key);
  if (!pdf) {
    pdf = await docxToPdf(renderLetter(readTemplate(), p.engine, fields));
    pdfCache.set(key, pdf);
    if (pdfCache.size > 60) pdfCache.delete(pdfCache.keys().next().value as string);
  }
  return pdf;
}

export const MAX_PRINT = 50;

/** The printable PDF for a generated letter or an uploaded one, or null if it is missing / not up to date. */
function printablePdf(p: Project, id: string): string | null {
  const { state, pdfPath, uploadPdfPath } = p.store;
  const r = state.recipients.find((x) => x.id === id);
  if (r) {
    const l = view(p, r).letter;
    return l?.status === 'generated' && l.pdf && fs.existsSync(pdfPath(id)) ? pdfPath(id) : null;
  }
  const u = state.uploads.find((x) => x.id === id);
  return u?.pdf && fs.existsSync(uploadPdfPath(id)) ? uploadPdfPath(id) : null;
}

/** One merged PDF of the selected letters (generated and/or uploaded), in the order given. */
export async function buildPrint(p: Project, ids: string[], duplex: boolean) {
  if (!ids.length) throw new UserError('Select at least one letter to print.');
  if (ids.length > MAX_PRINT) throw new UserError(`Select up to ${MAX_PRINT} letters per print batch.`);
  const files: Buffer[] = [];
  let skipped = 0;
  for (const id of ids) {
    const file = printablePdf(p, id);
    if (!file) {
      skipped++; // missing, outdated or without a PDF: never printed by accident
      continue;
    }
    files.push(fs.readFileSync(file));
  }
  if (!files.length) throw new UserError('None of the selected letters has a PDF to print yet.');
  const { pdf, pages } = await mergePdfs(files, duplex);
  return { pdf, pages, included: files.length, skipped };
}

// ---- Uploaded (already finished) letters ----
export interface UploadResult { added: number; duplicates: number; rejected: { file: string; reason: string }[] }
const CONVERT_CHUNK = 20; // Windows limits command-line length, so convert in small groups

async function convertUploads(p: Project, items: { u: UploadedLetter; docx: Buffer }[]) {
  for (let i = 0; i < items.length; i += CONVERT_CHUNK) {
    const chunk = items.slice(i, i + CONVERT_CHUNK);
    let pdfs: (Buffer | null)[] = [];
    let reason = '';
    try {
      pdfs = await docxToPdfBatch(chunk.map((c) => c.docx));
    } catch (e) {
      reason = (e as Error).message;
    }
    chunk.forEach((c, k) => {
      const pdf = pdfs[k];
      if (pdf) {
        fs.writeFileSync(p.store.uploadPdfPath(c.u.id), pdf);
        c.u.pdf = true;
        delete c.u.pdfError;
      } else {
        c.u.pdf = false;
        c.u.pdfError = reason || 'The PDF could not be created for this file.';
      }
    });
  }
}

/** Stores uploaded .docx/.pdf letters; Word files are converted to PDF so everything can be previewed and printed together. */
export async function addUploads(p: Project, files: { name: string; buffer: Buffer }[]): Promise<UploadResult> {
  const { state, uploadWordPath, uploadPdfPath } = p.store;
  const result: UploadResult = { added: 0, duplicates: 0, rejected: [] };
  const fresh: { u: UploadedLetter; docx: Buffer }[] = [];
  const pdfOnly: UploadedLetter[] = [];
  const now = new Date().toISOString();

  for (const f of files) {
    const hash = createHash('sha1').update(f.buffer).digest('hex');
    if (state.uploads.some((u) => u.hash === hash) || [...fresh.map((x) => x.u), ...pdfOnly].some((u) => u.hash === hash)) {
      result.duplicates++;
      continue;
    }
    try {
      const ext = path.extname(f.name).toLowerCase();
      const base = { id: randomUUID(), fileName: f.name, hash, uploadedAt: now };
      if (ext === '.docx') {
        if (!isDocx(f.buffer)) throw new Error('not a valid Word (.docx) file');
        const u: UploadedLetter = { ...base, name: recipientNameOf(f.buffer) ?? labelFromFileName(f.name), kind: 'docx', pdf: false };
        fs.writeFileSync(uploadWordPath(u.id), f.buffer);
        fresh.push({ u, docx: f.buffer });
      } else if (ext === '.pdf') {
        await pdfPageCount(f.buffer);
        const u: UploadedLetter = { ...base, name: labelFromFileName(f.name), kind: 'pdf', pdf: true };
        fs.writeFileSync(uploadPdfPath(u.id), f.buffer);
        pdfOnly.push(u);
      } else {
        throw new Error('only .docx and .pdf files can be uploaded');
      }
    } catch (e) {
      result.rejected.push({ file: f.name, reason: (e as Error).message });
    }
  }
  await convertUploads(p, fresh);
  state.uploads.push(...fresh.map((x) => x.u), ...pdfOnly);
  result.added = fresh.length + pdfOnly.length;
  return result;
}

/** Retry the PDF for uploaded Word files that don't have one (e.g. LibreOffice was not installed at the time). */
export async function convertMissingUploads(p: Project) {
  const { state, uploadWordPath, uploadPdfPath } = p.store;
  const items = state.uploads
    .filter((u) => u.kind === 'docx' && !(u.pdf && fs.existsSync(uploadPdfPath(u.id))) && fs.existsSync(uploadWordPath(u.id)))
    .map((u) => ({ u, docx: fs.readFileSync(uploadWordPath(u.id)) }));
  await convertUploads(p, items);
}

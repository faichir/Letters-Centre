import fs from 'node:fs';
import JSZip from 'jszip';
import multer from 'multer';
import { Router, type ErrorRequestHandler, type Request, type RequestHandler, type Response } from 'express';
import { cleanCell, cleanPoBox } from './core/address.js';
import { UserError } from './core/errors.js';
import { splitRegions } from './core/regions.js';
import type { Recipient, Settings } from './core/types.js';
import { inspectTemplate } from './docxFile.js';
import type { Project } from './project.js';
import { addUploads, buildPrint, convertMissingUploads, generateMany, overview, previewPdf, view } from './service.js';
import { ConverterMissing } from './soffice.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });
const uploadMany = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 50 } });
// browsers send file names as UTF-8 but multer reads them as latin1
const fixName = (n: string) => Buffer.from(n, 'latin1').toString('utf8');

const h =
  (fn: (req: Request, res: Response) => unknown): RequestHandler =>
  (req, res, next) => {
    Promise.resolve()
      .then(() => fn(req, res))
      .catch(next);
  };
function need<T>(v: T | undefined | null, msg: string): T {
  if (v === undefined || v === null) throw new UserError(msg);
  return v;
}

/** All the endpoints for one letter type. Mounted at /api/appointment and /api/invitation. */
export function createRouter(p: Project): Router {
  const router = Router();
  const { state, save, letterPath, pdfPath, setTemplate, removeLetter, clearLetters, uploadWordPath, uploadPdfPath, removeUpload, clearUploads } = p.store;
  const find = (id: string) => state.recipients.find((r) => r.id === id);
  const revalidate = () => {
    p.engine.validate(state.recipients, state.settings);
    save();
  };

  router.get('/state', h((_q, res) => res.json(overview(p))));

  // ---- Step 1: template ----
  router.post('/template', upload.single('file'), h((req, res) => {
    const file = need(req.file, 'Choose a Word (.docx) file.');
    if (!/\.docx$/i.test(file.originalname)) throw new UserError('The template must be a Word .docx file.');
    setTemplate(file.buffer, fixName(file.originalname), inspectTemplate(file.buffer, p.engine));
    res.json(overview(p));
  }));

  // ---- Step 2: spreadsheet ----
  router.get('/sample-spreadsheet', h(async (_q, res) => {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${p.engine.sampleFile}"`);
    res.send(await p.engine.sample());
  }));

  router.post('/recipients/import', upload.single('file'), h(async (req, res) => {
    const file = need(req.file, 'Choose an .xlsx or .csv file.');
    state.recipients = await p.engine.parse(file.buffer, fixName(file.originalname));
    clearLetters();
    revalidate();
    res.json(overview(p));
  }));

  // ---- Step 3: review & correct ----
  router.put('/recipients/:id', h((req, res) => {
    const r: Recipient = need(find(req.params.id), 'Record not found.');
    const b = req.body as Record<string, unknown>;
    if (typeof b.fullName === 'string') r.fullName = cleanCell(b.fullName);
    if (typeof b.poBox === 'string') r.poBox = cleanPoBox(b.poBox);
    if (typeof b.town === 'string') r.town = cleanCell(b.town);
    if (typeof b.residenceRegion === 'string') r.residenceRegion = cleanCell(b.residenceRegion);
    if (typeof b.appointedRegions === 'string') r.appointedRegions = splitRegions(b.appointedRegions);
    if (typeof b.country === 'string') r.country = cleanCell(b.country);
    if (typeof b.city === 'string') r.city = cleanCell(b.city);
    revalidate();
    res.json(overview(p));
  }));

  router.delete('/recipients/:id', h((req, res) => {
    const id = req.params.id;
    state.recipients = state.recipients.filter((r) => r.id !== id);
    removeLetter(id);
    revalidate();
    res.json(overview(p));
  }));

  router.post('/recipients/remove-duplicates', h((_q, res) => {
    const dupes = state.recipients.filter((r) => r.issues.some((i) => i.code === 'duplicate'));
    for (const r of dupes) removeLetter(r.id);
    state.recipients = state.recipients.filter((r) => !dupes.includes(r));
    revalidate();
    res.json({ removed: dupes.length, ...overview(p) });
  }));

  router.put('/settings', h((req, res) => {
    const b = req.body as Partial<Settings>;
    if (b.regionTownMap && typeof b.regionTownMap === 'object')
      state.settings.regionTownMap = Object.fromEntries(
        Object.entries(b.regionTownMap)
          .map(([k, v]) => [k.trim(), String(v).trim()] as const)
          .filter(([k, v]) => k && v),
      );
    if (b.addressLayout === 'one-line' || b.addressLayout === 'two-line') state.settings.addressLayout = b.addressLayout;
    revalidate();
    res.json(overview(p));
  }));

  // ---- Step 4: preview (DOCX -> PDF through LibreOffice) ----
  router.get('/recipients/:id/preview.pdf', h(async (req, res) => {
    const pdf = await previewPdf(p, need(find(req.params.id), 'Record not found.'));
    res.type('application/pdf').send(pdf);
  }));

  // ---- Step 5: generate & download (Word + PDF) ----
  router.post('/generate', h(async (req, res) => {
    const { ids, force } = req.body as { ids?: string[]; force?: boolean };
    const list = ids ? state.recipients.filter((r) => ids.includes(r.id)) : state.recipients;
    const summary = await generateMany(p, list, Boolean(force));
    save();
    res.json({ summary });
  }));

  router.post('/recipients/:id/generate', h(async (req, res) => {
    const summary = await generateMany(p, [need(find(req.params.id), 'Record not found.')], true);
    save();
    res.json({ summary, ...overview(p) });
  }));

  // ?format=word | pdf | both (default). Word files go in a "Word" folder, PDFs in a "PDF" folder.
  router.get('/letters/zip', h(async (req, res) => {
    const q = req.query.format;
    const format = q === 'word' || q === 'pdf' ? q : 'both';
    const zip = new JSZip();
    let count = 0;
    for (const r of state.recipients) {
      const l = view(p, r).letter;
      if (l?.status !== 'generated') continue; // failed and 'outdated' letters are left out on purpose
      if (format !== 'pdf' && fs.existsSync(letterPath(r.id))) {
        zip.file(`Word/${l.fileName}`, fs.readFileSync(letterPath(r.id)));
        count++;
      }
      if (format !== 'word' && l.pdf && fs.existsSync(pdfPath(r.id))) {
        zip.file(`PDF/${l.fileName.replace(/\.docx$/i, '.pdf')}`, fs.readFileSync(pdfPath(r.id)));
        count++;
      }
    }
    if (!count)
      throw new UserError(format === 'pdf' ? 'There are no PDFs yet. PDF creation needs LibreOffice installed.' : 'There are no up-to-date letters to download yet.');
    const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'STORE' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${p.engine.zipName}_${format}.zip"`);
    res.send(buf);
  }));

  // ?format=pdf for the PDF copy; otherwise the Word file.
  router.get('/letters/:id/download', h((req, res) => {
    const r = need(find(req.params.id), 'Record not found.');
    const l = view(p, r).letter;
    if (!l || l.status === 'failed') throw new UserError('This letter has not been generated.');
    if (req.query.format === 'pdf') {
      if (!l.pdf || !fs.existsSync(pdfPath(r.id))) throw new UserError('There is no PDF for this letter yet. PDF creation needs LibreOffice installed.');
      return void res.download(pdfPath(r.id), l.fileName.replace(/\.docx$/i, '.pdf'));
    }
    if (!fs.existsSync(letterPath(r.id))) throw new UserError('This letter has not been generated.');
    res.download(letterPath(r.id), l.fileName);
  }));

  // ---- Print: merge selected letters into one PDF to preview and print ----
  router.post('/print/pdf', h(async (req, res) => {
    const { ids, duplex } = req.body as { ids?: unknown; duplex?: boolean };
    const out = await buildPrint(p, Array.isArray(ids) ? ids.map(String) : [], Boolean(duplex));
    res.setHeader('X-Letters-Included', String(out.included));
    res.setHeader('X-Letters-Skipped', String(out.skipped));
    res.setHeader('X-Pages', String(out.pages));
    res.type('application/pdf').send(out.pdf);
  }));

  router.post('/print/mark', h((req, res) => {
    const { ids, printed } = req.body as { ids?: unknown; printed?: boolean };
    for (const id of Array.isArray(ids) ? ids.map(String) : []) {
      const target: { printedAt?: string } | undefined = state.letters[id] ?? state.uploads.find((u) => u.id === id);
      if (!target) continue;
      if (printed) target.printedAt = new Date().toISOString();
      else delete target.printedAt;
    }
    save();
    res.json(overview(p));
  }));

  // ---- Already-made letters: upload (.docx / .pdf), then preview and print them like the others ----
  router.post('/uploads', uploadMany.array('files', 50), h(async (req, res) => {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (!files.length) throw new UserError('Choose one or more .docx or .pdf files.');
    const result = await addUploads(p, files.map((f) => ({ name: fixName(f.originalname), buffer: f.buffer })));
    save();
    res.json({ result, ...overview(p) });
  }));

  router.post('/uploads/convert', h(async (_q, res) => {
    await convertMissingUploads(p);
    save();
    res.json(overview(p));
  }));

  router.post('/uploads/clear', h((_q, res) => {
    clearUploads();
    save();
    res.json(overview(p));
  }));

  router.delete('/uploads/:id', h((req, res) => {
    removeUpload(req.params.id);
    save();
    res.json(overview(p));
  }));

  router.get('/uploads/:id/download', h((req, res) => {
    const u = need(state.uploads.find((x) => x.id === req.params.id), 'File not found.');
    const file = u.kind === 'docx' ? uploadWordPath(u.id) : uploadPdfPath(u.id);
    if (!fs.existsSync(file)) throw new UserError('File not found.');
    res.download(file, u.fileName);
  }));

  return router;
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof UserError) return void res.status(400).json({ error: err.message });
  if (err instanceof ConverterMissing) return void res.status(501).json({ error: err.message });
  if (err instanceof multer.MulterError) return void res.status(400).json({ error: `Upload failed: ${err.message}` });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server. Check the terminal for details.' });
};

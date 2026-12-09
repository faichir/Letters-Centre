import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { libreOfficeCopy } from './docxFile.js';

const run = promisify(execFile);

/** Thrown when LibreOffice isn't installed. PDFs and Preview are the only features that need it. */
export class ConverterMissing extends Error {}

const candidates = () =>
  [
    process.env.SOFFICE_PATH,
    'soffice',
    'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
    'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
    '/Applications/LibreOffice.app/Contents/MacOS/soffice',
  ].filter((c): c is string => Boolean(c));

async function soffice(args: string[], timeout: number): Promise<void> {
  for (const bin of candidates()) {
    try {
      await run(bin, args, { timeout });
      return;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') continue; // not installed here, try the next location
      throw e;
    }
  }
  throw new ConverterMissing(
    'PDF creation needs LibreOffice, which was not found. Install it from libreoffice.org (or set SOFFICE_PATH). ' +
      'The Word letters are unaffected.',
  );
}

/** Converts many letters in ONE LibreOffice run (starting it once is the slow part). null = that letter failed. */
async function convert(docxs: Buffer[]): Promise<(Buffer | null)[]> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'letters-'));
  try {
    const inputs = await Promise.all(
      docxs.map(async (d, i) => {
        const p = path.join(dir, `letter${i}.docx`);
        await writeFile(p, libreOfficeCopy(d)); // PDF-only layout fix; the Word file is not changed
        return p;
      }),
    );
    await soffice(['--headless', '--convert-to', 'pdf', '--outdir', dir, ...inputs], 60_000 + 5_000 * inputs.length);
    return await Promise.all(inputs.map((p) => readFile(p.replace(/\.docx$/, '.pdf')).catch(() => null)));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// LibreOffice allows one conversion at a time per profile, so queue them.
let queue: Promise<unknown> = Promise.resolve();
export function docxToPdfBatch(docxs: Buffer[]): Promise<(Buffer | null)[]> {
  const job = queue.then(() => convert(docxs));
  queue = job.catch(() => undefined);
  return job;
}

export async function docxToPdf(docx: Buffer): Promise<Buffer> {
  const [pdf] = await docxToPdfBatch([docx]);
  if (!pdf) throw new Error('LibreOffice could not convert this letter.');
  return pdf;
}

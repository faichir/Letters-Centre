import { PDFDocument } from 'pdf-lib';

/**
 * Joins letter PDFs into ONE print job, so one Print click sends the whole batch to the printer.
 * With `duplex`, a letter with an odd number of pages gets a blank back page, so double-sided
 * printing can never run the end of one letter onto the front of the next.
 */
export async function mergePdfs(pdfs: Buffer[], duplex: boolean): Promise<{ pdf: Buffer; pages: number }> {
  const out = await PDFDocument.create();
  for (const bytes of pdfs) {
    const src = await PDFDocument.load(bytes);
    const pages = await out.copyPages(src, src.getPageIndices());
    for (const p of pages) out.addPage(p);
    if (duplex && pages.length % 2 === 1) {
      const { width, height } = pages[pages.length - 1].getSize();
      out.addPage([width, height]);
    }
  }
  return { pdf: Buffer.from(await out.save()), pages: out.getPageCount() };
}

/** Throws if the bytes are not a readable PDF (damaged or password-protected). */
export async function pdfPageCount(bytes: Buffer): Promise<number> {
  try {
    return (await PDFDocument.load(bytes)).getPageCount();
  } catch {
    throw new Error('not a readable PDF (it may be damaged or password-protected)');
  }
}

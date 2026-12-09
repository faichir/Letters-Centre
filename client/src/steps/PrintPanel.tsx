import { useMemo, useRef, useState } from 'react';
import { api, json } from '../api';
import { matches, matchesText } from '../search';
import { Badge, Btn, Card, ErrorBox, FileDrop } from '../ui';
import type { RecipientView, UploadResult, UploadView } from '../types';

const MAX = 50; // keep in step with MAX_PRINT on the server
const CHUNK = 20; // files per upload request

interface Item { id: string; name: string; sub: string; printedAt?: string; uploaded: boolean; hit: boolean }
interface Built { key: string; letters: number; pages: number; skipped: number }

export function PrintPanel({ recipients, uploads, refresh, query, base }: { recipients: RecipientView[]; uploads: UploadView[]; refresh: () => Promise<void>; query: string; base: string }) {
  const [onlyNew, setOnlyNew] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [duplex, setDuplex] = useState(false);
  const [batch, setBatch] = useState(10); // how many letters "Next … not printed" picks
  const [pdfUrl, setPdfUrl] = useState('');
  const [built, setBuilt] = useState<Built | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null);
  const [upResult, setUpResult] = useState<UploadResult | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);

  // Printable = generated letters with a current PDF + uploaded files that have a PDF. Generated first, then uploads.
  const items = useMemo<Item[]>(
    () => [
      ...recipients
        .filter((r) => r.letter?.status === 'generated' && r.letter.pdf)
        .map((r) => ({ id: r.id, name: r.fullName, sub: r.letter?.fileName ?? '', printedAt: r.letter?.printedAt, uploaded: false, hit: matches(r, query) })),
      ...uploads
        .filter((u) => u.pdf)
        .map((u) => ({ id: u.id, name: u.name, sub: u.fileName, printedAt: u.printedAt, uploaded: true, hit: matchesText(`${u.name} ${u.fileName}`, query) })),
    ],
    [recipients, uploads, query],
  );
  const shown = items.filter((i) => i.hit && (!onlyNew || !i.printedAt));
  const ids = items.filter((i) => sel.has(i.id)).map((i) => i.id); // list order = print order
  const key = `${ids.join(',')}|${duplex}`;
  const ready = built?.key === key && !loading;
  const noPdf = uploads.filter((u) => !u.pdf);

  const run = async (fn: () => Promise<unknown>) => {
    try {
      setErr('');
      await fn();
      await refresh();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  function toggle(id: string) {
    const next = new Set(sel);
    if (next.has(id)) next.delete(id);
    else if (next.size >= MAX) return setErr(`You can print up to ${MAX} letters at a time. Print this batch, then select the next.`);
    else next.add(id);
    setErr('');
    setSel(next);
  }
  const pickNext = () => {
    setErr('');
    setSel(new Set(items.filter((i) => !i.printedAt).slice(0, batch).map((i) => i.id)));
  };
  const pickShown = () => {
    setErr(shown.length > MAX ? `${shown.length} letters match; the first ${MAX} were selected.` : '');
    setSel(new Set(shown.slice(0, MAX).map((i) => i.id)));
  };

  async function build(list: string[], mark: string) {
    setLoading(true);
    setErr('');
    try {
      const res = await fetch(`${base}/print/pdf`, json('POST', { ids: list, duplex }));
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'Could not prepare the print file.');
      const blob = await res.blob();
      setPdfUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(blob);
      });
      setBuilt({ key: mark, letters: Number(res.headers.get('X-Letters-Included')), pages: Number(res.headers.get('X-Pages')), skipped: Number(res.headers.get('X-Letters-Skipped')) });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const printNow = () => {
    const w = frame.current?.contentWindow;
    if (!w) return;
    w.focus();
    w.print();
  };

  async function onFiles(files: File[]) {
    setErr('');
    setUpResult(null);
    setUploading({ done: 0, total: files.length });
    const sum: UploadResult = { added: 0, duplicates: 0, rejected: [] };
    try {
      for (let i = 0; i < files.length; i += CHUNK) {
        const fd = new FormData();
        files.slice(i, i + CHUNK).forEach((f) => fd.append('files', f));
        const r = await api<{ result: UploadResult }>(`${base}/uploads`, { method: 'POST', body: fd });
        sum.added += r.result.added;
        sum.duplicates += r.result.duplicates;
        sum.rejected.push(...r.result.rejected);
        setUploading({ done: Math.min(i + CHUNK, files.length), total: files.length });
      }
      await refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setUploading(null);
      setUpResult(sum);
    }
  }

  const printedCount = items.filter((i) => i.printedAt).length;

  return (
    <Card title="Print letters" action={<span className="text-xs text-slate-500">{printedCount} of {items.length} printed</span>}>
      <details className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-3" open={!items.length}>
        <summary className="cursor-pointer text-sm font-semibold text-navy-900">Upload existing letters (Word or PDF){uploads.length ? ` · ${uploads.length} uploaded` : ''}</summary>
        <div className="mt-3 space-y-3">
          <FileDrop
            multiple
            accept=".docx,.pdf"
            label="Click to choose finished letters (.docx or .pdf)"
            hint="Select as many as you like. Word files are converted to PDF so every letter can be previewed and printed together."
            busy={!!uploading}
            onFiles={(f) => void onFiles(f)}
          />
          {uploading && (
            <div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-navy-700 transition-all" style={{ width: `${Math.round((uploading.done / uploading.total) * 100)}%` }} /></div>
              <p className="mt-1 text-xs text-slate-500">{uploading.done} of {uploading.total} files processed</p>
            </div>
          )}
          {upResult && !uploading && (
            <div className="text-sm text-slate-700">
              Added {upResult.added}{upResult.duplicates ? `, skipped ${upResult.duplicates} already uploaded` : ''}{upResult.rejected.length ? `, ${upResult.rejected.length} rejected` : ''}.
              {upResult.rejected.length > 0 && (
                <ul className="mt-1 list-disc pl-5 text-xs text-red-700">{upResult.rejected.map((r) => <li key={r.file}>{r.file}: {r.reason}</li>)}</ul>
              )}
            </div>
          )}
          {noPdf.length > 0 && (
            <p className="flex flex-wrap items-center gap-2 rounded-lg bg-gold-100 px-3 py-2 text-sm text-gold-600">
              {noPdf.length} uploaded Word file(s) have no PDF yet (this needs LibreOffice).
              <Btn onClick={() => void run(() => api(`${base}/uploads/convert`, { method: 'POST' }))}>Create missing PDFs</Btn>
            </p>
          )}
          {uploads.length > 0 && (
            <Btn kind="danger" onClick={() => confirm(`Remove all ${uploads.length} uploaded files from the system?`) && void run(() => api(`${base}/uploads/clear`, { method: 'POST' }))}>Remove all uploaded files</Btn>
          )}
        </div>
      </details>

      {!items.length ? (
        <p className="text-sm text-slate-600">Nothing to print yet. Generate letters (Step 5) or upload finished letters above. Printing uses PDFs.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
          <div>
            <div className="mb-2 flex flex-wrap gap-2">
              <Btn onClick={pickNext}>Next {batch} not printed</Btn>
              <select className="rounded-lg border border-navy-200 bg-white px-2 text-sm" value={batch} onChange={(e) => setBatch(Number(e.target.value))} aria-label="Batch size">
                {[5, 10, 20, 25, 50].map((n) => <option key={n} value={n}>{n} at a time</option>)}
              </select>
              <Btn onClick={pickShown}>Select shown</Btn>
              <Btn onClick={() => setSel(new Set())} disabled={!sel.size}>Clear</Btn>
            </div>
            <label className="mb-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} /> Hide letters already printed</label>
            <ul className="max-h-[52vh] divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
              {shown.map((i) => (
                <li key={i.id} className="flex items-center gap-2 px-2 py-1.5 text-sm hover:bg-navy-50">
                  <input type="checkbox" checked={sel.has(i.id)} onChange={() => toggle(i.id)} aria-label={`Select ${i.name}`} />
                  <span className="flex-1 truncate" title={i.sub}>{i.name}</span>
                  {i.uploaded && <Badge tone="slate" title={i.sub}>uploaded</Badge>}
                  {i.printedAt && <Badge tone="green" title={`Printed ${new Date(i.printedAt).toLocaleString()}`}>printed</Badge>}
                  <button className="text-xs font-medium text-navy-700 underline" onClick={() => void build([i.id], `${i.id}|${duplex}`)}>View</button>
                  {i.uploaded && (
                    <button className="text-xs text-red-600" title="Remove this uploaded file" aria-label={`Remove ${i.name}`} onClick={() => confirm(`Remove ${i.name} from the system?`) && void run(() => api(`${base}/uploads/${i.id}`, { method: 'DELETE' }))}>✕</button>
                  )}
                </li>
              ))}
              {!shown.length && <li className="p-3 text-sm text-slate-500">No letters match.</li>}
            </ul>
          </div>

          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-navy-900">{ids.length} selected</span>
              <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={duplex} onChange={(e) => setDuplex(e.target.checked)} /> Double-sided (blank back page if needed)</label>
              <div className="ml-auto flex flex-wrap gap-2">
                <Btn disabled={!ids.length || loading} onClick={() => void build(ids, key)}>{loading ? 'Preparing…' : 'Preview selected'}</Btn>
                <Btn kind="primary" disabled={!ready} onClick={printNow} title={ready ? '' : 'Preview the selection first'}>Print</Btn>
                <Btn disabled={!ids.length} onClick={() => void run(() => api(`${base}/print/mark`, json('POST', { ids, printed: true })))}>Mark as printed</Btn>
              </div>
            </div>
            {built && (
              <p className="mb-2 text-xs text-slate-500">
                {built.letters} letter(s), {built.pages} page(s){built.skipped ? `. ${built.skipped} skipped (no PDF to print)` : ''}.
                {built.key !== key && ' The selection changed: preview again before printing.'}
                {' '}If Print does nothing, <a className="underline" href={pdfUrl} target="_blank" rel="noreferrer">open the PDF in a new tab</a> and print from there.
              </p>
            )}
            <ErrorBox message={err} />
            {pdfUrl ? (
              <iframe ref={frame} title="Print preview" src={pdfUrl} className="h-[62vh] w-full rounded border border-slate-200" />
            ) : (
              <div className="flex h-[40vh] items-center justify-center rounded-lg border border-dashed border-navy-200 text-sm text-slate-500">
                Tick the letters to print, then choose Preview selected. Check the pages, then Print.
              </div>
            )}
            <p className="mt-2 text-xs text-slate-500">After printing, choose <b>Mark as printed</b> so the next batch starts where this one ended.</p>
          </div>
        </div>
      )}
      {!items.length && <ErrorBox message={err} />}
    </Card>
  );
}

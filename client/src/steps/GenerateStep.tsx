import { useState } from 'react';
import { api, json } from '../api';
import { Badge, Btn, Card, ErrorBox, Stat } from '../ui';
import { matches } from '../search';
import { stats, type Summary } from '../types';
import type { StepProps } from './props';

const BATCH = 10;
const link = 'rounded-lg border border-navy-200 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50';

export function GenerateStep({ data, refresh, query, base }: StepProps) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [tally, setTally] = useState<Summary | null>(null);
  const s = stats(data.recipients);
  const pdfs = data.recipients.filter((r) => r.letter?.status === 'generated' && r.letter.pdf).length;
  const missingPdf = data.recipients.filter((r) => r.letter?.status === 'generated' && !r.letter.pdf).length;

  async function generate(ids: string[], force: boolean) {
    setBusy(true);
    setErr('');
    const sum: Summary = { total: ids.length, generated: 0, skipped: 0, attention: 0, failed: 0, pdfFailed: 0 };
    setProgress({ done: 0, total: ids.length });
    try {
      for (let i = 0; i < ids.length; i += BATCH) {
        const r = await api<{ summary: Summary }>(`${base}/generate`, json('POST', { ids: ids.slice(i, i + BATCH), force }));
        for (const k of ['generated', 'skipped', 'attention', 'failed', 'pdfFailed'] as const) sum[k] += r.summary[k];
        setProgress({ done: Math.min(i + BATCH, ids.length), total: ids.length });
        setTally({ ...sum });
      }
      await refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const regenerate = async (id: string) => {
    try {
      await api(`${base}/recipients/${id}/generate`, { method: 'POST' });
      await refresh();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const withLetters = data.recipients.filter((r) => r.letter && matches(r, query));
  const pending = s.ready - s.generated;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold text-navy-900">Step 5 · Generate &amp; download</h1>

      <Card>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label="Total recipients" value={s.total} />
          <Stat label="Word letters" value={s.generated} tone="text-emerald-700" />
          <Stat label="PDF copies" value={pdfs} tone="text-emerald-700" />
          <Stat label="Need attention" value={s.attention} tone={s.attention ? 'text-red-700' : 'text-slate-400'} />
          <Stat label="Outdated letters" value={s.outdated} tone={s.outdated ? 'text-gold-600' : 'text-slate-400'} />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Btn kind="primary" disabled={busy || !data.template || !s.total} onClick={() => void generate(data.recipients.map((r) => r.id), false)} className="px-5 py-3 text-base tracking-wide">
            GENERATE APPOINTMENT LETTERS
          </Btn>
          {s.generated > 0 && (
            <>
              <a className={link} href={`${base}/letters/zip?format=both`}>Download all (Word + PDF)</a>
              <a className={link} href={`${base}/letters/zip?format=word`}>Word only</a>
              <a className={link} href={`${base}/letters/zip?format=pdf`}>PDF only</a>
            </>
          )}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Each letter is made as a Word file (to edit) and a PDF (to print or send). Letters already generated and unchanged are skipped, so nothing is created twice.
          {pending > 0 ? ` ${pending} ready letter(s) not generated yet.` : ''}
        </p>
        {!data.template && <p className="mt-3 text-sm text-red-700">Upload the letter template first (Step 1).</p>}
        {missingPdf > 0 && !busy && (
          <p className="mt-3 rounded-lg bg-gold-100 px-3 py-2 text-sm text-gold-600">
            {missingPdf} Word letter(s) need a PDF. Click GENERATE again to make them (this needs LibreOffice, libreoffice.org). Only the missing PDFs are made; your Word letters are not touched.
          </p>
        )}
        {busy && (
          <div className="mt-4">
            <div className="h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-navy-700 transition-all" style={{ width: `${pct}%` }} /></div>
            <p className="mt-1 text-xs text-slate-500">{progress.done} of {progress.total} processed</p>
          </div>
        )}
        {tally && !busy && (
          <p className="mt-3 text-sm text-slate-700">
            Done: {tally.generated} generated, {tally.skipped} already up to date, {tally.attention} need attention
            {tally.failed ? `, ${tally.failed} failed` : ''}{tally.pdfFailed ? `, ${tally.pdfFailed} without a PDF` : ''}.
          </p>
        )}
        <ErrorBox message={err} />
      </Card>

      {withLetters.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-navy-100 bg-white shadow-sm">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-navy-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>{['Bishop', 'File', 'Status', 'Download', ''].map((h) => <th key={h} className="px-3 py-2.5">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {withLetters.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2 font-medium">{r.fullName}</td>
                  <td className="px-3 py-2 text-slate-600">{r.letter?.fileName || '—'}</td>
                  <td className="space-y-1 px-3 py-2">
                    {r.letter?.status === 'generated' && <Badge tone="green">Generated</Badge>}
                    {r.letter?.status === 'outdated' && <Badge tone="amber" title="The record or template changed after this letter was made.">Outdated: regenerate</Badge>}
                    {r.letter?.status === 'failed' && <Badge tone="red" title={r.letter.error}>Failed</Badge>}
                    {r.letter && r.letter.status !== 'failed' && !r.letter.pdf && <div><Badge tone="amber" title={r.letter.pdfError}>No PDF</Badge></div>}
                  </td>
                  <td className="space-x-2 whitespace-nowrap px-3 py-2">
                    {r.letter && r.letter.status !== 'failed' && <a className={link} href={`${base}/letters/${r.id}/download`}>Word</a>}
                    {r.letter?.pdf && r.letter.status !== 'failed' && <a className={link} href={`${base}/letters/${r.id}/download?format=pdf`}>PDF</a>}
                  </td>
                  <td className="px-3 py-2"><Btn onClick={() => void regenerate(r.id)}>Regenerate</Btn></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

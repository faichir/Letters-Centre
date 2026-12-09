import { useState } from 'react';
import { upload } from '../api';
import { Btn, Card, ErrorBox, FileDrop } from '../ui';
import { KIND_INFO, stats } from '../types';
import type { Overview } from '../types';
import type { StepProps } from './props';

export function ImportStep({ data, refresh, go, base, kind }: StepProps) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const s = stats(data.recipients);

  async function onFile(f: File) {
    if (s.total && !confirm('Importing replaces the current records and any generated letters. Continue?')) return;
    setBusy(true);
    setErr('');
    try {
      await upload<Overview>(`${base}/recipients/import`, f);
      await refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold text-navy-900">Step 2 · Spreadsheet of {KIND_INFO[kind].people}</h1>
      <Card title="Upload an Excel (.xlsx) or CSV file" action={<a className="text-sm font-medium text-navy-700 underline" href={`${base}/sample-spreadsheet`}>Download sample template</a>}>
        <FileDrop accept=".xlsx,.csv" label="Click to choose the spreadsheet" hint={KIND_INFO[kind].importHint} busy={busy} onFile={onFile} />
        <ErrorBox message={err} />
      </Card>
      {s.total > 0 && (
        <Card title={`${s.total} records imported`} action={<Btn kind="primary" onClick={() => go('review')}>Next: review →</Btn>}>
          <p className="text-sm text-slate-600">
            {s.ready} ready · <span className={s.attention ? 'font-semibold text-red-700' : ''}>{s.attention} need attention</span>. Nothing is guessed: missing names, countries, regions or addresses are flagged for you to fix.
          </p>
        </Card>
      )}
    </div>
  );
}

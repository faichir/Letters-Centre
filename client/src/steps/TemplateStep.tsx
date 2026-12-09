import { useState } from 'react';
import { upload } from '../api';
import { Btn, Card, ErrorBox, FileDrop } from '../ui';
import { KIND_INFO, type Overview } from '../types';
import type { StepProps } from './props';

export function TemplateStep({ data, refresh, go, base, kind }: StepProps) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function onFile(f: File) {
    setBusy(true);
    setErr('');
    try {
      await upload<Overview>(`${base}/template`, f);
      await refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const d = data.template?.detection;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold text-navy-900">Step 1 · Letter template</h1>
      <Card title={KIND_INFO[kind].templateTitle}>
        <FileDrop accept=".docx" label="Click to choose the Word template" hint="Letterhead, logos, signatures and wording are kept exactly as they are." busy={busy} onFile={onFile} />
        <ErrorBox message={err} />
      </Card>
      {data.template && d && (
        <Card title={`Template ready: ${data.template.name}`} action={<Btn kind="primary" onClick={() => go('import')}>Next: spreadsheet →</Btn>}>
          {kind === 'reservation' ? (
            <>
              <p className="mb-3 text-sm text-slate-600">The app found the guest's name after the “NAME:” label. Only that name is replaced; the label, the dates, rate, room details, confirmation number and everything else are copied untouched.</p>
              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <Found label="Guest name (replaced)" value={d.nameText} />
              </dl>
            </>
          ) : kind === 'invitation' ? (
            <>
              <p className="mb-3 text-sm text-slate-600">The app found these places. Only the guest's name and the country line are replaced; the C/O line and everything else are copied untouched.</p>
              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <Found label="Guest name line (replaced)" value={d.nameText} />
                <Found label="Fixed line (kept as is)" value={d.addressText[0] ?? ''} />
                <Found label="Country line (replaced)" value={d.addressText[1] ?? ''} />
              </dl>
            </>
          ) : (
            <>
              <p className="mb-3 text-sm text-slate-600">The app found these three places and will replace only them. Everything else is copied untouched.</p>
              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <Found label="Recipient name line" value={d.nameText} />
                <Found label="Address lines" value={d.addressText.join('  /  ')} />
                <Found label="Appointed region (in the body)" value={d.regionText} />
              </dl>
            </>
          )}
        </Card>
      )}
    </div>
  );
}

const Found = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-lg bg-navy-50 p-3">
    <dt className="text-xs uppercase tracking-wide text-slate-500">{label}</dt>
    <dd className="mt-1 font-medium text-navy-900">✓ {value}</dd>
  </div>
);

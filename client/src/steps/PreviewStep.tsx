import { useEffect, useMemo, useState } from 'react';
import { Badge, Btn, Card } from '../ui';
import { matches } from '../search';
import { hasErrors } from '../types';
import type { StepProps } from './props';

export function PreviewStep({ data, go, query, base }: StepProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const list = useMemo(() => data.recipients.filter((r) => matches(r, query)), [data.recipients, query]);
  const sel = data.recipients.find((r) => r.id === selected);
  const version = JSON.stringify([sel?.fullName, sel?.address.lines, sel?.regions]);

  useEffect(() => {
    if (!selected) return;
    let url = '';
    let cancelled = false;
    setLoading(true);
    setMsg('');
    setPdfUrl('');
    fetch(`${base}/recipients/${selected}/preview.pdf`)
      .then(async (res) => {
        if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'Preview failed.');
        return res.blob();
      })
      .then((b) => {
        if (cancelled) return;
        url = URL.createObjectURL(b);
        setPdfUrl(url);
      })
      .catch((e: Error) => !cancelled && setMsg(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [selected, version]);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold text-navy-900">Step 4 · Preview</h1>
      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <Card title="Bishops">
          <ul className="max-h-[65vh] divide-y divide-slate-100 overflow-y-auto">
            {list.map((r) => (
              <li key={r.id}>
                <button onClick={() => setSelected(r.id)} className={`flex w-full items-center justify-between gap-2 px-2 py-2 text-left text-sm hover:bg-navy-50 ${selected === r.id ? 'bg-navy-50 font-semibold' : ''}`}>
                  <span className="truncate">{r.fullName || '(no name)'}</span>
                  {hasErrors(r) && <Badge tone="red">fix</Badge>}
                </button>
              </li>
            ))}
            {!list.length && <li className="py-3 text-sm text-slate-500">No matches.</li>}
          </ul>
        </Card>
        <Card title={sel ? sel.fullName : 'Letter preview'} action={sel && <Btn onClick={() => go('review')}>Edit this record</Btn>}>
          {!sel && <p className="text-sm text-slate-500">Choose a Bishop to see the letter exactly as it will be generated.</p>}
          {sel && loading && <p className="text-sm text-slate-500">Rendering the letter…</p>}
          {msg && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{msg}</p>}
          {pdfUrl && <iframe title="Letter preview" src={pdfUrl} className="h-[75vh] w-full rounded border border-slate-200" />}
        </Card>
      </div>
    </div>
  );
}

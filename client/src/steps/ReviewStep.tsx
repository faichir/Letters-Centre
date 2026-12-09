import { useState } from 'react';
import { api, json } from '../api';
import { Badge, Btn, Card, ErrorBox } from '../ui';
import { matches } from '../search';
import { hasErrors, type Overview, type RecipientView, type Settings } from '../types';
import type { StepProps } from './props';

const empty = { fullName: '', poBox: '', town: '', residenceRegion: '', appointedRegions: '', country: '', city: '' };
const input = 'w-full rounded border border-navy-200 px-2 py-1 text-sm';

export function ReviewStep({ data, refresh, go, query, base, kind }: StepProps) {
  const isApp = kind === 'appointment';
  const isInv = kind === 'invitation';
  const [filter, setFilter] = useState<'all' | 'attention'>('all');
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState(empty);
  const [err, setErr] = useState('');
  const rows = data.recipients.filter((r) => (filter === 'all' || r.issues.length > 0) && matches(r, query));
  const dupes = data.recipients.filter((r) => r.issues.some((i) => i.code === 'duplicate')).length;

  const run = async (fn: () => Promise<unknown>) => {
    try {
      setErr('');
      await fn();
      await refresh();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const startEdit = (r: RecipientView) => {
    setEditId(r.id);
    setDraft({ fullName: r.fullName, poBox: r.poBox, town: r.town, residenceRegion: r.residenceRegion, appointedRegions: r.appointedRegions.join('; '), country: r.country ?? '', city: r.city ?? '' });
  };
  const save = () => run(async () => { await api<Overview>(`${base}/recipients/${editId}`, json('PUT', draft)); setEditId(null); });
  const remove = (r: RecipientView) => confirm(`Remove ${r.fullName || 'this record'}?`) && run(() => api(`${base}/recipients/${r.id}`, { method: 'DELETE' }));

  if (!data.recipients.length)
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold text-navy-900">Step 3 · Review records</h1>
        <Card><p className="text-sm text-slate-600">No records yet. <button className="font-medium text-navy-700 underline" onClick={() => go('import')}>Import a spreadsheet</button> first.</p></Card>
      </div>
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-navy-900">Step 3 · Review records</h1>
        <div className="flex flex-wrap gap-2">
          <Btn onClick={() => setFilter(filter === 'all' ? 'attention' : 'all')}>{filter === 'all' ? 'Show only flagged' : 'Show all'}</Btn>
          {dupes > 0 && <Btn kind="danger" onClick={() => confirm(`Remove ${dupes} duplicate record(s)?`) && run(() => api(`${base}/recipients/remove-duplicates`, { method: 'POST' }))}>Remove {dupes} duplicate(s)</Btn>}
          <Btn kind="primary" onClick={() => go('preview')}>Next: preview →</Btn>
        </div>
      </div>
      <ErrorBox message={err} />
      {isApp && <SettingsPanel settings={data.settings} onSave={(s) => run(() => api(`${base}/settings`, json('PUT', s)))} />}

      <div className="overflow-x-auto rounded-2xl border border-navy-100 bg-white shadow-sm">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="bg-navy-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>{(isApp ? ['Row', 'Full name', 'Address as printed', 'Appointed region(s) as printed', 'Status', ''] : ['Row', 'Full name', isInv ? 'Country as printed' : 'Name line as printed', 'Status', '']).map((h) => <th key={h} className="px-3 py-2.5">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) =>
              editId === r.id ? (
                <tr key={r.id} className="bg-navy-50 align-top">
                  <td className="px-3 py-2 text-slate-400">{r.sourceRow}</td>
                  <td className="px-3 py-2"><input className={input} value={draft.fullName} onChange={(e) => setDraft({ ...draft, fullName: e.target.value })} placeholder="Full name" /></td>
                  {isInv ? (
                    <td className="space-y-1 px-3 py-2">
                      <input className={input} value={draft.country} onChange={(e) => setDraft({ ...draft, country: e.target.value })} placeholder="Country" />
                    </td>
                  ) : isApp ? (
                    <>
                      <td className="space-y-1 px-3 py-2">
                        <input className={input} value={draft.poBox} onChange={(e) => setDraft({ ...draft, poBox: e.target.value })} placeholder="P.O. Box (number)" />
                        <input className={input} value={draft.town} onChange={(e) => setDraft({ ...draft, town: e.target.value })} placeholder="Town" />
                        <input className={input} value={draft.residenceRegion} onChange={(e) => setDraft({ ...draft, residenceRegion: e.target.value })} placeholder="Region of residence" />
                      </td>
                      <td className="px-3 py-2"><textarea className={input} rows={3} value={draft.appointedRegions} onChange={(e) => setDraft({ ...draft, appointedRegions: e.target.value })} placeholder="One or more, separated by ;" /></td>
                    </>
                  ) : (
                    <td />
                  )}
                  <td />
                  <td className="space-x-2 whitespace-nowrap px-3 py-2"><Btn kind="primary" onClick={save}>Save</Btn><Btn onClick={() => setEditId(null)}>Cancel</Btn></td>
                </tr>
              ) : (
                <tr key={r.id} className="align-top hover:bg-slate-50">
                  <td className="px-3 py-2 text-slate-400">{r.sourceRow}</td>
                  <td className="px-3 py-2 font-medium">{r.fullName || <span className="text-red-600">missing</span>}</td>
                  <td className="px-3 py-2 font-semibold">
                    {r.address.lines.length ? r.address.lines.map((l) => <div key={l}>{l}</div>) : <span className="font-normal text-red-600">missing</span>}
                    {r.address.townSource === 'mapping' && <div className="text-xs font-normal text-slate-500">town from region mapping</div>}
                  </td>
                  {isApp && <td className="px-3 py-2 font-semibold">{r.regions.length ? r.regions.map((g) => <div key={g}>{g}</div>) : <span className="font-normal text-red-600">missing</span>}</td>}
                  <td className="space-y-1 px-3 py-2">
                    {r.issues.length === 0 && <Badge tone="green">Ready</Badge>}
                    {r.issues.map((i) => <div key={i.code}><Badge tone={i.severity === 'error' ? 'red' : 'amber'} title={i.message}>{i.message}</Badge></div>)}
                  </td>
                  <td className="space-x-2 whitespace-nowrap px-3 py-2"><Btn onClick={() => startEdit(r)}>Edit</Btn><Btn kind="danger" onClick={() => void remove(r)}>Remove</Btn></td>
                </tr>
              ),
            )}
          </tbody>
        </table>
        {!rows.length && <p className="p-6 text-center text-sm text-slate-500">{query ? `No Bishop matches “${query}”.` : 'No flagged records. 🎉'}</p>}
      </div>
      <p className="text-xs text-slate-500">{data.recipients.filter(hasErrors).length} record(s) must be fixed before their letters can be generated. Warnings (amber) do not block generation.</p>
    </div>
  );
}

function SettingsPanel({ settings, onSave }: { settings: Settings; onSave: (s: Settings) => void }) {
  const [map, setMap] = useState(Object.entries(settings.regionTownMap).map(([k, v]) => `${k} = ${v}`).join('\n'));
  const [layout, setLayout] = useState(settings.addressLayout);
  const apply = () => {
    const regionTownMap: Record<string, string> = {};
    for (const line of map.split('\n')) {
      const i = line.indexOf('=');
      if (i > 0) regionTownMap[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
    onSave({ regionTownMap, addressLayout: layout });
  };
  return (
    <details className="rounded-2xl border border-navy-100 bg-white p-4 shadow-sm">
      <summary className="cursor-pointer text-sm font-semibold text-navy-900">Address settings (town fallback &amp; layout)</summary>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <label className="text-sm">
          <span className="font-medium">Region of residence → town</span>
          <span className="block text-xs text-slate-500">Used only when a row has no P.O. Box and no town. One per line, e.g. <code>Kabarnet Main Altar = Kabarnet</code></span>
          <textarea className={`${input} mt-1 font-mono`} rows={5} value={map} onChange={(e) => setMap(e.target.value)} />
        </label>
        <label className="text-sm">
          <span className="font-medium">Address layout</span>
          <select className={`${input} mt-1`} value={layout} onChange={(e) => setLayout(e.target.value as Settings['addressLayout'])}>
            <option value="two-line">Two lines: P.O. BOX 125, / KABARNET.</option>
            <option value="one-line">One line: P.O. BOX 125,KABARNET.</option>
          </select>
          <Btn kind="primary" className="mt-3" onClick={apply}>Apply</Btn>
        </label>
      </div>
    </details>
  );
}

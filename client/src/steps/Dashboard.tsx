import { Btn, Card, Stat } from '../ui';
import { KIND_INFO } from '../types';
import { stats } from '../types';
import { PrintPanel } from './PrintPanel';
import type { StepProps } from './props';

export function Dashboard({ data, go, refresh, query, base, kind }: StepProps) {
  const s = stats(data.recipients);
  const steps = [
    { done: !!data.template, text: 'Upload the appointment letter template', to: 'template' as const },
    { done: s.total > 0, text: `Import the spreadsheet of ${KIND_INFO[kind].people}`, to: 'import' as const },
    { done: s.total > 0 && s.attention === 0, text: 'Review and correct flagged records', to: 'review' as const },
    { done: s.generated > 0, text: 'Generate and download the letters', to: 'generate' as const },
  ];
  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-navy-700 to-navy-900 p-6 text-white shadow-md md:p-8">
        <div className="stripe-bar absolute inset-x-0 top-0 h-1.5" />
        <div className="flex items-center gap-5">
          <img src="/logo.png" alt="" className="h-16 w-16 shrink-0 rounded-full bg-white p-0.5 shadow-lg ring-4 ring-white/20 md:h-20 md:w-20" />
          <div>
            <div className="text-xs font-medium uppercase tracking-[0.18em] text-white/70">Dashboard</div>
            <h1 className="mt-1 text-2xl font-semibold md:text-3xl">{KIND_INFO[kind].title}</h1>
            <p className="mt-1 max-w-2xl text-sm text-white/80">{KIND_INFO[kind].blurb}</p>
          </div>
        </div>
      </section>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Stat label="Recipients" value={s.total} />
        <Stat label="Ready" value={s.ready} tone="text-emerald-700" />
        <Stat label="Need attention" value={s.attention} tone={s.attention ? 'text-red-700' : 'text-slate-400'} />
        <Stat label="Letters generated" value={s.generated} tone="text-emerald-700" />
        <Stat label="Outdated letters" value={s.outdated} tone={s.outdated ? 'text-gold-600' : 'text-slate-400'} />
        <Stat label="Printed" value={s.printed} />
      </div>
      <PrintPanel recipients={data.recipients} uploads={data.uploads} refresh={refresh} query={query} base={base} />
      <Card title="Getting started">
        <ul className="divide-y divide-slate-100">
          {steps.map((x) => (
            <li key={x.text} className="flex items-center justify-between gap-3 py-3">
              <span className="flex items-center gap-3 text-sm">
                <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${x.done ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-500'}`}>{x.done ? '✓' : '•'}</span>
                {x.text}
              </span>
              <Btn onClick={() => go(x.to)}>{x.done ? 'Open' : 'Start'}</Btn>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

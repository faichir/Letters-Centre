import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import { matches } from './search';
import { Btn, Icon, type IconName } from './ui';
import { Dashboard } from './steps/Dashboard';
import { GenerateStep } from './steps/GenerateStep';
import { ImportStep } from './steps/ImportStep';
import { PreviewStep } from './steps/PreviewStep';
import { ReviewStep } from './steps/ReviewStep';
import { TemplateStep } from './steps/TemplateStep';
import { KINDS, KIND_INFO, type LetterKind, type Overview, type StepId } from './types';

const STEPS: { id: StepId; label: string; icon?: IconName }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'grid' },
  { id: 'template', label: 'Letter template' },
  { id: 'import', label: 'Spreadsheet' },
  { id: 'review', label: 'Review records' },
  { id: 'preview', label: 'Preview' },
  { id: 'generate', label: 'Generate & download' },
];

const SectionLabel = ({ children }: { children: ReactNode }) => (
  <div className="px-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">{children}</div>
);

export interface ShellProps {
  kind: LetterKind;
  setKind: (k: LetterKind) => void;
  step: StepId;
  setStep: (s: StepId) => void;
  data: Overview | null;
  error: string;
  input: string;
  setInput: (v: string) => void;
  query: string;
  setQuery: (v: string) => void;
  refresh: () => Promise<void>;
}

/** The page layout. Kept separate from the data loading so it can be rendered and checked on its own. */
export function Shell({ kind, setKind, step, setStep, data, error, input, setInput, query, setQuery, refresh }: ShellProps) {
  const props = { data: data!, refresh, go: setStep, query, kind, base: `/api/${kind}` };
  return (
    <div className="min-h-screen bg-page md:flex">
      <aside className="flex flex-col bg-gradient-to-b from-navy-700 to-navy-950 text-white md:sticky md:top-0 md:h-screen md:w-72 md:shrink-0 md:overflow-y-auto">
        <div className="flex items-center gap-4 px-6 pb-5 pt-6">
          <img src="/logo.png" alt="Repentance & Holiness" className="h-16 w-16 shrink-0 rounded-full bg-white p-0.5 shadow-lg ring-4 ring-white/20" />
          <div>
            <div className="text-[10px] font-medium uppercase leading-4 tracking-[0.18em] text-white/70">Office of the Senior Archbishop</div>
            <div className="mt-0.5 text-xl font-semibold leading-6">Letter Centre</div>
          </div>
        </div>
        <div className="stripe-bar h-1.5" />

        <div className="px-4 pt-6">
          <SectionLabel>Letter type</SectionLabel>
          <div className="mt-3 grid grid-cols-3 gap-2.5 md:flex md:flex-col">
            {KINDS.map((k) => {
              const active = kind === k;
              return (
                <button
                  key={k}
                  onClick={() => setKind(k)}
                  aria-pressed={active}
                  className={`flex flex-col items-center justify-center gap-2 rounded-xl px-2 py-3 text-center text-sm font-medium ring-1 transition md:flex-row md:justify-start md:gap-3 md:px-3 md:text-left ${
                    active ? 'bg-white text-navy-700 shadow-md ring-white' : 'bg-white/5 text-white/90 ring-white/15 hover:bg-white/15'
                  }`}
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${active ? 'bg-navy-50 text-navy-700' : 'bg-white/10 text-white'}`}>
                    <Icon name={KIND_INFO[k].icon} />
                  </span>
                  <span className="leading-tight">
                    {KIND_INFO[k].tab}
                    <span className={`mt-0.5 hidden text-[11px] font-normal md:block ${active ? 'text-navy-600' : 'text-white/60'}`}>{KIND_INFO[k].sub}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-4 pb-6 pt-7">
          <SectionLabel>Workflow</SectionLabel>
          <nav className="mt-3 flex gap-1.5 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0">
            {STEPS.map((s, i) => {
              const active = step === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => setStep(s.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2.5 text-left text-sm transition ${
                    active ? 'bg-white/15 font-semibold text-white' : 'text-white/80 hover:bg-white/10'
                  }`}
                >
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${active ? 'bg-white text-navy-700' : 'bg-white/10 text-white'}`}>
                    {s.icon ? <Icon name={s.icon} className="h-4 w-4" /> : i}
                  </span>
                  {s.label}
                </button>
              );
            })}
          </nav>
        </div>
        <div className="mt-auto px-6 py-4 text-[11px] text-white/50">Repentance &amp; Holiness</div>
      </aside>

      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 border-b border-navy-100 bg-white/95 backdrop-blur">
          <div className="stripe-bar h-1.5" />
          <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between md:px-8">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-navy-600">Repentance &amp; Holiness</div>
              <div className="text-lg font-semibold leading-6 text-navy-900">{KIND_INFO[kind].title}</div>
            </div>
            <form
              role="search"
              className="flex w-full gap-2 sm:w-auto"
              onSubmit={(e) => {
                e.preventDefault();
                setQuery(input.trim());
              }}
            >
              <input
                className="min-w-0 flex-1 rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm sm:w-72 sm:flex-none lg:w-96"
                placeholder={KIND_INFO[kind].search}
                aria-label="Search"
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
              <Btn type="submit" kind="primary">Search</Btn>
              {(query || input) && (
                <Btn type="button" onClick={() => { setInput(''); setQuery(''); }}>Clear</Btn>
              )}
            </form>
          </div>
        </header>

        <div className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-8">
          {error && <p className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
          {!data ? (
            !error && <p className="text-slate-500">Loading…</p>
          ) : (
            <>
              {query && (
                <p className="mb-5 text-sm text-slate-600">
                  Showing <b>{data.recipients.filter((r) => matches(r, query)).length}</b> of {data.recipients.length} records matching “{query}”. Generating letters still covers everyone.
                </p>
              )}
              {step === 'dashboard' && <Dashboard {...props} />}
              {step === 'template' && <TemplateStep {...props} />}
              {step === 'import' && <ImportStep {...props} />}
              {step === 'review' && <ReviewStep {...props} />}
              {step === 'preview' && <PreviewStep {...props} />}
              {step === 'generate' && <GenerateStep {...props} />}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default function App() {
  const [kind, setKind] = useState<LetterKind>('appointment'); // each letter type has its own template, records and letters
  const [step, setStep] = useState<StepId>('dashboard');
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [input, setInput] = useState('');
  const [query, setQuery] = useState(''); // applied when Search is pressed; filters every screen

  const refresh = useCallback(async () => {
    try {
      const d = await api<Overview>(`/api/${kind}/state`);
      if (!Array.isArray(d.uploads)) {
        setData(null);
        setError('The server on port 3001 is an older copy of the app. Close every terminal that is running the app, then start it again with npm run dev.');
        return;
      }
      setData(d);
      setError('');
    } catch (e) {
      setError(`Could not reach the server: ${(e as Error).message}. Is npm run dev running? If it is, close every terminal running the app and start it again.`);
    }
  }, [kind]);
  useEffect(() => {
    setData(null); // never show the other letter type's records while the new ones load
    void refresh();
  }, [refresh]);

  return <Shell {...{ kind, setKind, step, setStep, data, error, input, setInput, query, setQuery, refresh }} />;
}

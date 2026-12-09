import type { ButtonHTMLAttributes, ReactNode } from 'react';

export function Card({ title, children, action }: { title?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-navy-100 bg-white p-6 shadow-[0_1px_3px_rgba(0,0,128,0.06)]">
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="text-base font-semibold text-navy-900">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'ghost' | 'danger' };
export function Btn({ kind = 'ghost', className = '', ...p }: BtnProps) {
  const styles = {
    primary: 'bg-navy-700 text-white shadow-sm hover:bg-navy-900 disabled:bg-slate-300 disabled:shadow-none',
    ghost: 'border border-navy-200 bg-white text-navy-700 hover:bg-navy-50 disabled:text-slate-300',
    danger: 'border border-red-200 bg-white text-red-700 hover:bg-red-50',
  }[kind];
  return <button {...p} className={`rounded-lg px-3.5 py-2 text-sm font-medium transition disabled:cursor-not-allowed ${styles} ${className}`} />;
}

const tones = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  red: 'bg-red-50 text-red-700 ring-red-200',
  amber: 'bg-gold-100 text-gold-600 ring-amber-200',
  slate: 'bg-slate-100 text-slate-600 ring-slate-200',
};
export function Badge({ tone, children, title }: { tone: keyof typeof tones; children: ReactNode; title?: string }) {
  return <span title={title} className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${tones[tone]}`}>{children}</span>;
}

export const ErrorBox = ({ message }: { message: string }) =>
  message ? <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{message}</p> : null;

export function FileDrop({ accept, label, hint, busy, onFile, onFiles, multiple }: { accept: string; label: string; hint: string; busy: boolean; onFile?: (f: File) => void; onFiles?: (f: File[]) => void; multiple?: boolean }) {
  return (
    <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-navy-200 bg-navy-50/60 px-6 py-10 text-center transition hover:border-navy-700 hover:bg-navy-50">
      <span className="text-sm font-semibold text-navy-900">{busy ? 'Working…' : label}</span>
      <span className="mt-1 text-xs text-slate-500">{hint}</span>
      <input
        type="file"
        accept={accept}
        className="hidden"
        disabled={busy}
        multiple={multiple}
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (!list.length) return;
          if (onFiles) onFiles(list);
          else onFile?.(list[0]);
        }}
      />
    </label>
  );
}

export const Stat = ({ label, value, tone = 'text-navy-900' }: { label: string; value: number | string; tone?: string }) => (
  <div className="rounded-2xl border border-navy-100 border-t-4 border-t-navy-700 bg-white p-4 shadow-[0_1px_3px_rgba(0,0,128,0.06)]">
    <div className={`text-3xl font-semibold ${tone}`}>{value}</div>
    <div className="mt-1 text-xs uppercase tracking-wide text-slate-500">{label}</div>
  </div>
);

const ICONS = {
  doc: ['M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z', 'M14 3v5h5', 'M9 13h6', 'M9 17h6'],
  mail: ['M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z', 'M3 7.5l9 6 9-6'],
  calendar: ['M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M16 3v4', 'M8 3v4', 'M3 11h18'],
  grid: ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, className = 'h-5 w-5' }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {ICONS[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

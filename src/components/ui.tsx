import type { ReactNode } from 'react';
import { formatRoute, type Route } from '../core/route';

const buttonBase =
  'flex min-h-14 w-full items-center justify-center rounded-2xl px-6 text-center text-lg font-semibold disabled:opacity-50';
export const primaryButton = `${buttonBase} bg-emerald-500 text-slate-950 active:bg-emerald-400`;
export const secondaryButton = `${buttonBase} bg-slate-800 text-slate-100 active:bg-slate-700`;
/** text-base (16px) keeps iPhones from zooming in on focus. */
export const inputClass =
  'block min-h-12 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-base text-slate-50 placeholder:text-slate-500';
export const summaryClass = 'flex min-h-12 cursor-pointer items-center text-slate-300 after:ml-2 after:content-["▾"]';

interface ScreenProps {
  title: string;
  back: { route: Route; label: string };
  children: ReactNode;
  /** Primary actions, kept at the bottom of the screen. */
  actions?: ReactNode;
}

export function Screen({ title, back, children, actions }: ScreenProps) {
  return (
    <>
      <header>
        <a href={formatRoute(back.route)} className="-ml-1 inline-flex min-h-12 items-center pr-4 text-emerald-400">
          ‹ {back.label}
        </a>
        <h1 className="break-words text-2xl font-bold">{title}</h1>
      </header>
      <main className="flex-1 space-y-5 py-4">{children}</main>
      {actions && <div className="bottom-bar sticky bottom-0 space-y-3 bg-slate-950 pt-3">{actions}</div>}
    </>
  );
}

interface FieldProps {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}

export function Field({ label, error, hint, children }: FieldProps) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium text-slate-300">{label}</span>
      {children}
      {hint && <span className="block text-sm text-slate-400">{hint}</span>}
      {error && <span role="alert" className="block text-sm text-red-400">{error}</span>}
    </label>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <p role="alert" className="rounded-xl bg-red-950 p-3 text-red-200">{children}</p>;
}

interface ChipsProps {
  label: string;
  options: string[];
  selected: string[];
  onToggle: (option: string) => void;
}

export function Chips({ label, options, selected, onToggle }: ChipsProps) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const on = selected.includes(option);
        return (
          <button
            key={option}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(option)}
            className={`min-h-12 rounded-full px-4 ${on ? 'bg-emerald-500 font-semibold text-slate-950' : 'bg-slate-800 text-slate-200'}`}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}

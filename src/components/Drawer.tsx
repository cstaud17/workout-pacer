import { useEffect, type ReactNode } from 'react';
import { secondaryButton } from './ui';

interface DrawerProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** A panel over the bottom of the screen, with Close in thumb reach. */
export function Drawer({ title, onClose, children }: DrawerProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  });

  return (
    <div className="fixed inset-0 z-10 flex flex-col justify-end bg-black/60" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="drawer mx-auto flex max-h-[85dvh] w-full max-w-md flex-col rounded-t-3xl bg-slate-900 px-4 pt-4"
      >
        <h2 className="break-words text-xl font-bold">{title}</h2>
        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain py-4">{children}</div>
        <button type="button" className={secondaryButton} onClick={onClose}>Close</button>
      </section>
    </div>
  );
}

import { useEffect, useRef } from 'react';
import { CloseIcon } from './Icons.jsx';

/** Accessible dialog: closes on Escape or backdrop click, focuses its first field. */
export default function Modal({ title, onClose, children, footer }) {
  const panel = useRef(null);

  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    panel.current?.querySelector('input, select, textarea, button')?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <button type="button" className="absolute inset-0 bg-ink/40" onClick={onClose} aria-label="Close dialog" />
      <div ref={panel} className="relative flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-3xl bg-canvas shadow-card sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 id="modal-title" className="text-lg font-semibold">
            {title}
          </h2>
          <button type="button" onClick={onClose} className="rounded-full p-1 hover:bg-sand" aria-label="Close dialog">
            <CloseIcon />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-3 border-t border-line px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
}

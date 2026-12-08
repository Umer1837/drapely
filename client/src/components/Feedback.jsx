import { Link } from 'react-router-dom';
import { useNotify } from '../context/NotifyContext.jsx';
import { CheckIcon, CloseIcon } from './Icons.jsx';

/** Dismissible banner for errors that are not tied to one form field (SDS 7.4). */
export function ErrorBanner() {
  const { banner, dismissBanner } = useNotify();
  if (!banner) return null;
  const isError = banner.tone === 'error';
  return (
    <div className="page pt-4">
      <div
        role={isError ? 'alert' : 'status'}
        className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm ${
          isError ? 'border-danger/30 bg-danger-soft text-danger' : 'border-line bg-surface text-ink'
        }`}
      >
        <p className="flex-1 font-medium">{banner.message}</p>
        <button type="button" onClick={dismissBanner} className="rounded-full p-0.5 hover:bg-black/5" aria-label="Dismiss message">
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function Toasts() {
  const { toasts } = useNotify();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium shadow-card ${
            toast.tone === 'error' ? 'bg-danger text-white' : 'bg-ink text-canvas'
          }`}
        >
          {toast.tone !== 'error' && <CheckIcon className="h-4 w-4" />}
          {toast.message}
        </div>
      ))}
    </div>
  );
}

export function Spinner({ className = 'h-5 w-5', label = 'Loading' }) {
  return (
    <span role="status" className="inline-flex items-center">
      <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
        <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function PageLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-muted">
      <Spinner className="h-7 w-7" />
    </div>
  );
}

export function EmptyState({ title, message, action, actionTo, onAction }) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <p className="text-lg font-semibold">{title}</p>
      {message && <p className="mt-2 max-w-md text-sm text-muted">{message}</p>}
      {action && actionTo && (
        <Link to={actionTo} className="btn-primary mt-6">
          {action}
        </Link>
      )}
      {action && onAction && (
        <button type="button" onClick={onAction} className="btn-primary mt-6">
          {action}
        </button>
      )}
    </div>
  );
}

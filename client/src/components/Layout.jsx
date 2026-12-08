import { Link, Outlet } from 'react-router-dom';
import { ErrorBanner, Toasts } from './Feedback.jsx';
import Header from './Header.jsx';

export default function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-canvas">
        Skip to content
      </a>
      <Header />
      <ErrorBanner />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <footer className="mt-16 border-t border-line">
        <div className="page flex flex-col gap-2 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            <span className="font-semibold tracking-[0.2em] text-ink">DRAPELY</span>
            <span className="ml-3">Discover here. Try it on. Buy directly from the brand.</span>
          </p>
          <p>
            Products, prices and photos come from each brand&apos;s online store. You buy on the brand&apos;s website.{' '}
            <Link to="/catalogue" className="underline hover:text-ink">
              Browse
            </Link>
          </p>
        </div>
      </footer>
      <Toasts />
    </div>
  );
}

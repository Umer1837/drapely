import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useCompare } from '../context/CompareContext.jsx';
import { ChevronIcon, CompareIcon, HeartIcon, UserIcon } from './Icons.jsx';
import SearchBar from './SearchBar.jsx';

const navClass = ({ isActive }) =>
  `inline-flex items-center gap-1.5 rounded-full px-2.5 py-2 text-sm font-medium transition-colors sm:px-3 ${
    isActive ? 'bg-sand text-ink' : 'text-muted hover:text-ink'
  }`;

function AccountMenu() {
  const { user, isAdmin, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (!ref.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!user) {
    return (
      <Link to="/login" className="btn-primary btn-sm whitespace-nowrap">
        <UserIcon className="hidden h-4 w-4 sm:block" />
        Log in
      </Link>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-2 text-sm font-medium hover:border-ink sm:px-3"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${user.fullName}`}
        onClick={() => setOpen((v) => !v)}
      >
        <UserIcon className="h-4 w-4" />
        <span className="hidden max-w-[8rem] truncate sm:inline">{user.fullName.split(' ')[0]}</span>
        <ChevronIcon className="hidden h-4 w-4 sm:block" />
      </button>
      {open && (
        <div role="menu" className="card absolute right-0 z-40 mt-2 w-56 overflow-hidden p-1.5">
          <p className="truncate px-3 py-2 text-xs text-muted">{user.email}</p>
          {isAdmin ? (
            <Link role="menuitem" to="/admin" className="block rounded-lg px-3 py-2 text-sm hover:bg-sand">
              Admin workspace
            </Link>
          ) : (
            <>
              <Link role="menuitem" to="/profile" className="block rounded-lg px-3 py-2 text-sm hover:bg-sand">
                Profile and preferences
              </Link>
              <Link role="menuitem" to="/wishlist" className="block rounded-lg px-3 py-2 text-sm hover:bg-sand">
                My wishlist
              </Link>
            </>
          )}
          <button role="menuitem" type="button" onClick={logout} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-danger hover:bg-danger-soft">
            Log out
          </button>
        </div>
      )}
    </div>
  );
}

/** Shared header on every screen: logo, search bar and account menu (SRS 3.1). */
export default function Header() {
  const { count } = useCompare();
  const { isAdmin } = useAuth();

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/95 backdrop-blur">
      <div className="page flex h-16 items-center gap-2 sm:gap-6">
        <Link to="/" className="shrink-0 text-base font-bold tracking-[0.14em] text-ink sm:text-lg sm:tracking-[0.2em]" aria-label="Drapely home">
          DRAPELY
        </Link>
        <div className="hidden flex-1 md:block">
          <SearchBar compact />
        </div>
        <nav className="ml-auto flex min-w-0 items-center gap-0 sm:gap-1" aria-label="Main">
          <NavLink to="/catalogue" className={navClass}>
            <span className="hidden sm:inline">Catalogue</span>
            <span className="sm:hidden">Shop</span>
          </NavLink>
          <NavLink to="/compare" className={navClass} aria-label={`Compare (${count} selected)`}>
            <CompareIcon className="h-4 w-4" />
            <span className="hidden lg:inline">Compare</span>
            <span className="rounded-full bg-ink px-1.5 text-[11px] font-semibold leading-5 text-canvas">{count}</span>
          </NavLink>
          {isAdmin ? (
            <NavLink to="/admin" className={navClass}>
              Admin
            </NavLink>
          ) : (
            <NavLink to="/wishlist" className={navClass} aria-label="Wishlist">
              <HeartIcon className="h-4 w-4" />
              <span className="hidden lg:inline">Wishlist</span>
            </NavLink>
          )}
          <div className="ml-1">
            <AccountMenu />
          </div>
        </nav>
      </div>
      <div className="page pb-3 md:hidden">
        <SearchBar compact />
      </div>
    </header>
  );
}

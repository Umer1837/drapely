import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { SearchIcon } from './Icons.jsx';

/** Keyword search that opens the Catalogue (FR-16). */
export default function SearchBar({ compact = false, autoFocus = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const currentQuery = location.pathname === '/catalogue' ? params.get('q') ?? '' : '';
  const [text, setText] = useState(currentQuery);

  useEffect(() => setText(currentQuery), [currentQuery]);

  const submit = (event) => {
    event.preventDefault();
    const q = text.trim();
    const next = new URLSearchParams(location.pathname === '/catalogue' ? params : undefined);
    if (q) next.set('q', q);
    else next.delete('q');
    next.delete('page');
    navigate(`/catalogue?${next.toString()}`);
  };

  return (
    <form role="search" onSubmit={submit} className="relative w-full">
      <label htmlFor={compact ? 'search-compact' : 'search-hero'} className="sr-only">
        Search for clothes, brands or styles
      </label>
      <SearchIcon className={`pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted ${compact ? 'h-4 w-4' : 'h-5 w-5'}`} />
      <input
        id={compact ? 'search-compact' : 'search-hero'}
        type="search"
        value={text}
        autoFocus={autoFocus}
        onChange={(event) => setText(event.target.value)}
        placeholder={compact ? 'Search clothes, brands and more' : 'Search for clothes, brands or styles'}
        maxLength={100}
        className={`w-full rounded-full border border-line bg-surface text-ink placeholder:text-muted focus:border-ink focus:outline-none focus:ring-1 focus:ring-ink ${
          compact ? 'py-2 pl-10 pr-4 text-sm' : 'py-4 pl-12 pr-32 text-base'
        }`}
      />
      {!compact && (
        <button type="submit" className="btn-primary absolute right-2 top-1/2 -translate-y-1/2">
          Search
        </button>
      )}
    </form>
  );
}

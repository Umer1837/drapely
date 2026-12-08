import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { catalogueApi } from '../api/drapely.js';
import { EmptyState } from '../components/Feedback.jsx';
import FilterSidebar from '../components/FilterSidebar.jsx';
import { CloseIcon, FilterIcon } from '../components/Icons.jsx';
import Pagination from '../components/Pagination.jsx';
import { ProductGrid } from '../components/ProductCard.jsx';
import { MAX_COMPARE, useCompare } from '../context/CompareContext.jsx';
import { useNotify } from '../context/NotifyContext.jsx';

const PRICE_ERROR = 'Minimum price cannot exceed maximum price.';
const LIST_KEYS = ['brand', 'category', 'size', 'colour', 'season', 'occasion'];

function readFilters(params) {
  const list = (key) =>
    (params.get(key) ?? '')
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
  const ints = (key) => list(key).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  return {
    q: params.get('q') ?? '',
    brand: ints('brand'),
    category: ints('category'),
    gender: params.get('gender') ?? '',
    size: list('size'),
    minPrice: params.get('minPrice') ?? '',
    maxPrice: params.get('maxPrice') ?? '',
    colour: list('colour'),
    season: list('season'),
    occasion: list('occasion'),
    sale: params.get('sale') === '1',
    sort: params.get('sort') ?? 'newest',
    page: Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1),
  };
}

function priceErrorOf(filters) {
  const { minPrice, maxPrice } = filters;
  if (minPrice !== '' && maxPrice !== '' && Number(minPrice) > Number(maxPrice)) return PRICE_ERROR;
  return null;
}

/** UI-03 Catalogue: filter sidebar, sort menu, product grid and pagination (UC-03). */
export default function CataloguePage() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => readFilters(params), [params]);
  const [options, setOptions] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { showError } = useNotify();
  const compare = useCompare();
  const priceError = priceErrorOf(filters);

  useEffect(() => {
    catalogueApi.filters().then(setOptions).catch(showError);
  }, [showError]);

  // FR-20: any change to the URL re-queries without reloading the page.
  const queryKey = params.toString();
  useEffect(() => {
    if (priceError) {
      setLoading(false);
      return undefined; // UC-03 2a: the query is not run
    }
    const controller = new AbortController();
    setLoading(true);
    const query = {
      q: filters.q,
      brand: filters.brand,
      category: filters.category,
      gender: filters.gender,
      size: filters.size,
      minPrice: filters.minPrice,
      maxPrice: filters.maxPrice,
      colour: filters.colour,
      season: filters.season,
      occasion: filters.occasion,
      sale: filters.sale ? '1' : '',
      sort: filters.sort,
      page: filters.page,
    };
    catalogueApi
      .search(query, controller.signal)
      .then((data) => {
        setResult(data);
        setLoading(false);
      })
      .catch((error) => {
        if (error.name === 'AbortError') return;
        setLoading(false);
        showError(error);
      });
    return () => controller.abort();
    // filters is derived from queryKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey, priceError, showError]);

  const updateFilters = useCallback(
    (changes) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            const text = Array.isArray(value) ? value.join(',') : String(value ?? '');
            if (text === '') next.delete(key);
            else next.set(key, text);
          }
          if (!('page' in changes)) next.delete('page');
          return next;
        },
        { replace: !('page' in changes) },
      );
    },
    [setParams],
  );

  const clearFilters = useCallback(() => {
    setParams(filters.q ? { q: filters.q } : {});
  }, [setParams, filters.q]);

  const changePage = (page) => {
    updateFilters({ page });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeCount =
    LIST_KEYS.reduce((sum, key) => sum + filters[key].length, 0) +
    (filters.gender ? 1 : 0) +
    (filters.minPrice ? 1 : 0) +
    (filters.maxPrice ? 1 : 0) +
    (filters.sale ? 1 : 0);

  const from = result && result.total > 0 ? (result.page - 1) * result.pageSize + 1 : 0;
  const to = result ? Math.min(result.page * result.pageSize, result.total) : 0;

  const sidebar = (
    <FilterSidebar options={options} filters={filters} onChange={updateFilters} onClear={clearFilters} priceError={priceError} />
  );

  return (
    <div className="page py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Catalogue</h1>
          {filters.q && (
            <p className="mt-1 text-sm text-muted">
              Results for <span className="font-medium text-ink">&ldquo;{filters.q}&rdquo;</span>{' '}
              <button type="button" className="underline hover:text-ink" onClick={() => updateFilters({ q: '' })}>
                clear search
              </button>
            </p>
          )}
        </div>
      </div>

      <div className="mt-6 flex gap-8">
        <aside className="hidden w-64 shrink-0 lg:block" aria-label="Filters">
          {sidebar}
        </aside>

        <section className="min-w-0 flex-1" aria-label="Products">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted" aria-live="polite">
              {loading && !result ? 'Loading products...' : `Showing ${from}-${to} of ${result?.total ?? 0} products`}
            </p>
            <div className="flex items-center gap-2">
              <button type="button" className="btn-secondary btn-sm lg:hidden" onClick={() => setDrawerOpen(true)}>
                <FilterIcon className="h-4 w-4" />
                Filters{activeCount > 0 ? ` (${activeCount})` : ''}
              </button>
              <label htmlFor="sort" className="sr-only">
                Sort by
              </label>
              <select id="sort" className="input w-auto py-1.5 text-sm" value={filters.sort} onChange={(e) => updateFilters({ sort: e.target.value })}>
                <option value="newest">Sort: Newest</option>
                <option value="price_asc">Price: low to high</option>
                <option value="price_desc">Price: high to low</option>
                <option value="discount">Biggest discount</option>
              </select>
            </div>
          </div>

          {priceError ? (
            <EmptyState title={PRICE_ERROR} message="Change the price range to see products." />
          ) : !loading && result?.total === 0 ? (
            <EmptyState title="No products match your filters." message="Try removing a filter or searching for something else." action="Clear filters" onAction={clearFilters} />
          ) : (
            <div className={loading && result ? 'opacity-60 transition-opacity' : ''}>
              <ProductGrid products={result?.items ?? []} loading={loading && !result} skeletonCount={12} />
            </div>
          )}

          {result && !priceError && <Pagination page={result.page} totalPages={result.totalPages} onChange={changePage} />}
        </section>
      </div>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <button type="button" className="absolute inset-0 bg-ink/40" aria-label="Close filters" onClick={() => setDrawerOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[min(22rem,90vw)] flex-col bg-canvas shadow-card">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <p className="font-semibold">Filters</p>
              <button type="button" className="rounded-full p-1 hover:bg-sand" onClick={() => setDrawerOpen(false)} aria-label="Close filters">
                <CloseIcon />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5">{sidebar}</div>
            <div className="border-t border-line p-4">
              <button type="button" className="btn-primary w-full" onClick={() => setDrawerOpen(false)}>
                Show {result?.total ?? 0} products
              </button>
            </div>
          </div>
        </div>
      )}

      {compare.count > 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-20 flex justify-center px-4 sm:bottom-6">
          <Link to="/compare" className="btn-primary pointer-events-auto shadow-card">
            Compare selected ({compare.count} of {MAX_COMPARE})
          </Link>
        </div>
      )}
    </div>
  );
}

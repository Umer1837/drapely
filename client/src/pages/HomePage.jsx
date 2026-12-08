import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { catalogueApi } from '../api/drapely.js';
import { SparkleIcon } from '../components/Icons.jsx';
import { ProductGrid } from '../components/ProductCard.jsx';
import SearchBar from '../components/SearchBar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotify } from '../context/NotifyContext.jsx';

const HEADINGS = {
  preferences: { title: 'Recommended for you', note: 'Picked from your saved sizes, budget and style preferences.' },
  'newest-fallback': { title: 'New arrivals', note: 'Nothing matches your preferences right now, so here is what is new.' },
  newest: { title: 'New arrivals', note: 'The latest pieces from every brand.' },
};

/** UI-01 Home: search bar, brand strip, recommended or newest products. */
export default function HomePage() {
  const { user, isCustomer } = useAuth();
  const { showError } = useNotify();
  const [brands, setBrands] = useState([]);
  const [recommendations, setRecommendations] = useState(null);

  useEffect(() => {
    catalogueApi
      .brands()
      .then((data) => setBrands(data.items))
      .catch(showError);
  }, [showError]);

  useEffect(() => {
    setRecommendations(null);
    catalogueApi.recommendations().then(setRecommendations).catch(showError);
  }, [user?.id, showError]);

  const heading = HEADINGS[recommendations?.strategy] ?? HEADINGS.newest;

  return (
    <div>
      <section className="border-b border-line bg-gradient-to-b from-sand/70 to-canvas">
        <div className="page py-14 sm:py-20">
          <p className="eyebrow">{brands.length || 'Many'} brands, one place</p>
          <h1 className="mt-3 max-w-3xl text-4xl font-semibold leading-tight sm:text-5xl">
            Find clothes from every brand <span className="text-accent">in one place</span>
          </h1>
          <p className="mt-4 max-w-2xl text-base text-muted sm:text-lg">
            Search, filter and compare across brands, save what you like, and preview an outfit on your own photo before you buy.
          </p>
          <div className="mt-8 max-w-2xl">
            <SearchBar />
          </div>
        </div>
      </section>

      <section className="page py-10" aria-labelledby="brands-heading">
        <h2 id="brands-heading" className="eyebrow">
          Brands, all in one place
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {brands.length === 0
            ? Array.from({ length: 10 }, (_, i) => <div key={i} className="skeleton h-14" />)
            : brands.map((brand) => (
                <Link
                  key={brand.id}
                  to={`/catalogue?brand=${brand.id}`}
                  className="flex h-14 items-center justify-center rounded-xl border border-line bg-surface px-3 text-center text-sm font-semibold tracking-wide hover:border-ink"
                >
                  {brand.name}
                </Link>
              ))}
        </div>
      </section>

      <section className="page pb-6" aria-labelledby="recommended-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="recommended-heading" className="text-2xl font-semibold">
              {heading.title}
            </h2>
            <p className="mt-1 text-sm text-muted">{heading.note}</p>
          </div>
          <Link to="/catalogue" className="btn-secondary btn-sm">
            View all products
          </Link>
        </div>
        {!user && (
          <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-accent/20 bg-accent-soft px-4 py-3 text-sm">
            <SparkleIcon className="h-5 w-5 text-accent" />
            <p className="flex-1">Create a free account to get picks in your size and budget, keep a wishlist and try clothes on your photo.</p>
            <Link to="/login?mode=register" className="btn-accent btn-sm">
              Sign up
            </Link>
          </div>
        )}
        {isCustomer && recommendations?.strategy !== 'preferences' && recommendations && (
          <p className="mt-4 text-sm text-muted">
            <Link to="/profile" className="font-medium text-ink underline">
              Set your preferences
            </Link>{' '}
            to get personal recommendations.
          </p>
        )}
        <div className="mt-6">
          <ProductGrid products={recommendations?.items ?? []} loading={!recommendations} skeletonCount={8} />
        </div>
      </section>
    </div>
  );
}

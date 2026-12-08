import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { catalogueApi } from '../api/drapely.js';
import BuyOnBrandButton from '../components/BuyOnBrandButton.jsx';
import { EmptyState, PageLoader } from '../components/Feedback.jsx';
import { CloseIcon } from '../components/Icons.jsx';
import { MAX_COMPARE, useCompare } from '../context/CompareContext.jsx';
import { useNotify } from '../context/NotifyContext.jsx';
import Price from '../components/Price.jsx';
import { sizedImage, titleCase } from '../utils/format.js';

const ROWS = [
  ['Brand', (p) => p.brandName],
  ['Price', (p) => <Price product={p} />],
  ['Category', (p) => p.categoryName],
  ['Colour', (p) => titleCase(p.colour) || '-'],
  ['Season', (p) => titleCase(p.season) || '-'],
  ['Occasion', (p) => titleCase(p.occasion) || '-'],
  ['Sizes', (p) => (p.sizes.length ? p.sizes.join(' / ') : '-')],
];

/** UI-05 Compare: side-by-side table of up to 4 products (FR-25, FR-26). */
export default function ComparePage() {
  const compare = useCompare();
  const { showError, toast } = useNotify();
  const [products, setProducts] = useState(null);
  const idsKey = compare.ids.join(',');

  useEffect(() => {
    if (compare.ids.length === 0) {
      setProducts([]);
      return;
    }
    let cancelled = false;
    catalogueApi
      .compare(compare.ids)
      .then((data) => {
        if (cancelled) return;
        setProducts(data.items);
        if (data.missing.length > 0) {
          compare.removeMany(data.missing);
          toast('A product that is no longer available was removed.');
        }
      })
      .catch((error) => !cancelled && showError(error));
    return () => {
      cancelled = true;
    };
    // Re-fetch only when the list of ids changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  if (products === null) return <PageLoader />;

  const ordered = compare.ids.map((id) => products.find((p) => p.id === id)).filter(Boolean);

  return (
    <div className="page py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">Compare</h1>
          <p className="mt-1 text-sm text-muted">
            {ordered.length} of {MAX_COMPARE} products selected
          </p>
        </div>
        {ordered.length > 0 && (
          <button type="button" className="btn-ghost btn-sm" onClick={compare.clear}>
            Clear all
          </button>
        )}
      </div>

      {ordered.length === 0 ? (
        <div className="mt-8">
          <EmptyState title="Add products to compare" message={`Tick "Compare" on up to ${MAX_COMPARE} products to see them side by side.`} action="Browse the catalogue" actionTo="/catalogue" />
        </div>
      ) : (
        <div className="card relative mt-8 overflow-x-auto">
          <table className="table-base min-w-[640px] table-fixed">
            <caption className="sr-only">Product comparison</caption>
            <thead>
              <tr>
                <th scope="col" className="w-32">
                  <span className="sr-only">Attribute</span>
                </th>
                {ordered.map((product) => (
                  <th key={product.id} scope="col" className="normal-case tracking-normal">
                    <div className="flex items-start justify-between gap-2">
                      <Link to={`/products/${product.id}`} className="text-sm font-semibold normal-case tracking-normal text-ink hover:underline">
                        {product.name}
                      </Link>
                      <button type="button" onClick={() => compare.remove(product.id)} className="rounded-full p-1 text-muted hover:bg-sand hover:text-ink" aria-label={`Remove ${product.name} from comparison`}>
                        <CloseIcon className="h-4 w-4" />
                      </button>
                    </div>
                  </th>
                ))}
                {ordered.length < MAX_COMPARE && <th scope="col" className="w-40" />}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted">
                  Image
                </th>
                {ordered.map((product) => (
                  <td key={product.id}>
                    <Link to={`/products/${product.id}`}>
                      <img src={sizedImage(product.images[0], 400)} alt={product.name} className="aspect-[2/3] w-full max-w-[180px] rounded-xl object-cover object-top" />
                    </Link>
                  </td>
                ))}
                {ordered.length < MAX_COMPARE && (
                  <td rowSpan={ROWS.length + 2} style={{ verticalAlign: 'top' }}>
                    <Link to="/catalogue" className="flex aspect-[2/3] max-w-[160px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-line text-center text-sm text-muted hover:border-ink hover:text-ink">
                      <span className="text-2xl">+</span>
                      Add a product
                    </Link>
                  </td>
                )}
              </tr>
              {ROWS.map(([label, render]) => (
                <tr key={label}>
                  <th scope="row" className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted">
                    {label}
                  </th>
                  {ordered.map((product) => (
                    <td key={product.id}>{render(product)}</td>
                  ))}
                </tr>
              ))}
              <tr>
                <th scope="row">
                  <span className="sr-only">Buy</span>
                </th>
                {ordered.map((product) => (
                  <td key={product.id}>
                    <BuyOnBrandButton product={product} className="btn-primary btn-sm" label="Buy on brand" />
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

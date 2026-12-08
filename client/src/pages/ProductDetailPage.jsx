import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { catalogueApi, wishlistApi } from '../api/drapely.js';
import BuyOnBrandButton from '../components/BuyOnBrandButton.jsx';
import { EmptyState, PageLoader } from '../components/Feedback.jsx';
import { CloseIcon, CompareIcon, HeartIcon, SparkleIcon } from '../components/Icons.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useCompare } from '../context/CompareContext.jsx';
import { useNotify } from '../context/NotifyContext.jsx';
import Price from '../components/Price.jsx';
import { sizedImage, titleCase } from '../utils/format.js';

function ImageGallery({ images, name }) {
  const [active, setActive] = useState(0);
  useEffect(() => setActive(0), [images]);
  return (
    <div>
      <div className="overflow-hidden rounded-3xl bg-sand">
        <img
          src={sizedImage(images[active], 1100)}
          alt={`${name}, image ${active + 1} of ${images.length}`}
          className="aspect-[2/3] w-full object-cover object-top"
        />
      </div>
      {images.length > 1 && (
        <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-6 sm:gap-3">
          {images.map((src, index) => (
            <button
              key={src}
              type="button"
              onClick={() => setActive(index)}
              aria-label={`Show image ${index + 1}`}
              aria-pressed={index === active}
              className={`overflow-hidden rounded-xl border-2 ${index === active ? 'border-ink' : 'border-transparent hover:border-line'}`}
            >
              <img src={sizedImage(src, 200)} alt="" loading="lazy" className="aspect-[2/3] w-full object-cover object-top" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** FR-15: the brand's size chart for this category, in a drawer. */
function SizeChartDrawer({ chart, brandName, selectedSize, onClose }) {
  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="size-chart-title">
      <button type="button" className="absolute inset-0 bg-ink/40" onClick={onClose} aria-label="Close size chart" />
      <div className="absolute inset-y-0 right-0 flex w-[min(28rem,100vw)] flex-col bg-canvas shadow-card">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 id="size-chart-title" className="font-semibold">
            {brandName} size chart
          </h2>
          <button type="button" className="rounded-full p-1 hover:bg-sand" onClick={onClose} aria-label="Close size chart">
            <CloseIcon />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">
          {chart ? (
            <>
              <p className="mb-3 text-sm text-muted">Body measurements in {chart.unit}.</p>
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th scope="col">Size</th>
                      {chart.columns.map((column) => (
                        <th key={column} scope="col">
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {chart.rows.map((row) => (
                      <tr key={row.size} className={row.size === selectedSize ? 'bg-accent-soft' : ''}>
                        <th scope="row" className="px-4 py-3 font-semibold">
                          {row.size}
                        </th>
                        {row.values.map((value, index) => (
                          <td key={chart.columns[index]}>{value}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="rounded-xl bg-sand px-4 py-6 text-center text-sm text-muted">Size chart not available</p>
          )}
        </div>
      </div>
    </div>
  );
}

/** UI-04 Product Detail: the hub of the application (SDS 7.2). */
export default function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isCustomer, isAdmin } = useAuth();
  const { toast, showError } = useNotify();
  const compare = useCompare();
  const [product, setProduct] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [size, setSize] = useState(null);
  const [chartOpen, setChartOpen] = useState(false);
  const [inWishlist, setInWishlist] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setProduct(null);
    setNotFound(false);
    setSize(null);
    catalogueApi
      .product(id)
      .then((data) => !cancelled && setProduct(data))
      .catch((error) => {
        if (cancelled) return;
        if (error.status === 404 || error.status === 400) setNotFound(true);
        else showError(error);
      });
    return () => {
      cancelled = true;
    };
  }, [id, showError]);

  useEffect(() => {
    if (!isCustomer || !product) return;
    wishlistApi
      .list()
      .then((data) => setInWishlist(data.productIds.includes(product.id)))
      .catch(() => {});
  }, [isCustomer, product]);

  if (notFound) {
    return (
      <div className="page py-12">
        <EmptyState title="This product is no longer available." message="It may have been removed by the brand." action="Browse the catalogue" actionTo="/catalogue" />
      </div>
    );
  }
  if (!product) return <PageLoader />;

  const loginFirst = () => navigate(`/login?next=${encodeURIComponent(`/products/${product.id}`)}`);

  // FR-27: a Guest who tries is sent to Login.
  const addToWishlist = async () => {
    if (!user) return loginFirst();
    setSaving(true);
    try {
      await wishlistApi.add(product.id);
      setInWishlist(true);
      toast('Added to your wishlist');
    } catch (error) {
      if (error.code === 'CONFLICT') setInWishlist(true);
      toast(error.message, 'error'); // "Already in your wishlist." (FR-28)
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  const toggleCompare = () => {
    if (compare.has(product.id)) {
      compare.remove(product.id);
      toast('Removed from comparison');
      return;
    }
    const result = compare.add(product.id);
    if (result.ok) toast(`Added to comparison (${compare.count + 1} of 4)`);
    else toast(result.message, 'error');
  };

  const tryOn = () => (user ? navigate(`/try-on/${product.id}`) : loginFirst());
  const meta = [product.categoryName, titleCase(product.colour), titleCase(product.season), titleCase(product.occasion)].filter(Boolean);

  return (
    <div className="page py-8">
      <nav className="text-sm text-muted" aria-label="Breadcrumb">
        <Link to="/catalogue" className="hover:text-ink">
          Catalogue
        </Link>
        <span className="mx-2">/</span>
        <Link to={`/catalogue?brand=${product.brandId}`} className="hover:text-ink">
          {product.brandName}
        </Link>
        <span className="mx-2">/</span>
        <span className="text-ink">{product.name}</span>
      </nav>

      <div className="mt-6 grid gap-10 lg:grid-cols-2">
        <ImageGallery images={product.images} name={product.name} />

        <div>
          <Link to={`/catalogue?brand=${product.brandId}`} className="eyebrow hover:text-ink">
            {product.brandName}
          </Link>
          <h1 className="mt-2 text-3xl font-semibold">{product.name}</h1>
          <Price product={product} size="lg" className="mt-3" />
          <p className="mt-3 text-sm text-muted">{meta.join(' · ')}</p>

          <div className="mt-6">
            <h2 className="text-sm font-semibold">Description</h2>
            <p className="mt-2 whitespace-pre-line leading-relaxed text-muted">{product.description || 'No description provided by the brand.'}</p>
          </div>

          <div className="mt-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Select size</h2>
              <button type="button" className="text-sm font-medium underline hover:text-accent" onClick={() => setChartOpen(true)}>
                Size chart
              </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Available sizes">
              {product.sizes.length === 0 && <p className="text-sm text-muted">Sizes not listed by the brand.</p>}
              {product.sizes.map((label) => (
                <button key={label} type="button" aria-pressed={size === label} onClick={() => setSize(size === label ? null : label)} className={`chip h-10 min-w-[3rem] text-sm ${size === label ? 'chip-active' : ''}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-8 space-y-3">
            {!isAdmin && (
              <button type="button" className="btn-primary w-full py-3" onClick={tryOn}>
                <SparkleIcon className="h-4 w-4" />
                Try it on
              </button>
            )}
            <div className="grid grid-cols-2 gap-3">
              <button type="button" className="btn-secondary" onClick={toggleCompare} aria-pressed={compare.has(product.id)}>
                <CompareIcon className="h-4 w-4" />
                {compare.has(product.id) ? 'In comparison' : 'Compare'}
              </button>
              {!isAdmin && (
                <button type="button" className="btn-secondary" onClick={addToWishlist} disabled={saving || inWishlist} aria-pressed={inWishlist}>
                  <HeartIcon filled={inWishlist} className={`h-4 w-4 ${inWishlist ? 'text-accent' : ''}`} />
                  {inWishlist ? 'In wishlist' : 'Add to wishlist'}
                </button>
              )}
            </div>
            <BuyOnBrandButton product={product} className="btn-accent w-full py-3" />
            <p className="text-center text-xs text-muted">You will check out on the {product.brandName} website.</p>
          </div>
        </div>
      </div>

      {chartOpen && <SizeChartDrawer chart={product.sizeChart} brandName={product.brandName} selectedSize={size} onClose={() => setChartOpen(false)} />}
    </div>
  );
}

import { Link } from 'react-router-dom';
import { useCompare } from '../context/CompareContext.jsx';
import { useNotify } from '../context/NotifyContext.jsx';
import { sizedImage } from '../utils/format.js';
import Price from './Price.jsx';

/** FR-12: main image, product name, brand name, price and currency. */
export default function ProductCard({ product, showCompare = true, footer = null }) {
  const compare = useCompare();
  const { toast } = useNotify();
  const selected = compare.has(product.id);

  const toggleCompare = () => {
    if (selected) {
      compare.remove(product.id);
      return;
    }
    const result = compare.add(product.id);
    if (!result.ok) toast(result.message, 'error');
  };

  return (
    <article className="group flex flex-col">
      <Link to={`/products/${product.id}`} className="relative block overflow-hidden rounded-2xl bg-sand">
        <img
          src={sizedImage(product.image, 600)}
          alt={`${product.name} by ${product.brandName}`}
          loading="lazy"
          className="aspect-[2/3] w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {product.discountPercent > 0 && (
          <span className="absolute left-2 top-2 rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-white">
            -{product.discountPercent}%
          </span>
        )}
      </Link>
      <div className="mt-3 flex flex-1 flex-col">
        <p className="eyebrow truncate">{product.brandName}</p>
        <Link to={`/products/${product.id}`} className="mt-1 line-clamp-2 text-sm font-medium leading-snug hover:underline">
          {product.name}
        </Link>
        <Price product={product} className="mt-1" />
        {showCompare && (
          <label className="mt-2 inline-flex w-fit cursor-pointer items-center gap-2 text-xs text-muted hover:text-ink">
            <input type="checkbox" checked={selected} onChange={toggleCompare} className="h-4 w-4 rounded border-line accent-ink" />
            Compare
          </label>
        )}
        {footer}
      </div>
    </article>
  );
}

/** 2 columns on phones (as fashion stores do), 3 from 1024 px, 4 from 1280 px. */
const GRID = 'grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-3 xl:grid-cols-4';

export function ProductGrid({ products, loading = false, skeletonCount = 8, renderFooter, showCompare = true }) {
  if (loading) {
    return (
      <div className={GRID} aria-busy="true">
        {Array.from({ length: skeletonCount }, (_, i) => (
          <div key={i}>
            <div className="skeleton aspect-[2/3] w-full" />
            <div className="skeleton mt-3 h-3 w-1/3" />
            <div className="skeleton mt-2 h-4 w-3/4" />
            <div className="skeleton mt-2 h-4 w-1/4" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className={GRID}>
      {products.map((product) => (
        <ProductCard key={product.id} product={product} showCompare={showCompare} footer={renderFooter?.(product)} />
      ))}
    </div>
  );
}

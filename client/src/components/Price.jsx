import { formatPrice } from '../utils/format.js';

/** Current price, plus the original price and percentage off when the brand has a discount. */
export default function Price({ product, size = 'sm', className = '' }) {
  const onSale = product.originalPrice && product.originalPrice > product.price;
  const sizes = { sm: 'text-sm', lg: 'text-2xl' };
  return (
    <p className={`flex flex-wrap items-baseline gap-x-2 gap-y-0.5 ${sizes[size]} ${className}`}>
      <span className="price">{formatPrice(product.price, product.currency)}</span>
      {onSale && (
        <>
          <span className={`text-muted line-through ${size === 'lg' ? 'text-base' : 'text-xs'}`}>
            <span className="sr-only">was </span>
            {formatPrice(product.originalPrice, product.currency)}
          </span>
          <span className={`font-semibold text-success ${size === 'lg' ? 'text-sm' : 'text-xs'}`}>{product.discountPercent}% off</span>
        </>
      )}
    </p>
  );
}

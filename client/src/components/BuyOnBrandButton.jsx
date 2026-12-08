import { catalogueApi } from '../api/drapely.js';
import { ExternalIcon } from './Icons.jsx';

/**
 * FR-40: opens the brand's product page in a new tab. The click is counted
 * in the background (FR-41) without delaying the navigation.
 */
export default function BuyOnBrandButton({ product, className = 'btn-secondary w-full', label }) {
  const record = () => {
    catalogueApi.recordRedirect(product.id).catch(() => {});
  };
  return (
    <a href={product.productUrl} target="_blank" rel="noopener noreferrer" onClick={record} onAuxClick={record} className={className}>
      {label ?? `Buy on ${product.brandName}`}
      <ExternalIcon className="h-4 w-4" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

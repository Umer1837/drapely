import { useEffect, useState } from 'react';
import { wishlistApi } from '../api/drapely.js';
import { EmptyState } from '../components/Feedback.jsx';
import { ProductGrid } from '../components/ProductCard.jsx';
import { useNotify } from '../context/NotifyContext.jsx';

/** UI-06 Wishlist: saved products with a remove option (FR-29). */
export default function WishlistPage() {
  const [items, setItems] = useState(null);
  const { showError, toast } = useNotify();

  useEffect(() => {
    wishlistApi
      .list()
      .then((data) => setItems(data.items))
      .catch((error) => {
        setItems([]);
        showError(error);
      });
  }, [showError]);

  const remove = async (product) => {
    try {
      await wishlistApi.remove(product.id);
      setItems((list) => list.filter((p) => p.id !== product.id));
      toast('Removed from your wishlist');
    } catch (error) {
      showError(error);
    }
  };

  return (
    <div className="page py-8">
      <h1 className="text-3xl font-semibold">My wishlist</h1>
      <p className="mt-1 text-sm text-muted">{items ? `${items.length} saved ${items.length === 1 ? 'product' : 'products'}` : 'Loading...'}</p>
      <div className="mt-8">
        {items && items.length === 0 ? (
          <EmptyState title="Your wishlist is empty" message="Save products you like and they will wait for you here." action="Browse the catalogue" actionTo="/catalogue" />
        ) : (
          <ProductGrid
            products={items ?? []}
            loading={!items}
            renderFooter={(product) => (
              <button type="button" className="btn-ghost btn-sm mt-2 w-fit px-0 text-danger hover:bg-transparent hover:underline" onClick={() => remove(product)}>
                Remove
              </button>
            )}
          />
        )}
      </div>
    </div>
  );
}

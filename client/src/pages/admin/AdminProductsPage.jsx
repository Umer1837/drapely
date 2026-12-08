import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '../../api/drapely.js';
import { EmptyState, PageLoader, Spinner } from '../../components/Feedback.jsx';
import Modal from '../../components/Modal.jsx';
import Pagination from '../../components/Pagination.jsx';
import { useNotify } from '../../context/NotifyContext.jsx';
import { formatPrice, sizedImage, titleCase } from '../../utils/format.js';

const SEASONS = ['', 'summer', 'winter', 'spring', 'autumn', 'all-season'];

function ProductEditor({ product, categories, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: product.name,
    description: product.description ?? '',
    price: String(product.price),
    originalPrice: product.originalPrice === null ? '' : String(product.originalPrice),
    currency: product.currency,
    categoryId: String(product.categoryId),
    colour: product.colour ?? '',
    season: product.season ?? '',
    occasion: product.occasion ?? '',
    productUrl: product.productUrl,
    isActive: product.isActive,
  });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));
  const invalid = (key) => (error?.hasField?.(key) ? 'input-error' : '');

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const saved = await adminApi.updateProduct(product.id, {
        ...form,
        price: form.price === '' ? null : Number(form.price),
        originalPrice: form.originalPrice === '' ? null : Number(form.originalPrice),
        categoryId: Number(form.categoryId),
      });
      onSaved(saved);
    } catch (err) {
      setError(err);
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Edit product"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn-primary" onClick={save} disabled={saving}>
            {saving && <Spinner className="h-4 w-4" />}
            Save changes
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="p-name" className="label">
            Name
          </label>
          <input id="p-name" className={`input ${invalid('name')}`} value={form.name} onChange={set('name')} maxLength={200} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="p-desc" className="label">
            Description
          </label>
          <textarea id="p-desc" rows={3} className="input" value={form.description} onChange={set('description')} maxLength={5000} />
        </div>
        <div>
          <label htmlFor="p-price" className="label">
            Price
          </label>
          <input id="p-price" type="number" min="0" className={`input ${invalid('price')}`} value={form.price} onChange={set('price')} />
        </div>
        <div>
          <label htmlFor="p-original" className="label">
            Original price <span className="font-normal text-muted">(before discount)</span>
          </label>
          <input
            id="p-original"
            type="number"
            min="0"
            placeholder="Not on sale"
            className={`input ${invalid('originalPrice')}`}
            value={form.originalPrice}
            onChange={set('originalPrice')}
          />
        </div>
        <div>
          <label htmlFor="p-currency" className="label">
            Currency
          </label>
          <input id="p-currency" className={`input uppercase ${invalid('currency')}`} value={form.currency} onChange={set('currency')} maxLength={3} />
        </div>
        <div>
          <label htmlFor="p-category" className="label">
            Category (reclassify)
          </label>
          <select id="p-category" className={`input ${invalid('categoryId')}`} value={form.categoryId} onChange={set('categoryId')}>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name} ({category.gender})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="p-colour" className="label">
            Colour
          </label>
          <input id="p-colour" className="input" value={form.colour} onChange={set('colour')} maxLength={40} />
        </div>
        <div>
          <label htmlFor="p-season" className="label">
            Season
          </label>
          <select id="p-season" className="input" value={form.season} onChange={set('season')}>
            {SEASONS.map((season) => (
              <option key={season} value={season}>
                {season ? titleCase(season) : 'Not set'}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="p-occasion" className="label">
            Occasion
          </label>
          <input id="p-occasion" className="input" value={form.occasion} onChange={set('occasion')} maxLength={40} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="p-url" className="label">
            Brand product URL
          </label>
          <input id="p-url" type="url" className={`input ${invalid('productUrl')}`} value={form.productUrl} onChange={set('productUrl')} />
        </div>
        <label className="flex items-center gap-2.5 text-sm sm:col-span-2">
          <input type="checkbox" className="h-4 w-4 accent-ink" checked={form.isActive} onChange={set('isActive')} />
          Visible to shoppers
        </label>
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error.message}
        </p>
      )}
    </Modal>
  );
}

/** UI-10 Products: edit, reclassify or remove (FR-44). */
export default function AdminProductsPage() {
  const { showError, toast } = useNotify();
  const [brands, setBrands] = useState([]);
  const [categories, setCategories] = useState([]);
  const [query, setQuery] = useState({ brandId: '', q: '', status: '', page: 1 });
  const [search, setSearch] = useState('');
  const [result, setResult] = useState(null);
  const [editing, setEditing] = useState(null);

  useEffect(() => {
    Promise.all([adminApi.brands(), adminApi.categories()])
      .then(([b, c]) => {
        setBrands(b.items);
        setCategories(c.items);
      })
      .catch(showError);
  }, [showError]);

  const load = useCallback(() => {
    adminApi.products(query).then(setResult).catch(showError);
  }, [query, showError]);
  useEffect(load, [load]);

  useEffect(() => {
    const timer = setTimeout(() => setQuery((current) => (current.q === search ? current : { ...current, q: search, page: 1 })), 350);
    return () => clearTimeout(timer);
  }, [search]);

  const setFilter = (key) => (event) => setQuery((current) => ({ ...current, [key]: event.target.value, page: 1 }));

  const toggle = async (product) => {
    try {
      if (product.isActive) {
        await adminApi.removeProduct(product.id);
        toast('Product removed from the catalogue');
      } else {
        await adminApi.updateProduct(product.id, { isActive: true });
        toast('Product restored');
      }
      load();
    } catch (error) {
      showError(error);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold">Products</h1>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <label htmlFor="admin-search" className="sr-only">
            Search products
          </label>
          <input id="admin-search" type="search" className="input" placeholder="Search by product name" value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        <div>
          <label htmlFor="admin-brand" className="sr-only">
            Brand
          </label>
          <select id="admin-brand" className="input" value={query.brandId} onChange={setFilter('brandId')}>
            <option value="">All brands</option>
            {brands.map((brand) => (
              <option key={brand.id} value={brand.id}>
                {brand.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="admin-status" className="sr-only">
            Status
          </label>
          <select id="admin-status" className="input" value={query.status} onChange={setFilter('status')}>
            <option value="">Any status</option>
            <option value="active">Visible</option>
            <option value="inactive">Removed / inactive</option>
          </select>
        </div>
      </div>

      {!result ? (
        <PageLoader />
      ) : result.items.length === 0 ? (
        <EmptyState title="No products found" message="Try another search or brand." />
      ) : (
        <>
          <p className="text-sm text-muted">{result.total} products</p>
          <div className="card overflow-x-auto">
            <table className="table-base min-w-[760px]">
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Category</th>
                  <th scope="col" className="text-right">
                    Price
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col" className="text-right">
                    Clicks
                  </th>
                  <th scope="col" className="text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((product) => (
                  <tr key={product.id} className={product.isActive ? '' : 'opacity-60'}>
                    <td>
                      <div className="flex items-center gap-3">
                        <img src={sizedImage(product.images[0], 100)} alt="" loading="lazy" className="h-14 w-10 rounded-md object-cover object-top" />
                        <div>
                          <p className="font-medium">{product.name}</p>
                          <p className="text-xs text-muted">{product.brandName}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      {product.categoryName} <span className="text-xs text-muted">({product.gender})</span>
                    </td>
                    <td className="text-right tabular-nums">{formatPrice(product.price, product.currency)}</td>
                    <td>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${product.isActive ? 'bg-success-soft text-success' : 'bg-sand text-muted'}`}>
                        {product.isActive ? 'Visible' : 'Inactive'}
                      </span>
                    </td>
                    <td className="text-right tabular-nums">{product.redirectCount}</td>
                    <td className="whitespace-nowrap text-right">
                      <button type="button" className="btn-ghost btn-sm" onClick={() => setEditing(product)}>
                        Edit
                      </button>
                      <button type="button" className={product.isActive ? 'btn-danger btn-sm' : 'btn-secondary btn-sm'} onClick={() => toggle(product)}>
                        {product.isActive ? 'Remove' : 'Restore'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={result.page} totalPages={result.totalPages} onChange={(page) => setQuery((current) => ({ ...current, page }))} />
        </>
      )}

      {editing && (
        <ProductEditor
          product={editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={() => {
            toast('Product saved');
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}

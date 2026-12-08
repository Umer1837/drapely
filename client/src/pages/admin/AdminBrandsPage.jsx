import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '../../api/drapely.js';
import { PageLoader, Spinner } from '../../components/Feedback.jsx';
import { UploadIcon } from '../../components/Icons.jsx';
import { useNotify } from '../../context/NotifyContext.jsx';

const EMPTY_BRAND = { name: '', websiteUrl: '', logoUrl: '', feedType: 'shopify', defaultGender: '' };
const FEED_LABELS = { shopify: 'Live store', json: 'JSON', csv: 'CSV', sample: 'Sample' };

function BrandForm({ initial, onSaved, onCancel }) {
  const [form, setForm] = useState(initial ?? EMPTY_BRAND);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const payload = {
      name: form.name,
      websiteUrl: form.websiteUrl,
      logoUrl: form.logoUrl || null,
      feedType: form.feedType,
      defaultGender: form.defaultGender || null,
    };
    try {
      const saved = initial?.id ? await adminApi.updateBrand(initial.id, payload) : await adminApi.createBrand(payload);
      onSaved(saved);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const invalid = (key) => (error?.hasField?.(key) ? 'input-error' : '');

  return (
    <form onSubmit={submit} className="card p-5" noValidate>
      <h2 className="font-semibold">{initial?.id ? `Edit ${initial.name}` : 'Add brand'}</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="brand-name" className="label">
            Name
          </label>
          <input id="brand-name" className={`input ${invalid('name')}`} value={form.name} onChange={set('name')} maxLength={100} />
        </div>
        <div>
          <label htmlFor="brand-feed" className="label">
            Product source
          </label>
          <select id="brand-feed" className="input" value={form.feedType} onChange={set('feedType')}>
            <option value="shopify">Live online store (Shopify)</option>
            <option value="json">JSON feed file</option>
            <option value="csv">CSV feed file</option>
            <option value="sample">Sample catalogue</option>
          </select>
        </div>
        <div>
          <label htmlFor="brand-site" className="label">
            Website URL
          </label>
          <input id="brand-site" type="url" placeholder="https://" className={`input ${invalid('websiteUrl')}`} value={form.websiteUrl} onChange={set('websiteUrl')} />
          {form.feedType === 'shopify' && <p className="mt-1.5 text-xs text-muted">Products are read from this store&apos;s public product feed.</p>}
        </div>
        <div>
          <label htmlFor="brand-gender" className="label">
            Main audience
          </label>
          <select id="brand-gender" className="input" value={form.defaultGender ?? ''} onChange={set('defaultGender')}>
            <option value="">Men and women</option>
            <option value="women">Women</option>
            <option value="men">Men</option>
          </select>
          <p className="mt-1.5 text-xs text-muted">Used when a product does not say who it is for.</p>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="brand-logo" className="label">
            Logo URL <span className="font-normal text-muted">(optional)</span>
          </label>
          <input id="brand-logo" type="url" placeholder="https://" className={`input ${invalid('logoUrl')}`} value={form.logoUrl ?? ''} onChange={set('logoUrl')} />
        </div>
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error.message}
        </p>
      )}
      <div className="mt-5 flex justify-end gap-3">
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving && <Spinner className="h-4 w-4" />}
          {initial?.id ? 'Save brand' : 'Add brand'}
        </button>
      </div>
    </form>
  );
}

/** UC-09: upload a JSON or CSV feed for a brand without a live store. */
function FeedImport({ brands, onReport }) {
  const { showError } = useNotify();
  const [brandId, setBrandId] = useState('');
  const [file, setFile] = useState(null);
  const [deactivateMissing, setDeactivateMissing] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!brandId && brands.length > 0) setBrandId(String(brands[0].id));
  }, [brands, brandId]);

  const choose = (candidate) => {
    if (candidate && !/\.(json|csv)$/i.test(candidate.name)) {
      setFile(null);
      setError('Only JSON or CSV feeds are supported.');
      return;
    }
    setError(null);
    setFile(candidate ?? null);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!file) {
      setError('Please choose a JSON or CSV feed file.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onReport(await adminApi.importFeed(brandId, file, deactivateMissing));
    } catch (err) {
      if (err.status === 400 || err.status === 502) setError(err.message);
      else showError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card p-5" noValidate>
      <h2 className="font-semibold">Import a feed file</h2>
      <p className="mt-1 text-sm text-muted">
        For brands without a live store feed. Rows need name, price, currency, category, image URL and product URL; an optional original_price shows a discount.
        Example feeds are in <code className="text-xs">database/sample-feeds/</code>.
      </p>
      <div className="mt-4">
        <label htmlFor="import-brand" className="label">
          Brand
        </label>
        <select id="import-brand" className="input" value={brandId} onChange={(event) => setBrandId(event.target.value)}>
          {brands.map((brand) => (
            <option key={brand.id} value={brand.id}>
              {brand.name}
              {brand.isActive ? '' : ' (inactive)'}
            </option>
          ))}
        </select>
      </div>
      <label
        htmlFor="feed-file"
        className={`mt-4 flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed px-4 py-8 text-center ${error ? 'border-danger/50' : 'border-line hover:border-ink'}`}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          choose(event.dataTransfer.files?.[0]);
        }}
      >
        <UploadIcon className="h-7 w-7 text-muted" />
        <span className="mt-2 text-sm font-medium">{file ? file.name : 'Drop JSON / CSV here'}</span>
        <span className="text-xs text-muted">{file ? `${(file.size / 1024).toFixed(1)} KB` : 'or click to browse'}</span>
      </label>
      <input id="feed-file" type="file" accept=".json,.csv,application/json,text/csv" className="sr-only" onChange={(event) => choose(event.target.files?.[0])} />
      <label className="mt-4 flex items-start gap-2.5 text-sm">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-ink" checked={deactivateMissing} onChange={(event) => setDeactivateMissing(event.target.checked)} />
        <span>This is the brand&apos;s full catalogue: mark its products that are missing from the file as inactive.</span>
      </label>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn-primary mt-5 w-full" disabled={busy}>
        {busy && <Spinner className="h-4 w-4" />}
        Import
      </button>
    </form>
  );
}

const SKIP_LABELS = { kids: 'children’s items', nonClothing: 'not clothing', soldOut: 'sold out', unclassified: 'could not be classified' };

function ImportReport({ report }) {
  return (
    <section className="card p-5" aria-live="polite">
      <h2 className="font-semibold">Import report</h2>
      {!report ? (
        <p className="mt-3 text-sm text-muted">The result of your next sync or import appears here.</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">
            {report.brandName}, {report.feedType === 'shopify' ? 'live store sync' : `${report.feedType.toUpperCase()} feed`}, {report.totalRows} products read
          </p>
          <div className="mt-4 grid grid-cols-3 gap-3">
            {[
              ['New', report.imported, 'text-success'],
              ['Updated', report.updated, 'text-ink'],
              ['Rejected', report.rejected.length, report.rejected.length ? 'text-danger' : 'text-ink'],
            ].map(([label, value, tone]) => (
              <div key={label} className="rounded-xl bg-sand px-3 py-3">
                <p className={`text-2xl font-semibold tabular-nums ${tone}`}>{value}</p>
                <p className="text-xs text-muted">{label}</p>
              </div>
            ))}
          </div>
          {report.deactivated > 0 && <p className="mt-3 text-sm">{report.deactivated} products no longer in the feed were marked inactive.</p>}
          {report.sizeCharts > 0 && <p className="mt-3 text-sm">{report.sizeCharts} size charts were read from the store.</p>}
          {report.skipped && (
            <p className="mt-3 text-sm text-muted">
              Read {report.skipped.fetched} store products; left out{' '}
              {Object.entries(SKIP_LABELS)
                .filter(([key]) => report.skipped[key] > 0)
                .map(([key, label]) => `${report.skipped[key]} ${label}`)
                .join(', ') || 'none'}
              .
            </p>
          )}
          {report.newCategories.length > 0 && <p className="mt-3 text-sm">New categories created: {report.newCategories.join(', ')}.</p>}
          {report.rejected.length > 0 && (
            <div className="mt-4">
              <p className="text-sm font-semibold">Rejected rows</p>
              <ul className="mt-2 max-h-60 divide-y divide-line overflow-y-auto rounded-xl border border-line text-sm">
                {report.rejected.map((row) => (
                  <li key={row.row} className="flex gap-3 px-3 py-2">
                    <span className="w-16 shrink-0 font-medium">Row {row.row}</span>
                    <span className="text-danger">{row.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** UI-10 Brands (FR-42), live store sync and feed import (FR-43). */
export default function AdminBrandsPage() {
  const { showError, toast } = useNotify();
  const [brands, setBrands] = useState(null);
  const [editing, setEditing] = useState(null);
  const [syncing, setSyncing] = useState(null);
  const [report, setReport] = useState(null);

  const load = useCallback(() => {
    adminApi
      .brands()
      .then((data) => setBrands(data.items))
      .catch(showError);
  }, [showError]);
  useEffect(load, [load]);

  const toggleActive = async (brand) => {
    try {
      await adminApi.setBrandStatus(brand.id, !brand.isActive);
      toast(brand.isActive ? `${brand.name} deactivated: its products are hidden` : `${brand.name} activated`);
      load();
    } catch (error) {
      showError(error);
    }
  };

  const sync = async (brand) => {
    setSyncing(brand.id);
    try {
      const result = await adminApi.syncBrand(brand.id);
      setReport(result);
      toast(`${brand.name}: ${result.imported} new, ${result.updated} updated`);
      load();
    } catch (error) {
      showError(error);
    } finally {
      setSyncing(null);
    }
  };

  const showReport = (result) => {
    setReport(result);
    load();
  };

  if (!brands) return <PageLoader />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">Brands</h1>
          <p className="mt-1 text-sm text-muted">Live-store brands read their products, prices and stock from the brand&apos;s own online store.</p>
        </div>
        {!editing && (
          <button type="button" className="btn-primary" onClick={() => setEditing({})}>
            + Add brand
          </button>
        )}
      </div>

      {editing && (
        <BrandForm
          initial={editing.id ? { ...editing, logoUrl: editing.logoUrl ?? '', defaultGender: editing.defaultGender ?? '' } : null}
          onCancel={() => setEditing(null)}
          onSaved={(saved) => {
            toast(`${saved.name} saved${saved.feedType === 'shopify' ? '. Use Sync to load its products.' : ''}`);
            setEditing(null);
            load();
          }}
        />
      )}

      <div className="card relative overflow-x-auto">
        <table className="table-base min-w-[720px]">
          <thead>
            <tr>
              <th scope="col">Brand</th>
              <th scope="col">Source</th>
              <th scope="col" className="text-right">
                Products
              </th>
              <th scope="col">Status</th>
              <th scope="col" className="text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {brands.map((brand) => (
              <tr key={brand.id}>
                <td>
                  <p className="font-medium">{brand.name}</p>
                  <a href={brand.websiteUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-muted hover:underline">
                    {brand.websiteUrl.replace(/^https?:\/\//, '')}
                  </a>
                </td>
                <td>{FEED_LABELS[brand.feedType] ?? brand.feedType}</td>
                <td className="text-right tabular-nums">{brand.productCount}</td>
                <td>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${brand.isActive ? 'bg-success-soft text-success' : 'bg-sand text-muted'}`}>
                    {brand.isActive ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="whitespace-nowrap text-right">
                  {brand.feedType === 'shopify' && (
                    <button type="button" className="btn-secondary btn-sm mr-1" onClick={() => sync(brand)} disabled={syncing !== null}>
                      {syncing === brand.id && <Spinner className="h-3 w-3" />}
                      {syncing === brand.id ? 'Syncing...' : 'Sync now'}
                    </button>
                  )}
                  <button type="button" className="btn-ghost btn-sm" onClick={() => setEditing(brand)}>
                    Edit
                  </button>
                  <button type="button" className={brand.isActive ? 'btn-danger btn-sm' : 'btn-secondary btn-sm'} onClick={() => toggleActive(brand)}>
                    {brand.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <FeedImport brands={brands} onReport={showReport} />
        <ImportReport report={report} />
      </div>
    </div>
  );
}

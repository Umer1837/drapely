import { useEffect, useState } from 'react';
import { adminApi } from '../../api/drapely.js';
import { PageLoader, Spinner } from '../../components/Feedback.jsx';
import { useNotify } from '../../context/NotifyContext.jsx';

function StatTile({ label, value, hint }) {
  return (
    <div className="card p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums">{value.toLocaleString()}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

function AddAdministrator() {
  const { toast } = useNotify();
  const [form, setForm] = useState({ fullName: '', email: '', password: '' });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const admin = await adminApi.createAdministrator(form);
      toast(`${admin.fullName} can now log in as an administrator`);
      setForm({ fullName: '', email: '', password: '' });
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="card p-6" noValidate>
      <h2 className="text-lg font-semibold">Add an administrator</h2>
      <p className="mt-1 text-sm text-muted">Administrator accounts can only be created here or by the database seed (FR-07).</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        {[
          ['fullName', 'Full name', 'text'],
          ['email', 'Email', 'email'],
          ['password', 'Password', 'password'],
        ].map(([key, label, type]) => (
          <div key={key}>
            <label htmlFor={`admin-${key}`} className="label">
              {label}
            </label>
            <input
              id={`admin-${key}`}
              type={type}
              className={`input ${error?.hasField?.(key) ? 'input-error' : ''}`}
              value={form[key]}
              onChange={set(key)}
              autoComplete={key === 'password' ? 'new-password' : 'off'}
            />
          </div>
        ))}
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error.message}
        </p>
      )}
      <div className="mt-5 flex justify-end">
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving && <Spinner className="h-4 w-4" />}
          Create administrator
        </button>
      </div>
    </form>
  );
}

/** UI-09 Admin Dashboard (FR-46). */
export default function AdminDashboardPage() {
  const [data, setData] = useState(null);
  const { showError } = useNotify();

  useEffect(() => {
    adminApi.dashboard().then(setData).catch(showError);
  }, [showError]);

  if (!data) return <PageLoader />;

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-semibold">Dashboard</h1>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="Active products" value={data.activeProducts} hint={`Across ${data.productsPerBrand.length} brands`} />
        <StatTile label="Registered customers" value={data.customers} />
        <StatTile label="Try-on sessions today" value={data.tryOnsToday} />
      </div>

      <section className="card overflow-hidden">
        <h2 className="border-b border-line px-5 py-4 font-semibold">Products per brand</h2>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th scope="col">Brand</th>
                <th scope="col">Status</th>
                <th scope="col" className="text-right">
                  Active products
                </th>
                <th scope="col" className="text-right">
                  Buy-on-brand clicks
                </th>
              </tr>
            </thead>
            <tbody>
              {data.productsPerBrand.map((brand) => (
                <tr key={brand.brandId}>
                  <td className="font-medium">{brand.name}</td>
                  <td>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${brand.isActive ? 'bg-success-soft text-success' : 'bg-sand text-muted'}`}>
                      {brand.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="text-right tabular-nums">{brand.productCount}</td>
                  <td className="text-right tabular-nums">{brand.redirectClicks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <AddAdministrator />
    </div>
  );
}

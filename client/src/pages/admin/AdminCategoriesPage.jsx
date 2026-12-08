import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '../../api/drapely.js';
import { PageLoader, Spinner } from '../../components/Feedback.jsx';
import { useNotify } from '../../context/NotifyContext.jsx';
import { titleCase } from '../../utils/format.js';

const GENDERS = ['men', 'women', 'unisex'];

function CategoryRow({ category, onSaved }) {
  const { showError } = useNotify();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: category.name, gender: category.gender });

  const save = async () => {
    try {
      await adminApi.updateCategory(category.id, form);
      setEditing(false);
      onSaved();
    } catch (error) {
      showError(error);
    }
  };

  if (!editing) {
    return (
      <tr>
        <td className="font-medium">{category.name}</td>
        <td>{titleCase(category.gender)}</td>
        <td className="text-right tabular-nums">{category.productCount}</td>
        <td className="text-right">
          <button type="button" className="btn-ghost btn-sm" onClick={() => setEditing(true)}>
            Edit
          </button>
        </td>
      </tr>
    );
  }
  return (
    <tr>
      <td>
        <label htmlFor={`cat-name-${category.id}`} className="sr-only">
          Name
        </label>
        <input id={`cat-name-${category.id}`} className="input py-1.5" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </td>
      <td>
        <label htmlFor={`cat-gender-${category.id}`} className="sr-only">
          Gender
        </label>
        <select id={`cat-gender-${category.id}`} className="input py-1.5" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
          {GENDERS.map((g) => (
            <option key={g} value={g}>
              {titleCase(g)}
            </option>
          ))}
        </select>
      </td>
      <td className="text-right tabular-nums">{category.productCount}</td>
      <td className="whitespace-nowrap text-right">
        <button type="button" className="btn-ghost btn-sm" onClick={() => setEditing(false)}>
          Cancel
        </button>
        <button type="button" className="btn-primary btn-sm" onClick={save}>
          Save
        </button>
      </td>
    </tr>
  );
}

/** UC-10: categories used to classify products. */
export default function AdminCategoriesPage() {
  const { showError, toast } = useNotify();
  const [categories, setCategories] = useState(null);
  const [form, setForm] = useState({ name: '', gender: 'women' });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    adminApi
      .categories()
      .then((data) => setCategories(data.items))
      .catch(showError);
  }, [showError]);
  useEffect(load, [load]);

  const create = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const created = await adminApi.createCategory(form);
      toast(`${created.name} (${created.gender}) added`);
      setForm({ ...form, name: '' });
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (!categories) return <PageLoader />;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold">Categories</h1>
      <form onSubmit={create} className="card flex flex-wrap items-end gap-3 p-5" noValidate>
        <div className="min-w-[12rem] flex-1">
          <label htmlFor="new-cat" className="label">
            New category
          </label>
          <input id="new-cat" className={`input ${error ? 'input-error' : ''}`} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Scarves" maxLength={60} />
        </div>
        <div>
          <label htmlFor="new-cat-gender" className="label">
            Gender
          </label>
          <select id="new-cat-gender" className="input" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
            {GENDERS.map((g) => (
              <option key={g} value={g}>
                {titleCase(g)}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving && <Spinner className="h-4 w-4" />}
          Add category
        </button>
        {error && (
          <p className="field-error w-full" role="alert">
            {error}
          </p>
        )}
      </form>
      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Gender</th>
              <th scope="col" className="text-right">
                Products
              </th>
              <th scope="col" className="text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {categories.map((category) => (
              <CategoryRow key={category.id} category={category} onSaved={load} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

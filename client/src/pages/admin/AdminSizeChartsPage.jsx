import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '../../api/drapely.js';
import { PageLoader, Spinner } from '../../components/Feedback.jsx';
import { CloseIcon } from '../../components/Icons.jsx';
import { useNotify } from '../../context/NotifyContext.jsx';

const BLANK_CHART = { unit: 'cm', columns: ['Chest', 'Waist', 'Length'], rows: [{ size: 'S', values: ['', '', ''] }, { size: 'M', values: ['', '', ''] }, { size: 'L', values: ['', '', ''] }] };

/** Editable grid: column names across the top, one row per size. */
function ChartEditor({ chart, onChange }) {
  const setColumn = (index, value) => onChange({ ...chart, columns: chart.columns.map((c, i) => (i === index ? value : c)) });
  const removeColumn = (index) =>
    onChange({ ...chart, columns: chart.columns.filter((_, i) => i !== index), rows: chart.rows.map((r) => ({ ...r, values: r.values.filter((_, i) => i !== index) })) });
  const addColumn = () => onChange({ ...chart, columns: [...chart.columns, ''], rows: chart.rows.map((r) => ({ ...r, values: [...r.values, ''] })) });
  const setCell = (rowIndex, colIndex, value) =>
    onChange({ ...chart, rows: chart.rows.map((r, i) => (i === rowIndex ? { ...r, values: r.values.map((v, j) => (j === colIndex ? value : v)) } : r)) });
  const setSize = (rowIndex, value) => onChange({ ...chart, rows: chart.rows.map((r, i) => (i === rowIndex ? { ...r, size: value } : r)) });
  const removeRow = (rowIndex) => onChange({ ...chart, rows: chart.rows.filter((_, i) => i !== rowIndex) });
  const addRow = () => onChange({ ...chart, rows: [...chart.rows, { size: '', values: chart.columns.map(() => '') }] });

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <label htmlFor="chart-unit" className="text-sm font-medium">
          Unit
        </label>
        <input id="chart-unit" className="input w-24 py-1.5" value={chart.unit} onChange={(e) => onChange({ ...chart, unit: e.target.value })} maxLength={10} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1 text-sm">
          <thead>
            <tr>
              <th scope="col" className="w-24 text-left text-xs font-semibold uppercase text-muted">
                Size
              </th>
              {chart.columns.map((column, index) => (
                <th key={index} scope="col">
                  <div className="flex items-center gap-1">
                    <input aria-label={`Column ${index + 1} name`} className="input py-1.5 font-semibold" value={column} onChange={(e) => setColumn(index, e.target.value)} />
                    <button type="button" className="rounded-full p-1 text-muted hover:bg-sand hover:text-ink" onClick={() => removeColumn(index)} aria-label={`Remove column ${column || index + 1}`}>
                      <CloseIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </th>
              ))}
              <th scope="col" className="w-10" />
            </tr>
          </thead>
          <tbody>
            {chart.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                <td>
                  <input aria-label={`Size label, row ${rowIndex + 1}`} className="input py-1.5 font-semibold" value={row.size} onChange={(e) => setSize(rowIndex, e.target.value)} />
                </td>
                {row.values.map((value, colIndex) => (
                  <td key={colIndex}>
                    <input aria-label={`${chart.columns[colIndex] || 'Value'} for ${row.size || `row ${rowIndex + 1}`}`} className="input py-1.5" value={value} onChange={(e) => setCell(rowIndex, colIndex, e.target.value)} />
                  </td>
                ))}
                <td>
                  <button type="button" className="rounded-full p-1 text-muted hover:bg-sand hover:text-ink" onClick={() => removeRow(rowIndex)} aria-label={`Remove size ${row.size || rowIndex + 1}`}>
                    <CloseIcon className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" className="btn-secondary btn-sm" onClick={addRow}>
          + Add size
        </button>
        <button type="button" className="btn-secondary btn-sm" onClick={addColumn}>
          + Add column
        </button>
      </div>
    </div>
  );
}

/** FR-45: create and edit size charts per brand and category. */
export default function AdminSizeChartsPage() {
  const { showError, toast } = useNotify();
  const [brands, setBrands] = useState(null);
  const [categories, setCategories] = useState([]);
  const [charts, setCharts] = useState([]);
  const [selection, setSelection] = useState({ brandId: '', categoryId: '' });
  const [chart, setChart] = useState(null);
  const [isNew, setIsNew] = useState(false);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadCharts = useCallback(() => {
    adminApi
      .sizeCharts()
      .then((data) => setCharts(data.items))
      .catch(showError);
  }, [showError]);

  useEffect(() => {
    Promise.all([adminApi.brands(), adminApi.categories()])
      .then(([b, c]) => {
        setBrands(b.items);
        setCategories(c.items);
      })
      .catch(showError);
    loadCharts();
  }, [showError, loadCharts]);

  useEffect(() => {
    setError(null);
    if (!selection.brandId || !selection.categoryId) {
      setChart(null);
      return;
    }
    adminApi
      .sizeChart(selection.brandId, selection.categoryId)
      .then((data) => {
        setIsNew(!data.chart);
        setChart(data.chart ? { unit: data.chart.unit, columns: data.chart.columns, rows: data.chart.rows } : structuredClone(BLANK_CHART));
      })
      .catch(showError);
  }, [selection, showError]);

  if (!brands) return <PageLoader />;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await adminApi.saveSizeChart({ brandId: Number(selection.brandId), categoryId: Number(selection.categoryId), chartData: chart });
      toast('Size chart saved');
      setIsNew(false);
      loadCharts();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold">Size charts</h1>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <section className="card p-5">
          <h2 className="font-semibold">Existing charts</h2>
          <ul className="mt-3 max-h-[28rem] divide-y divide-line overflow-y-auto text-sm">
            {charts.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={`w-full px-2 py-2.5 text-left hover:bg-sand ${String(item.brandId) === selection.brandId && String(item.categoryId) === selection.categoryId ? 'font-semibold' : ''}`}
                  onClick={() => setSelection({ brandId: String(item.brandId), categoryId: String(item.categoryId) })}
                >
                  {item.brandName} &middot; {item.categoryName} <span className="text-muted">({item.gender})</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="card p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="chart-brand" className="label">
                Brand
              </label>
              <select id="chart-brand" className="input" value={selection.brandId} onChange={(e) => setSelection({ ...selection, brandId: e.target.value })}>
                <option value="">Choose a brand</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="chart-category" className="label">
                Category
              </label>
              <select id="chart-category" className="input" value={selection.categoryId} onChange={(e) => setSelection({ ...selection, categoryId: e.target.value })}>
                <option value="">Choose a category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.gender})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!chart ? (
            <p className="mt-6 rounded-xl bg-sand px-4 py-6 text-center text-sm text-muted">Choose a brand and a category to view or create its size chart.</p>
          ) : (
            <div className="mt-6">
              {isNew && <p className="mb-4 rounded-xl bg-accent-soft px-4 py-3 text-sm">No chart yet: shoppers see &ldquo;Size chart not available&rdquo;. Fill in the template below to create one.</p>}
              <ChartEditor chart={chart} onChange={setChart} />
              {error && (
                <p className="field-error" role="alert">
                  {error}
                </p>
              )}
              <div className="mt-5 flex justify-end">
                <button type="button" className="btn-primary" onClick={save} disabled={saving}>
                  {saving && <Spinner className="h-4 w-4" />}
                  Save size chart
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

import { ValidationError } from '../errors/index.js';

/**
 * A brand's size chart for one category (FR-15, FR-45).
 * chart_data = { unit, columns: [...], rows: [{ size, values: [...] }] }
 */
export class SizeChart {
  #id;
  #brandId;
  #categoryId;
  #unit;
  #columns;
  #rows;

  constructor({ id = null, brandId, categoryId, chartData }) {
    const data = SizeChart.validate(chartData);
    this.#id = id;
    this.#brandId = brandId;
    this.#categoryId = categoryId;
    this.#unit = data.unit;
    this.#columns = data.columns;
    this.#rows = data.rows;
  }

  get id() { return this.#id; }
  get brandId() { return this.#brandId; }
  get categoryId() { return this.#categoryId; }

  /**
   * Measurements for one size as { column: value }, using a Map keyed by
   * size label (SDS 3.6). Returns null when the size is not on the chart.
   */
  getMeasurements(size) {
    const bySize = new Map(this.#rows.map((row) => [row.size.toUpperCase(), row.values]));
    const values = bySize.get(String(size).toUpperCase());
    if (!values) return null;
    const result = {};
    this.#columns.forEach((column, index) => {
      result[column] = values[index] ?? '';
    });
    return result;
  }

  toChartData() {
    return { unit: this.#unit, columns: [...this.#columns], rows: this.#rows.map((r) => ({ ...r, values: [...r.values] })) };
  }

  toJSON() {
    return { id: this.#id, brandId: this.#brandId, categoryId: this.#categoryId, ...this.toChartData() };
  }

  /** Checks and normalises chart data; throws ValidationError when unusable. */
  static validate(chartData) {
    if (!chartData || typeof chartData !== 'object') {
      throw new ValidationError('Size chart data is missing.', ['chartData']);
    }
    const unit = typeof chartData.unit === 'string' && chartData.unit.trim() ? chartData.unit.trim() : 'cm';
    const columns = Array.isArray(chartData.columns)
      ? chartData.columns.map((c) => String(c ?? '').trim())
      : [];
    if (columns.length === 0 || columns.some((c) => c === '')) {
      throw new ValidationError('Every size chart column needs a name.', ['columns']);
    }
    if (!Array.isArray(chartData.rows) || chartData.rows.length === 0) {
      throw new ValidationError('A size chart needs at least one size row.', ['rows']);
    }
    const seen = new Set();
    const rows = [];
    for (const row of chartData.rows) {
      const size = String(row?.size ?? '').trim();
      if (!size) throw new ValidationError('Every size chart row needs a size label.', ['rows']);
      if (seen.has(size.toUpperCase())) {
        throw new ValidationError(`Size ${size} appears more than once in the chart.`, ['rows']);
      }
      seen.add(size.toUpperCase());
      const values = columns.map((_, index) => String(row?.values?.[index] ?? '').trim());
      rows.push({ size, values });
    }
    return { unit, columns, rows };
  }
}

import { SizeChart } from '../domain/SizeChart.js';
import { BaseRepository } from './BaseRepository.js';

function mapChart(row) {
  if (!row) return null;
  const chartData = typeof row.chart_data === 'string' ? JSON.parse(row.chart_data) : row.chart_data;
  return new SizeChart({ id: row.id, brandId: row.brand_id, categoryId: row.category_id, chartData });
}

/** Data access for SIZE_CHARTS (one chart per brand and category). */
export class SizeChartRepository extends BaseRepository {
  async findFor(brandId, categoryId) {
    return mapChart(
      await this.one(`SELECT id, brand_id, category_id, chart_data FROM size_charts WHERE brand_id = $1 AND category_id = $2`, [
        brandId,
        categoryId,
      ]),
    );
  }

  async list(brandId = null) {
    const rows = await this.many(
      `SELECT sc.id, sc.brand_id, sc.category_id, b.name AS brand_name, c.name AS category_name, c.gender
         FROM size_charts sc
         JOIN brands b ON b.id = sc.brand_id
         JOIN categories c ON c.id = sc.category_id
        WHERE ($1::int IS NULL OR sc.brand_id = $1)
        ORDER BY b.name, c.gender, c.name`,
      [brandId],
    );
    return rows.map((row) => ({
      id: row.id,
      brandId: row.brand_id,
      categoryId: row.category_id,
      brandName: row.brand_name,
      categoryName: row.category_name,
      gender: row.gender,
    }));
  }

  async upsert(chart, { tx = null } = {}) {
    const row = await this.one(
      `INSERT INTO size_charts (brand_id, category_id, chart_data) VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (brand_id, category_id) DO UPDATE SET chart_data = EXCLUDED.chart_data
       RETURNING id, brand_id, category_id, chart_data`,
      [chart.brandId, chart.categoryId, JSON.stringify(chart.toChartData())],
      { tx, notFoundMessage: 'That brand or category does not exist.' },
    );
    return mapChart(row);
  }

  async delete(id) {
    const { rowCount } = await this.run(`DELETE FROM size_charts WHERE id = $1`, [id]);
    return rowCount > 0;
  }
}

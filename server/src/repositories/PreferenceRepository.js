import { UserPreference } from '../domain/UserPreference.js';
import { BaseRepository } from './BaseRepository.js';

function parse(value) {
  return typeof value === 'string' ? JSON.parse(value) : value ?? [];
}

/** Data access for USER_PREFERENCES (zero or one row per user). */
export class PreferenceRepository extends BaseRepository {
  async findByUserId(userId) {
    const row = await this.one(
      `SELECT gender, sizes, brand_ids, category_ids, max_budget, seasons FROM user_preferences WHERE user_id = $1`,
      [userId],
    );
    if (!row) return null;
    return new UserPreference({
      gender: row.gender,
      sizes: parse(row.sizes),
      brandIds: parse(row.brand_ids),
      categoryIds: parse(row.category_ids),
      maxBudget: row.max_budget === null ? null : Number(row.max_budget),
      seasons: parse(row.seasons),
    });
  }

  async save(userId, preference) {
    await this.run(
      `INSERT INTO user_preferences (user_id, gender, sizes, brand_ids, category_ids, max_budget, seasons)
       VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb, $6, $7::jsonb)
       ON CONFLICT (user_id) DO UPDATE
          SET gender = EXCLUDED.gender, sizes = EXCLUDED.sizes, brand_ids = EXCLUDED.brand_ids,
              category_ids = EXCLUDED.category_ids, max_budget = EXCLUDED.max_budget, seasons = EXCLUDED.seasons`,
      [
        userId,
        preference.gender,
        JSON.stringify(preference.sizes),
        JSON.stringify(preference.brandIds),
        JSON.stringify(preference.categoryIds),
        preference.maxBudget,
        JSON.stringify(preference.seasons),
      ],
    );
  }
}

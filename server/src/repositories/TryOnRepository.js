import { TryOnSession } from '../domain/TryOnSession.js';
import { BaseRepository } from './BaseRepository.js';

const COLUMNS = `id, user_id, product_id, photo_path, result_url, status, provider_job_id, error_message, created_at, completed_at`;

function mapSession(row) {
  if (!row) return null;
  return new TryOnSession({
    id: row.id,
    customerId: row.user_id,
    productId: row.product_id,
    photoPath: row.photo_path,
    resultUrl: row.result_url,
    status: row.status,
    providerJobId: row.provider_job_id,
    errorMessage: row.error_message,
    createdAt: row.created_at,
    completedAt: row.completed_at,
  });
}

/** Data access for TRYON_SESSIONS. */
export class TryOnRepository extends BaseRepository {
  async insert(session) {
    const row = await this.one(
      `INSERT INTO tryon_sessions (user_id, product_id, photo_path, status)
       VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
      [session.customerId, session.productId, session.photoPath, session.status],
    );
    session.assignId(row.id);
    return session;
  }

  async findById(id) {
    return mapSession(await this.one(`SELECT ${COLUMNS} FROM tryon_sessions WHERE id = $1`, [id]));
  }

  async update(session) {
    await this.run(
      `UPDATE tryon_sessions
          SET photo_path = $2, result_url = $3, status = $4, provider_job_id = $5,
              error_message = $6, completed_at = $7
        WHERE id = $1`,
      [session.id, session.photoPath, session.resultUrl, session.status, session.providerJobId, session.errorMessage, session.completedAt],
    );
  }

  /**
   * BR-05: sessions this customer started since midnight (server time). A
   * session the provider refused before it began (e.g. its queue was full)
   * never got a job id and does not use up the customer's daily allowance.
   */
  async countStartedToday(userId) {
    const row = await this.one(
      `SELECT count(*)::int AS total FROM tryon_sessions
        WHERE user_id = $1 AND created_at >= date_trunc('day', now())
          AND NOT (status = 'failed' AND provider_job_id IS NULL)`,
      [userId],
    );
    return row.total;
  }

  /** FR-46: sessions started today by everyone. */
  async countAllStartedToday() {
    const row = await this.one(`SELECT count(*)::int AS total FROM tryon_sessions WHERE created_at >= date_trunc('day', now())`);
    return row.total;
  }

  async listRecentByUser(userId, limit = 20) {
    const rows = await this.many(
      `SELECT ${COLUMNS} FROM tryon_sessions WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2`,
      [userId, limit],
    );
    return rows.map(mapSession);
  }

  /** BR-06: sessions older than the cut-off that still hold files. */
  async findWithFilesOlderThan(cutoff) {
    const rows = await this.many(
      `SELECT ${COLUMNS} FROM tryon_sessions
        WHERE created_at < $1 AND (photo_path IS NOT NULL OR result_url IS NOT NULL)`,
      [cutoff],
    );
    return rows.map(mapSession);
  }
}

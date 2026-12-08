import { BaseRepository } from './BaseRepository.js';

const COLUMNS = `id, full_name, email, password_hash, role, failed_logins, locked_until, created_at`;

function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    failedLogins: Number(row.failed_logins),
    lockedUntil: row.locked_until ? new Date(row.locked_until) : null,
    createdAt: row.created_at,
  };
}

export class UserRepository extends BaseRepository {
  async findByEmail(email) {
    return mapUser(await this.one(`SELECT ${COLUMNS} FROM users WHERE lower(email) = lower($1)`, [email]));
  }

  async findById(id) {
    return mapUser(await this.one(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id]));
  }

  async insert({ fullName, email, passwordHash, role }) {
    const row = await this.one(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, lower($2), $3, $4)
       RETURNING ${COLUMNS}`,
      [fullName, email, passwordHash, role],
      { conflictMessage: 'An account with this email already exists.' },
    );
    return mapUser(row);
  }

  async recordFailedLogin(id, failedLogins, lockedUntil = null) {
    await this.run(`UPDATE users SET failed_logins = $2, locked_until = $3 WHERE id = $1`, [id, failedLogins, lockedUntil]);
  }

  async resetFailedLogins(id) {
    await this.run(`UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = $1`, [id]);
  }

  async updateName(id, fullName) {
    return mapUser(await this.one(`UPDATE users SET full_name = $2 WHERE id = $1 RETURNING ${COLUMNS}`, [id, fullName]));
  }

  async countByRole(role) {
    const row = await this.one(`SELECT count(*)::int AS total FROM users WHERE role = $1`, [role]);
    return row.total;
  }
}

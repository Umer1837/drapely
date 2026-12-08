import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { PasswordPolicy } from '../domain/PasswordPolicy.js';
import { createUser } from '../domain/userFactory.js';
import { AuthenticationError, AuthorizationError, ValidationError } from '../errors/index.js';

const INVALID_LOGIN = 'Invalid email or password.';

function minutesUntil(date, now) {
  return Math.max(1, Math.ceil((date.getTime() - now.getTime()) / 60_000));
}

/**
 * Registration, login, lockout and tokens (UC-01, UC-02, FR-01 to FR-09).
 */
export class AuthService {
  #users;
  #config;
  #clock;

  constructor({ userRepository, config, clock = () => new Date() }) {
    this.#users = userRepository;
    this.#config = config;
    this.#clock = clock;
  }

  /** FR-01 to FR-03, FR-07: every self-registered account is a Customer. */
  async register({ fullName, email, password }) {
    const user = await this.#createAccount({ fullName, email, password, role: 'customer' });
    return { token: this.issueToken(user), user: user.toJSON() };
  }

  /** FR-07: only an existing Administrator can create another one. */
  async createAdministrator(actor, { fullName, email, password }) {
    if (!actor?.isAdministrator()) throw new AuthorizationError();
    const admin = await this.#createAccount({ fullName, email, password, role: 'admin' });
    return admin.toJSON();
  }

  async #createAccount({ fullName, email, password, role }) {
    const broken = PasswordPolicy.check(password);
    if (broken) throw new ValidationError(broken, ['password']);
    const passwordHash = await bcrypt.hash(password, this.#config.bcryptRounds);
    // A duplicate email is turned into ConflictError by the repository (FR-02).
    const row = await this.#users.insert({ fullName: fullName.trim(), email: email.trim(), passwordHash, role });
    return createUser(row);
  }

  /** FR-04 to FR-06: verify the password, count failures and lock after five. */
  async login({ email, password }) {
    const now = this.#clock();
    const row = await this.#users.findByEmail(String(email ?? '').trim());
    if (!row) throw new AuthenticationError(INVALID_LOGIN);

    if (row.lockedUntil && row.lockedUntil > now) {
      const minutes = minutesUntil(row.lockedUntil, now);
      throw new AuthenticationError(
        `This account is locked after too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
        { retryAt: row.lockedUntil.toISOString() },
      );
    }

    const user = createUser(row);
    if (!(await user.verifyPassword(password))) {
      const { maxFailedLogins, lockMinutes } = this.#config.auth;
      const attempts = (row.lockedUntil ? 0 : row.failedLogins) + 1;
      if (attempts >= maxFailedLogins) {
        const lockedUntil = new Date(now.getTime() + lockMinutes * 60_000);
        await this.#users.recordFailedLogin(row.id, 0, lockedUntil);
        throw new AuthenticationError(
          `Too many failed attempts. Your account is locked for ${lockMinutes} minutes.`,
          { retryAt: lockedUntil.toISOString() },
        );
      }
      await this.#users.recordFailedLogin(row.id, attempts, null);
      throw new AuthenticationError(INVALID_LOGIN);
    }

    if (row.failedLogins > 0 || row.lockedUntil) await this.#users.resetFailedLogins(row.id);
    // getDashboardRoute() is polymorphic: '/' for a Customer, '/admin' for an Administrator.
    return { token: this.issueToken(user), user: user.toJSON() };
  }

  /** FR-04: JWT valid for 24 hours, carrying the role for the authorize middleware. */
  issueToken(user) {
    return jwt.sign(
      { sub: String(user.id), role: user.role, name: user.fullName, email: user.email },
      this.#config.jwtSecret,
      { expiresIn: this.#config.jwtExpiresIn },
    );
  }

  /** NFR-05: a missing, invalid or expired token is an AuthenticationError (401). */
  verifyToken(token) {
    try {
      const claims = jwt.verify(token, this.#config.jwtSecret);
      return createUser({ id: Number(claims.sub), role: claims.role, fullName: claims.name, email: claims.email });
    } catch {
      throw new AuthenticationError('Please log in again.');
    }
  }

  async getCurrentUser(userId) {
    const row = await this.#users.findById(userId);
    if (!row) throw new AuthenticationError('Please log in again.');
    return createUser(row).toJSON();
  }
}

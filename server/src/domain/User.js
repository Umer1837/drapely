import bcrypt from 'bcryptjs';

/**
 * Abstract base of every account (SDS Figure 2). The password hash is private,
 * so it can only be checked through verifyPassword(). Subclasses override the
 * abstract methods getDashboardRoute() and getPermissions().
 */
export class User {
  #id;
  #fullName;
  #email;
  #role;
  #passwordHash;
  #createdAt;

  constructor({ id, fullName, email, role, passwordHash = null, createdAt = null }) {
    if (new.target === User) {
      throw new TypeError('User is abstract: create a Customer or an Administrator.');
    }
    this.#id = id;
    this.#fullName = fullName;
    this.#email = email;
    this.#role = role;
    this.#passwordHash = passwordHash;
    this.#createdAt = createdAt;
  }

  get id() { return this.#id; }
  get fullName() { return this.#fullName; }
  get email() { return this.#email; }
  get role() { return this.#role; }
  get createdAt() { return this.#createdAt; }

  /** Compares a plain password with the stored bcrypt hash (NFR-04). */
  async verifyPassword(plain) {
    if (!this.#passwordHash || typeof plain !== 'string') return false;
    return bcrypt.compare(plain, this.#passwordHash);
  }

  /** Screen the user lands on after login. Abstract. */
  getDashboardRoute() {
    throw new Error(`${this.constructor.name} must implement getDashboardRoute()`);
  }

  /** Permission strings for this role. Abstract. */
  getPermissions() {
    throw new Error(`${this.constructor.name} must implement getPermissions()`);
  }

  hasPermission(permission) {
    return this.getPermissions().includes(permission);
  }

  isAdministrator() {
    return this.#role === 'admin';
  }

  /** Public view of the user. The password hash is never included. */
  toJSON() {
    return {
      id: this.#id,
      fullName: this.#fullName,
      email: this.#email,
      role: this.#role,
      dashboardRoute: this.getDashboardRoute(),
      permissions: this.getPermissions(),
    };
  }
}

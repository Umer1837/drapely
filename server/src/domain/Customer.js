import { User } from './User.js';

const CUSTOMER_PERMISSIONS = Object.freeze([
  'catalogue:browse',
  'compare:use',
  'wishlist:manage',
  'preferences:manage',
  'recommendations:view',
  'tryon:create',
]);

/** A registered shopper (SRS 2.3). Composed of an optional UserPreference. */
export class Customer extends User {
  #preference = null;

  constructor(fields) {
    super({ ...fields, role: 'customer' });
  }

  getDashboardRoute() {
    return '/';
  }

  getPermissions() {
    return [...CUSTOMER_PERMISSIONS];
  }

  get preference() {
    return this.#preference;
  }

  attachPreference(preference) {
    this.#preference = preference;
    return this;
  }

  hasPreferences() {
    return this.#preference !== null && !this.#preference.isEmpty();
  }

  /** BR-05: at most `dailyLimit` try-on sessions per calendar day. */
  canStartTryOn(todayCount, dailyLimit = 10) {
    return todayCount < dailyLimit;
  }
}

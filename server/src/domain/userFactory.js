import { Administrator } from './Administrator.js';
import { Customer } from './Customer.js';

/**
 * Builds the right User subclass for a role. Callers then work only with the
 * User type and call getDashboardRoute()/getPermissions() polymorphically.
 */
export function createUser({ role, ...fields }) {
  switch (role) {
    case 'admin':
      return new Administrator(fields);
    case 'customer':
      return new Customer(fields);
    default:
      throw new TypeError(`Unknown role: ${role}`);
  }
}

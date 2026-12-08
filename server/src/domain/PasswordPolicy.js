/**
 * FR-03: at least 8 characters with at least one letter and one digit.
 * Returns the first rule that was broken, or null when the password is fine.
 */
export class PasswordPolicy {
  static MIN_LENGTH = 8;

  static check(password) {
    if (typeof password !== 'string' || password.length < PasswordPolicy.MIN_LENGTH) {
      return `Password must be at least ${PasswordPolicy.MIN_LENGTH} characters long.`;
    }
    if (!/[A-Za-z]/.test(password)) {
      return 'Password must contain at least one letter.';
    }
    if (!/\d/.test(password)) {
      return 'Password must contain at least one digit.';
    }
    if (password.length > 72) {
      return 'Password must be at most 72 characters long.';
    }
    return null;
  }
}

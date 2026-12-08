import { UserPreference } from '../domain/UserPreference.js';
import { NotFoundError } from '../errors/index.js';

/** Profile and preferences (UC-06, FR-10, FR-30). */
export class ProfileService {
  #users;
  #preferences;

  constructor({ userRepository, preferenceRepository }) {
    this.#users = userRepository;
    this.#preferences = preferenceRepository;
  }

  async getProfile(userId) {
    const [user, preference] = await Promise.all([this.#users.findById(userId), this.#preferences.findByUserId(userId)]);
    if (!user) throw new NotFoundError('Account not found.');
    return {
      user: { id: user.id, fullName: user.fullName, email: user.email, role: user.role },
      preferences: (preference ?? new UserPreference()).toJSON(),
    };
  }

  async updateProfile(userId, { fullName, preferences }) {
    if (fullName !== undefined) {
      const updated = await this.#users.updateName(userId, fullName.trim());
      if (!updated) throw new NotFoundError('Account not found.');
    }
    if (preferences !== undefined) {
      await this.#preferences.save(userId, UserPreference.fromInput(preferences));
    }
    return this.getProfile(userId);
  }
}

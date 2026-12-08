import { asyncHandler } from '../middleware/asyncHandler.js';

/** Wishlist and profile endpoints for Customers (UC-05, UC-06). */
export class WishlistController {
  #wishlist;
  #profile;

  constructor({ wishlistService, profileService }) {
    this.#wishlist = wishlistService;
    this.#profile = profileService;
  }

  list = asyncHandler(async (req, res) => {
    const [items, productIds] = await Promise.all([this.#wishlist.list(req.user.id), this.#wishlist.productIds(req.user.id)]);
    res.json({ items, productIds });
  });

  add = asyncHandler(async (req, res) => {
    res.status(201).json(await this.#wishlist.addItem(req.user.id, req.valid.productId));
  });

  remove = asyncHandler(async (req, res) => {
    await this.#wishlist.removeItem(req.user.id, req.valid.productId);
    res.status(204).end();
  });

  getProfile = asyncHandler(async (req, res) => {
    res.json(await this.#profile.getProfile(req.user.id));
  });

  updateProfile = asyncHandler(async (req, res) => {
    res.json(await this.#profile.updateProfile(req.user.id, req.valid));
  });
}

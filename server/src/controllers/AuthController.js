import { asyncHandler } from '../middleware/asyncHandler.js';

/** HTTP in/out for accounts. No business rules here (SDS 2.3). */
export class AuthController {
  #auth;
/**commiting typeshi new pics new ig*/
  constructor({ authService }) {
    this.#auth = authService;
  }

  register = asyncHandler(async (req, res) => {
    res.status(201).json(await this.#auth.register(req.valid));
  });

  login = asyncHandler(async (req, res) => {
    res.json(await this.#auth.login(req.valid));
  });

  me = asyncHandler(async (req, res) => {
    res.json({ user: await this.#auth.getCurrentUser(req.user.id) });
  });

  /** JWTs are stateless: the client deletes its token (FR-09). */
  logout = (_req, res) => {
    res.status(204).end();
  };
}
